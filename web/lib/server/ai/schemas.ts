import { z } from 'zod';

const memberContextSchema = z.object({
  uid: z.string().trim().min(1).max(128).optional(),
  name: z.string().trim().max(120).optional().default('Member'),
  role: z.string().trim().max(60).optional().default('member'),
});

const meetingContextSchema = z.object({
  id: z.string().trim().min(1).max(128),
  name: z.string().trim().max(160),
  date: z.string().trim().max(64).optional().default(''),
});

export const aiTaskRequestSchema = z.object({
  message: z.string().trim().min(1, 'Message is required').max(4000, 'Message is too long'),
  client: z.enum(['web', 'mobile']).optional().default('web'),
  projectContext: z
    .object({
      members: z.array(memberContextSchema).max(100).optional().default([]),
      modules: z.array(z.string().trim().max(80)).max(100).optional().default([]),
      meetings: z.array(meetingContextSchema).max(20).optional().default([]),
    })
    .optional()
    .default({ members: [], modules: [], meetings: [] }),
});

export type AiTaskRequest = z.infer<typeof aiTaskRequestSchema>;

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const normalizedTaskType = z
  .string()
  .optional()
  .transform((val): 'bug' | 'feature' | 'improvement' => {
    const v = (val || '').trim().toLowerCase();
    if (v === 'bug' || v === 'fix' || v === 'error') return 'bug';
    if (v === 'feature' || v === 'new') return 'feature';
    return 'improvement';
  });

const normalizedPriority = z
  .string()
  .optional()
  .transform((val): 'low' | 'medium' | 'high' | 'urgent' => {
    const v = (val || '').trim().toLowerCase();
    if (v === 'critical' || v === 'urgent') return 'urgent';
    if (v === 'high') return 'high';
    if (v === 'low') return 'low';
    return 'medium';
  });

export const aiGeneratedTaskSchema = z.object({
  taskType: normalizedTaskType,
  module: z.string().trim().max(80).optional().default('General'),
  title: z.string().trim().min(2, 'AI task title is missing').max(140),
  description: z.string().trim().max(2500).optional().default(''),
  priority: normalizedPriority,
  status: z
    .string()
    .optional()
    .transform((): 'pending' => 'pending'),
  dueDate: z
    .string()
    .trim()
    .nullable()
    .optional()
    .transform((val) => (val && ISO_DATE_RE.test(val) ? val : null)),
  assigneeId: z.string().trim().max(128).nullable().optional().transform((v) => v || null),
  assigneeName: z.string().trim().max(120).optional().default(''),
  meetingId: z.string().trim().max(128).nullable().optional().transform((v) => v || null),
  tags: z
    .array(z.string().trim().toLowerCase().max(40))
    .max(8)
    .optional()
    .default([])
    .transform((arr) => Array.from(new Set(arr.filter(Boolean)))),
  confidence: z
    .number()
    .finite()
    .min(0)
    .max(100)
    .optional()
    .default(70)
    .transform((n) => Math.round(n)),
  detectedLanguage: z
    .string()
    .optional()
    .transform((val): 'Tamil' | 'Tanglish' | 'English' | 'Mixed' => {
      const v = (val || '').trim().toLowerCase();
      if (v === 'tamil') return 'Tamil';
      if (v === 'tanglish') return 'Tanglish';
      if (v === 'mixed') return 'Mixed';
      return 'English';
    }),
});

export type AiGeneratedTask = z.infer<typeof aiGeneratedTaskSchema>;

/**
 * Extracts a JSON object safely even if the model wraps it in markdown fences or prose.
 */
export function extractJsonObject(rawText: string): unknown | null {
  const stripped = rawText.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
  const start = stripped.indexOf('{');
  const end = stripped.lastIndexOf('}');
  if (start === -1 || end <= start) return null;

  try {
    return JSON.parse(stripped.slice(start, end + 1));
  } catch {
    return null;
  }
}

/**
 * Grounds AI-returned IDs strictly against the supplied project context so the model
 * can never inject arbitrary/hallucinated user IDs or meeting IDs.
 */
export function groundTaskAgainstContext(
  task: AiGeneratedTask,
  projectContext: AiTaskRequest['projectContext']
): AiGeneratedTask {
  const members = projectContext.members || [];
  const meetings = projectContext.meetings || [];

  let assigneeId = task.assigneeId;
  let assigneeName = task.assigneeName;

  if (assigneeId) {
    const matched = members.find((m) => m.uid && m.uid === assigneeId);
    if (matched) {
      assigneeName = matched.name || assigneeName;
    } else {
      // Clear unverified UID
      assigneeId = null;
    }
  }

  // If AI only returned a name matching a member uniquely, resolve its UID
  if (!assigneeId && assigneeName && assigneeName.toLowerCase() !== 'self') {
    const lower = assigneeName.toLowerCase();
    const byName = members.filter(
      (m) => m.uid && (m.name || '').toLowerCase().includes(lower)
    );
    if (byName.length === 1 && byName[0].uid) {
      assigneeId = byName[0].uid;
      assigneeName = byName[0].name || assigneeName;
    }
  }

  let meetingId = task.meetingId;
  if (meetingId && !meetings.some((m) => m.id === meetingId)) {
    meetingId = null;
  }

  return {
    ...task,
    assigneeId,
    assigneeName,
    meetingId,
    module: task.module || 'General',
  };
}

export function buildTaskExtractionPrompt(input: AiTaskRequest): string {
  const today = new Date().toISOString().split('T')[0];
  const todayReadable = new Date().toLocaleDateString('en-GB', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const membersText =
    input.projectContext.members
      .map((m) => `- ${m.name} (uid: ${m.uid || 'unknown'}, role: ${m.role})`)
      .join('\n') || 'No members listed';

  const modulesText = input.projectContext.modules.join(', ') || 'None';
  const meetingsText =
    input.projectContext.meetings
      .map((m) => `- ID: ${m.id}, Name: "${m.name}", Date: ${m.date}`)
      .join('\n') || 'No recent meetings';

  return `You are an AI Project Coordinator for a software project management system.
Your job is to convert a user's casual/natural language message into a professional, structured software task.

TODAY'S DATE: ${today} (${todayReadable})

PROJECT CONTEXT:
Team Members:
${membersText}

Available Modules:
${modulesText}

Recent Meetings:
${meetingsText}

USER'S MESSAGE (may be in Tamil, Tanglish, broken English, or mixed):
"${input.message}"

INSTRUCTIONS:
1. Understand the intent from the message, even if it's in Tamil, Tanglish, or casual English.
2. Generate a professional task in English.
3. Auto-detect all fields intelligently.

TASK TYPE DETECTION:
- "bug" -> crashes, errors, not working, fix, broken, varala, aagala
- "feature" -> new thing, add, implement, create, build
- "improvement" -> enhance, optimize, update, change, better

PRIORITY DETECTION:
- "urgent" -> production down, payment issue, login blocked, security issue, data loss, urgent, asap
- "high" -> important, customer issue, major bug, blocked
- "medium" -> normal feature, UI changes, enhancement (DEFAULT)
- "low" -> minor text fix, styling, small change

DUE DATE DETECTION:
- "today" / "indha" -> ${today}
- "tomorrow" / "naalaikki" -> ${new Date(Date.now() + 86400000).toISOString().split('T')[0]}
- "next week" -> ${new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0]}
- "in 2 days" -> ${new Date(Date.now() + 2 * 86400000).toISOString().split('T')[0]}
- "in 3 days" -> ${new Date(Date.now() + 3 * 86400000).toISOString().split('T')[0]}
- If no date mentioned: suggest a reasonable date (1 day for urgent/high, 3 days for medium, 7 days for low)

ASSIGNEE DETECTION:
- Match names or roles mentioned in the message to the team members list above (use exact uid)
- If user says "me" or "naan", leave assigneeId as null and assigneeName as "Self"
- If no clear match, leave assigneeId as null and assigneeName as ""

MEETING DETECTION:
- If the message mentions a meeting, match it to the recent meetings list ID
- Otherwise use meetingId: null

TAGS:
- Extract 2-4 relevant lowercase technical tags.

OUTPUT FORMAT (respond with ONLY this JSON object, no markdown, no explanation):
{
  "taskType": "bug" | "feature" | "improvement",
  "module": "string",
  "title": "string (short, professional, max 8 words)",
  "description": "string (2-4 sentences, professional developer-friendly English)",
  "priority": "low" | "medium" | "high" | "urgent",
  "status": "pending",
  "dueDate": "YYYY-MM-DD",
  "assigneeId": null | "string",
  "assigneeName": "string",
  "meetingId": null | "string",
  "tags": ["tag1", "tag2"],
  "confidence": 0-100,
  "detectedLanguage": "Tamil" | "Tanglish" | "English" | "Mixed"
}`;
}
