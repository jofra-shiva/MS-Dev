import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/firebase/config';
import {
  doc,
  getDoc,
  collection,
  getDocs,
  updateDoc,
  query,
  where,
  serverTimestamp,
} from 'firebase/firestore';

// ─────────────────────────────────────────────────────────────
// POST /api/vscode/activity
//
// Called by the jofra-shiva.ms-dev VS Code extension whenever
// the developer starts editing files in a project workspace.
//
// Body (JSON):
// {
//   "projectId"  : "abc123",          // MSDEV project ID
//   "email"      : "dev@example.com", // signed-in user's email
//   "ticketId"   : "TOKEN-2",         // (optional) explicit ticket referenced
//   "branchName" : "feature/token-2", // (optional) current git branch
//   "filePaths"  : ["src/index.ts"]   // (optional) files currently open
//   "secret"     : "xxx"              // optional shared secret for auth
// }
//
// Behaviour:
//   1. Locate the matching task (by ticketId, branchName, or AI file heuristic).
//   2. If the task is currently "pending"  → move to "in_progress".
//   3. If the task is "testing"            → keep, do nothing (manual step).
//   4. If task is already ≥ in_progress    → return early (idempotent).
//   5. Send an in-app notification to the assignee.
// ─────────────────────────────────────────────────────────────

// ── Simple secret check (optional – set VSCODE_WEBHOOK_SECRET in .env) ───────
function isAuthorized(req: NextRequest, body: any): boolean {
  const envSecret = process.env.VSCODE_WEBHOOK_SECRET;
  if (!envSecret) return true; // no secret configured → open
  const headerSecret = req.headers.get('x-vscode-secret');
  const bodySecret   = body?.secret;
  return headerSecret === envSecret || bodySecret === envSecret;
}

// ── Resolve userId from email ─────────────────────────────────────────────────
async function resolveUserId(email: string): Promise<{ uid: string; displayName: string; photoURL: string } | null> {
  const usersSnap = await getDocs(
    query(collection(db, 'users'), where('email', '==', email.toLowerCase()))
  );
  if (usersSnap.empty) return null;
  const d = usersSnap.docs[0];
  const data = d.data();
  return { uid: d.id, displayName: data.displayName || 'Developer', photoURL: data.photoURL || '' };
}

// ── Find task by ticketId, branchName or file path heuristic ─────────────────
async function findTask(
  projectId: string,
  ticketId?: string,
  branchName?: string,
  filePaths?: string[]
): Promise<{ id: string; ref: ReturnType<typeof doc>; data: any } | null> {

  const tasksSnap = await getDocs(collection(db, `projects/${projectId}/tasks`));
  const tasks = tasksSnap.docs.map(d => ({ id: d.id, ref: d.ref, data: d.data() }));

  // ── 1. Exact TOKEN-N match ────────────────────────────────────────────────
  if (ticketId) {
    const upper = ticketId.toUpperCase();
    const exact = tasks.find(
      t =>
        t.data.ticketId?.toUpperCase() === upper ||
        t.id.toUpperCase() === upper
    );
    if (exact) return exact;
  }

  // ── 2. Branch name contains TOKEN-N ──────────────────────────────────────
  if (branchName) {
    const tokenMatch = branchName.match(/TOKEN-\d+/i);
    if (tokenMatch) {
      const upper = tokenMatch[0].toUpperCase();
      const found = tasks.find(
        t =>
          t.data.ticketId?.toUpperCase() === upper ||
          t.id.toUpperCase() === upper
      );
      if (found) return found;
    }
    // Also match by stored branchName in githubRef
    const byBranch = tasks.find(
      t => t.data.githubRef?.branchName?.toLowerCase() === branchName.toLowerCase()
    );
    if (byBranch) return byBranch;
  }

  // ── 3. File path heuristic — match module keyword to pending tasks ────────
  if (filePaths && filePaths.length > 0) {
    const moduleKeywords: Record<string, string[]> = {
      'Chat':               ['message', 'chat', 'msg'],
      'Authentication':     ['auth', 'login', 'otp', 'password', 'signin'],
      'Dashboard':          ['dashboard', 'home', 'stats', 'overview'],
      'Task Management':    ['kanban', 'tasks', 'ticket', 'board'],
      'Notifications':      ['notification', 'alert', 'bell'],
      'Meetings':           ['meeting', 'sync', 'standup', 'meet'],
      'User Profile':       ['profile', 'user', 'account', 'settings'],
      'GitHub Integration': ['github', 'commit', 'deploy', 'webhook', 'repo'],
      'Mobile App':         ['mobile', 'app'],
    };

    const combinedPath = filePaths.join(' ').toLowerCase();
    let detectedModule: string | null = null;

    for (const [module, keywords] of Object.entries(moduleKeywords)) {
      if (keywords.some(kw => combinedPath.includes(kw))) {
        detectedModule = module;
        break;
      }
    }

    if (detectedModule) {
      const pending = tasks.find(
        t =>
          t.data.module === detectedModule &&
          t.data.status === 'pending'
      );
      if (pending) return pending;
    }
  }

  return null;
}

// ── Main handler ──────────────────────────────────────────────────────────────
export async function POST(req: NextRequest) {
  try {
    let body: any;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }

    // Auth check
    if (!isAuthorized(req, body)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { projectId, email, ticketId, branchName, filePaths } = body;

    if (!projectId) {
      return NextResponse.json({ error: 'Missing projectId' }, { status: 400 });
    }
    if (!email) {
      return NextResponse.json({ error: 'Missing email' }, { status: 400 });
    }

    // Verify project exists
    const projectSnap = await getDoc(doc(db, 'projects', projectId));
    if (!projectSnap.exists()) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 });
    }

    // Resolve user
    const user = await resolveUserId(email);
    if (!user) {
      return NextResponse.json({ error: 'User not found for given email' }, { status: 404 });
    }

    // Find the matching task
    const task = await findTask(projectId, ticketId, branchName, filePaths);

    if (!task) {
      return NextResponse.json({
        success: true,
        action: 'no_match',
        message: 'No matching open task found for this activity.',
      });
    }

    const currentStatus: string = task.data.status || 'pending';

    // ── Only act if the task is currently pending ─────────────────────────
    if (currentStatus !== 'pending') {
      return NextResponse.json({
        success: true,
        action: 'skipped',
        taskId: task.id,
        currentStatus,
        message: `Task is already "${currentStatus}" — no change needed.`,
      });
    }

    // ── Move pending → in_progress ────────────────────────────────────────
    await updateDoc(task.ref, {
      status: 'in_progress',
      progress: 10,
      lastMovedBy: {
        uid: user.uid,
        name: `${user.displayName} (VS Code)`,
        photo: user.photoURL,
        date: new Date(),
      },
      updatedAt: serverTimestamp(),
    });

    // ── Notify the assignee (if different from the actor) ─────────────────
    const assigneeId: string | null = task.data.assigneeId || null;
    if (assigneeId && assigneeId !== user.uid) {
      try {
        const { createNotification } = await import('@/lib/firebase/firestore');
        await createNotification(assigneeId, {
          type: 'task_updated',
          title: '💻 Task Started in VS Code',
          body: `"${task.data.title}" was automatically moved to In Progress — ${user.displayName} started coding.`,
          projectId,
          taskId: task.id,
          metadata: { actor: user.displayName, branchName: branchName || null, ticketId: task.data.ticketId },
        } as any);
      } catch (e) {
        console.error('[VSCode Activity] Notification failed:', e);
      }
    }

    // ── Also notify the actor themselves ──────────────────────────────────
    try {
      const { createNotification } = await import('@/lib/firebase/firestore');
      await createNotification(user.uid, {
        type: 'task_updated',
        title: '🚀 Task Auto-moved to In Progress',
        body: `"${task.data.title}" (${task.data.ticketId || task.id}) was automatically moved to In Progress as you started coding.`,
        projectId,
        taskId: task.id,
        metadata: { autoMoved: true, triggeredBy: 'vscode_activity' },
      } as any);
    } catch (e) {
      console.error('[VSCode Activity] Actor notification failed:', e);
    }

    return NextResponse.json({
      success: true,
      action: 'moved_to_in_progress',
      taskId: task.id,
      taskTitle: task.data.title,
      ticketId: task.data.ticketId,
      previousStatus: 'pending',
      newStatus: 'in_progress',
      message: `Task "${task.data.title}" automatically moved from Pending → In Progress.`,
    });

  } catch (error: any) {
    console.error('[VSCode Activity Webhook] Error:', error);
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 });
  }
}
