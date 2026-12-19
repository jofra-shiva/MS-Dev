import { NextResponse } from 'next/server';
import { adminDb, admin } from '@/lib/firebase/admin';
import { requirePlatformAdmin, jsonError } from '@/lib/server/auth';
import { writeAuditLog } from '@/lib/server/audit';

/**
 * Admin-only utility: clears all existing chats + messages and recreates one fresh
 * group chat (`project_${projectId}`) for every project in Firestore.
 */
export async function POST(req: Request) {
  const authResult = await requirePlatformAdmin(req);
  if ('response' in authResult) return authResult.response;
  const { user } = authResult;

  try {
    // 1. Delete all existing chats and their messages subcollections
    const chatsSnap = await adminDb.collection('chats').get();
    let deletedChats = 0;
    let deletedMessages = 0;

    for (const chatDoc of chatsSnap.docs) {
      const msgsSnap = await chatDoc.ref.collection('messages').get();
      for (const msgDoc of msgsSnap.docs) {
        await msgDoc.ref.delete();
        deletedMessages++;
      }
      await chatDoc.ref.delete();
      deletedChats++;
    }

    // 2. Recreate fresh group chat for every existing project
    const projectsSnap = await adminDb.collection('projects').get();
    const createdProjects: string[] = [];

    for (const projDoc of projectsSnap.docs) {
      const p = projDoc.data() || {};
      const members = (p.members || {}) as Record<
        string,
        { displayName?: string; photoURL?: string; email?: string } | null | undefined
      >;
      const memberUids = Object.keys(members).filter(
        (uid) => members[uid] !== null && members[uid] !== undefined
      );
      if (!memberUids.includes(user.uid)) {
        memberUids.push(user.uid);
      }

      const participantDetails: Record<string, { displayName: string; photoURL: string; email: string }> = {};
      for (const uid of memberUids) {
        const m = members[uid];
        participantDetails[uid] = {
          displayName: String(m?.displayName || m?.email || (uid === user.uid ? user.displayName : 'Member')),
          photoURL: String(m?.photoURL || ''),
          email: String(m?.email || (uid === user.uid ? user.email || '' : '')),
        };
      }

      const chatId = `project_${projDoc.id}`;
      await adminDb.collection('chats').doc(chatId).set({
        id: chatId,
        type: 'group',
        projectId: projDoc.id,
        name: `${String(p.name || 'Project')} Team`,
        participants: memberUids,
        participantDetails,
        unreadCounts: {},
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });
      createdProjects.push(String(p.name || projDoc.id));
    }

    await writeAuditLog({
      action: 'chats.reset_for_projects',
      entityType: 'project',
      entityId: 'all',
      actorUid: user.uid,
      actorEmail: user.email,
      actorRole: 'platform_admin',
      details: { deletedChats, deletedMessages, createdChats: createdProjects.length },
    });

    return NextResponse.json({
      success: true,
      deletedChats,
      deletedMessages,
      createdChats: createdProjects.length,
      projects: createdProjects,
    });
  } catch (error) {
    console.error('[POST /api/admin/reset-project-chats] Error:', error);
    return jsonError('Failed to reset project chats', 500);
  }
}
