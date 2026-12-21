export interface FeaturePageData {
  slug: string;
  name: string;
  eyebrow: string;
  title: string;
  metaTitle: string;
  metaDescription: string;
  keywords: string[];
  summary: string;
  highlights: Array<{ title: string; description: string }>;
  useCases: Array<{ role: string; benefit: string }>;
  workflowNote?: string;
  relatedSlugs: string[];
}

export const FEATURE_PAGES: FeaturePageData[] = [
  {
    slug: 'project-management',
    name: 'Project Management',
    eyebrow: 'Core Platform',
    title: 'Software Project Management Built for Independent Organisations',
    metaTitle: 'Software Project Management Tool for Teams',
    metaDescription:
      'Organize software projects with ticket prefixes, custom modules, role-based access, approval-gated client links, and isolated organisation workspaces in MS-DEV.',
    keywords: [
      'software project management software',
      'software development management tool',
      'organisation project workspace',
      'project delivery management',
    ],
    summary:
      'MS-DEV structures every company inside its own isolated organisation workspace so owners, project managers, and developers can run multiple software projects without mixing private data, team permissions, or client access.',
    highlights: [
      {
        title: 'Organisation-First Isolation',
        description:
          'Each organisation manages its own members, approval requests, roles, projects, and private client records with Firestore security rule boundaries.',
      },
      {
        title: 'Ticket Prefixes & Custom Modules',
        description:
          'Give every project a structured ticket prefix (such as MSD) and organize work across reusable feature modules tailored to your codebase.',
      },
      {
        title: 'Grouped Workspace Navigation',
        description:
          'Switch cleanly between Project Overview, Workspace (Workboard & Task Tracker), Insights (Analytics & Activity), Collaboration (Meetings, GitHub & Client Portal), and Settings.',
      },
      {
        title: 'Approval-Based Onboarding',
        description:
          'New organisation registrations require verified email addresses and Super Admin approval before workspaces go live.',
      },
    ],
    useCases: [
      {
        role: 'Organisation Owners',
        benefit: 'Keep full oversight of members, invitations, roles, projects, and client boundaries in one workspace.',
      },
      {
        role: 'Project Managers',
        benefit: 'Coordinate milestones, deadlines, task ownership, and release readiness without losing context across tools.',
      },
      {
        role: 'Software Agencies',
        benefit: 'Run internal engineering delivery alongside approval-controlled client visibility for every engagement.',
      },
    ],
    relatedSlugs: ['task-management', 'client-portal', 'analytics'],
  },
  {
    slug: 'task-management',
    name: 'Task Management & Workboard',
    eyebrow: 'Execution',
    title: 'Developer Task Management with Workboard & Task Tracker',
    metaTitle: 'Developer Task Management & Kanban Workboard',
    metaDescription:
      'Manage developer tasks with drag-and-drop Workboard columns (Kanban-style workflow), structured Task Tracker tables, assignments, comments, and automated email alerts.',
    keywords: [
      'developer task management',
      'kanban project management',
      'software development workflow',
      'issue tracking for developers',
    ],
    summary:
      'Track every feature, bug, and delivery item from initial backlog through review and completion using MS-DEV’s drag-and-drop Workboard (Kanban-style task board) and spreadsheet-style Task Tracker.',
    highlights: [
      {
        title: 'Drag-and-Drop Workboard',
        description:
          'Move tasks smoothly across Pending, In Progress, Testing, GitHub, Deployed, and Completed stages with role-aware move controls.',
      },
      {
        title: 'Structured Task Tracker',
        description:
          'Filter, sort, and inspect large task lists in a clean table view with statuses, priorities, modules, due dates, and assignees.',
      },
      {
        title: 'Task Discussions & @Mentions',
        description:
          'Collaborate directly inside task detail modals with comments, status history, and real-time in-app notifications routed securely through the server.',
      },
      {
        title: 'Automated Task Email Notifications',
        description:
          'Send transactional email alerts for task assignments, reassignments, due-date changes, completions, approvals, and overdue reminders when email delivery is configured.',
      },
    ],
    useCases: [
      {
        role: 'Software Developers',
        benefit: 'See assigned tasks, priorities, editor sync status, and stage expectations without hunting through chat threads.',
      },
      {
        role: 'Team Leads',
        benefit: 'Enforce task ownership with move-permission requests and keep board progress aligned with actual delivery.',
      },
      {
        role: 'QA & Reviewers',
        benefit: 'Track items entering Testing and review progress before marking deliverables ready for completion.',
      },
    ],
    relatedSlugs: ['ai-task-creation', 'github-integration', 'project-management'],
  },
  {
    slug: 'ai-task-creation',
    name: 'AI-Assisted Task Creation',
    eyebrow: 'Productivity',
    title: 'Draft Structured Developer Tasks Faster with AI Assistance',
    metaTitle: 'AI Task Management & Meeting-to-Tasks Creation',
    metaDescription:
      'Convert natural-language updates and meeting notes into structured tasks with title, description, priority, module, and assignee suggestions inside MS-DEV.',
    keywords: [
      'ai task management',
      'ai-assisted task creation',
      'meeting to tasks software',
      'developer productivity tool',
    ],
    summary:
      'Instead of manually filling out repetitive ticket forms after standups or client calls, MS-DEV lets authorized team members draft structured task payloads from plain language through a server-side validated API endpoint.',
    highlights: [
      {
        title: 'Server-Side AI Endpoint',
        description:
          'Task drafting runs through the protected `/api/ai-task` backend route so provider credentials remain server-side rather than exposed in browser or mobile clients.',
      },
      {
        title: 'Structured Field Drafting',
        description:
          'Generates structured task details—title, description, priority, module, and suggested assignee—that creators review before committing to the board.',
      },
      {
        title: 'Meeting Context Preservation',
        description:
          'Link created tasks back to project meetings so developers understand why work was scheduled and reviewers keep clear traceability.',
      },
      {
        title: 'Human Review First',
        description:
          'AI suggestions are always editable drafts—nothing becomes client-visible or modifies milestone percentages without explicit human action.',
      },
    ],
    useCases: [
      {
        role: 'Project Managers',
        benefit: 'Turn brief instructions or meeting action items into clear tickets in seconds while keeping final editorial control.',
      },
      {
        role: 'Startup Engineering Teams',
        benefit: 'Maintain consistent ticket quality and metadata without slowing down fast-moving product iterations.',
      },
    ],
    workflowNote:
      'Availability of live AI generation depends on the configured server-side AI provider key in the deployment environment.',
    relatedSlugs: ['task-management', 'project-management', 'analytics'],
  },
  {
    slug: 'github-integration',
    name: 'GitHub Integration',
    eyebrow: 'Engineering Sync',
    title: 'Connect GitHub Webhooks Directly to Your Project Workflow',
    metaTitle: 'GitHub Task Integration & Commit Tracking',
    metaDescription:
      'Connect project repositories to MS-DEV with GitHub webhooks to log commit activity, match ticket IDs automatically, and track engineering progress alongside tasks.',
    keywords: [
      'github task integration',
      'github commit verification',
      'developer activity tracking',
      'software development workflow',
    ],
    summary:
      'Keep task boards aligned with real code movement. MS-DEV listens to GitHub webhook events, records repository activity inside each project, and matches ticket identifiers referenced in commits.',
    highlights: [
      {
        title: 'Project-Level Webhook Logging',
        description:
          'Repository events are recorded into protected `github_events` timelines accessible only to authorized project members.',
      },
      {
        title: 'Ticket ID Matching',
        description:
          'Reference project ticket prefixes in commit messages so task status and repository activity stay connected without manual status chasing.',
      },
      {
        title: 'VS Code Extension Companion',
        description:
          'Developers can pair the MSDEV Tasks VS Code extension (.vsix) to inspect and update assigned project tasks directly from the editor.',
      },
      {
        title: 'Internal-Only Visibility',
        description:
          'Commit diffs, source code, and raw webhook activity remain strictly inside the internal workspace and are never exposed in the Client Portal.',
      },
    ],
    useCases: [
      {
        role: 'Engineering Leads',
        benefit: 'See real commit activity alongside project tasks without asking developers for manual status updates.',
      },
      {
        role: 'Software Developers',
        benefit: 'Work in GitHub and VS Code while keeping project tracking synchronized automatically.',
      },
    ],
    relatedSlugs: ['task-management', 'analytics', 'client-portal'],
  },
  {
    slug: 'client-portal',
    name: 'Client Portal',
    eyebrow: 'Client Engagement',
    title: 'Secure, Approval-Gated Client Project Management Portal',
    metaTitle: 'Client Project Management Portal Software',
    metaDescription:
      'Share approved milestones, progress updates, deliverables, and expected delivery dates with clients using expiring, revocable access links—while keeping internal work private.',
    keywords: [
      'client project management portal',
      'client progress tracking',
      'secure client access links',
      'agency client portal software',
    ],
    summary:
      'Give external clients calm, transparent visibility into their projects without exposing internal task discussions, private meeting notes, GitHub commits, or developer analytics.',
    highlights: [
      {
        title: 'Approval-Gated Progress Updates',
        description:
          'Developers and managers submit progress updates internally; only Admin-approved and published updates appear in the Client Portal.',
      },
      {
        title: 'Structured Milestones',
        description:
          'Track milestones with planned dates, statuses (Not Started, In Progress, Under Review, Completed, Delayed), and explicit completion calculations.',
      },
      {
        title: 'Expiring & Revocable Access Tokens',
        description:
          'Generate project-specific client access links backed by hashed tokens validated server-side, with expiration dates and instant revocation.',
      },
      {
        title: 'Strict Internal Privacy Boundary',
        description:
          'Internal tasks, employee details, private meetings, commit diffs, AI risk scores, and other clients’ projects are never exposed to client accounts or token views.',
      },
    ],
    useCases: [
      {
        role: 'Digital & Software Agencies',
        benefit: 'Reduce repetitive status-update emails with a single read-only portal showing approved milestones and deliverables.',
      },
      {
        role: 'Clients & Stakeholders',
        benefit: 'Check project status, expected delivery dates, and approved documents through one clean link.',
      },
    ],
    relatedSlugs: ['project-management', 'analytics', 'task-management'],
  },
  {
    slug: 'analytics',
    name: 'Project Progress & Analytics',
    eyebrow: 'Insights',
    title: 'Clear Project Progress Tracking & Team Activity Insights',
    metaTitle: 'Project Progress Tracking & Developer Analytics',
    metaDescription:
      'Monitor task completion, project activity logs, milestone status, and team progress with MS-DEV’s real-time analytics and audit trail views.',
    keywords: [
      'project progress tracking',
      'developer collaboration platform',
      'team productivity analytics',
      'software project reporting',
    ],
    summary:
      'Stay ahead of delivery milestones with accurate completion counts, stage breakdowns, activity timelines, and immutable server-side audit logs across organisations and projects.',
    highlights: [
      {
        title: 'Real-Time Completion Breakdown',
        description:
          'Measure actual task totals across Pending, In Progress, Testing, GitHub, Deployed, and Completed stages without inflated or arbitrary percentages.',
      },
      {
        title: 'Project Activity Timelines',
        description:
          'Review chronological task updates, status transitions, completions, and team events in one unified Activity view.',
      },
      {
        title: 'Admin Audit Logging',
        description:
          'Sensitive administrative actions—organisation approvals, role changes, client links, and account status updates—are recorded in protected audit logs.',
      },
      {
        title: 'Role-Scoped Dashboards',
        description:
          'Super Admins oversee global platform metrics while Organisation Owners, Managers, and Developers see strictly scoped views relevant to their role.',
      },
    ],
    useCases: [
      {
        role: 'Project Managers',
        benefit: 'Identify blocked tasks and approaching deadlines early using real task state counts.',
      },
      {
        role: 'Organisation Admins',
        benefit: 'Maintain clear governance across project activity, member access changes, and client portal actions.',
      },
    ],
    relatedSlugs: ['project-management', 'task-management', 'github-integration'],
  },
];

export function getFeatureBySlug(slug: string): FeaturePageData | undefined {
  return FEATURE_PAGES.find((f) => f.slug === slug);
}
