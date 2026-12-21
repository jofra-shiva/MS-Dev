
export type UserRole = 'admin' | 'member' | 'viewer' | 'task_assigner';

export type TaskStatus = 'pending' | 'in_progress' | 'testing' | 'completed' | 'github_pushed' | 'deployed';

export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';

export type TaskType = 'bug' | 'feature' | 'improvement';

export type ActivityType =
  | 'task_created'
  | 'task_updated'
  | 'task_completed'
  | 'commit_pushed'
  | 'pr_merged'
  | 'member_added'
  | 'member_removed'
  | 'project_created';

export type NotificationType =
  | 'task_assigned'
  | 'task_completed'
  | 'deadline'
  | 'commit'
  | 'mention'
  | 'project_update'
  | 'project_request'
  | 'meeting_started'
  | 'task_move_request'
  | 'task_move_approved'
  | 'system_announcement';

export interface MSDEVUser {
  uid: string;
  email: string;
  phoneNumber?: string;
  displayName: string;
  photoURL: string;
  projectIds: string[];
  fcmTokens: string[];
  preferences: {
    theme: 'dark' | 'light';
    notifications: boolean;
  };
  githubUsername?: string;
  createdAt: Date;
  lastActive: Date;
}

export interface ProjectMember {
  role: UserRole;
  displayName: string;
  photoURL: string;
  email: string;
  phoneNumber?: string;
  joinedAt: Date;
}

export interface GitHubIntegration {
  connected: boolean;
  repoOwner: string;
  repoName: string;
  repoUrl: string;
  webhookId: number | null;
  installationId: string | null;
  connectedAt: Date | null;
}

export interface ProjectStats {
  totalTasks: number;
  completedTasks: number;
  inProgressTasks: number;
  pendingTasks: number;
  totalCommits: number;
  totalMembers: number;
  taskCounters?: Record<string, number>;
}

export interface Project {
  id: string;
  name: string;
  description: string;
  ownerId: string;
  taskPrefix: string;
  status: 'active' | 'archived' | 'completed';
  completionPercentage: number;
  members: Record<string, ProjectMember>;
  github: GitHubIntegration;
  stats: ProjectStats;
  color: string; // hex color for project card
  liveUrl?: string;
  customModules?: string[];
  createdAt: Date;
  updatedAt: Date;
}

export interface TaskAttachment {
  id: string;
  name: string;
  url: string;
  size: number;
  type: string;
  uploadedBy: string;
  uploadedAt: Date;
}

export interface TaskGitHubRef {
  lastCommitSha: string | null;
  lastCommitMessage: string | null;
  prNumber: number | null;
  branchName: string | null;
}

export interface TaskCompletionActor {
  uid: string;
  name: string;
  photo: string;
  date: Date;
}

export interface Meeting {
  id: string;
  projectId: string;
  name: string;
  date: Date;
  link: string | null;
  attendees: string[]; // User IDs
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
  endedAt?: Date;
}

export interface Task {
  id: string;
  projectId: string;
  ticketId?: string;
  title: string;
  description: string;
  type: TaskType;
  status: TaskStatus;
  priority: TaskPriority;
  module: string;
  progress: number; // 0–100
  assigneeId: string | null;
  assigneeName: string | null;
  assigneePhoto: string | null;
  dueDate: Date | null;
  tags: string[];
  attachments: TaskAttachment[];
  githubRef: TaskGitHubRef;
  meetingId?: string | null;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
  completedAt: Date | null;
  lastMovedBy?: TaskCompletionActor | null;
  completedBy?: TaskCompletionActor | null;
  moveRequests?: string[];
  approvedMovers?: string[];
}

export interface Comment {
  id: string;
  authorId: string;
  authorName: string;
  authorPhoto: string;
  text: string;
  attachments: TaskAttachment[];
  createdAt: Date;
}

export interface ActivityLog {
  id: string;
  type: ActivityType;
  userId: string;
  userName: string;
  userPhoto: string;
  taskId: string | null;
  taskTitle: string | null;
  metadata: Record<string, unknown>;
  createdAt: Date;
}

export interface GitHubEvent {
  id: string;
  type: 'push' | 'pull_request' | 'merge';
  commitSha: string;
  commitMessage: string;
  author: string;
  authorAvatar: string;
  repoFullName: string;
  taskRefs: string[];
  filesChanged: number;
  additions: number;
  deletions: number;
  branch: string;
  url: string;
  processedAt: Date;
}

export interface MSDEVNotification {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  projectId: string;
  taskId: string | null;
  read: boolean;
  createdAt: Date;
}

export interface Invitation {
  id: string;
  projectId: string;
  projectName: string;
  invitedEmail: string;
  invitedBy: string;
  invitedByName: string;
  role: 'member' | 'viewer';
  status: 'pending' | 'accepted' | 'declined';
  createdAt: Date;
  expiresAt: Date;
}

// ─────────────────────────────────────────────
// Analytics
// ─────────────────────────────────────────────
export interface DailyActivity {
  date: string; // YYYY-MM-DD
  commits: number;
  tasksCompleted: number;
  tasksCreated: number;
}

export interface ContributorStat {
  userId: string;
  displayName: string;
  photoURL: string;
  commits: number;
  tasksCompleted: number;
  tasksCreated: number;
}

export interface ProjectAnalytics {
  dailyActivity: DailyActivity[];
  contributors: ContributorStat[];
  velocityByWeek: { week: string; completed: number }[];
  moduleCompletion: { module: string; total: number; completed: number }[];
}

// ─────────────────────────────────────────────
// Chat
// ─────────────────────────────────────────────
export interface ChatMessage {
  id: string;
  chatId: string;
  senderId: string;
  text: string;
  readBy: string[]; // array of UIDs who have read it
  createdAt: Date;
  isEdited?: boolean;
  isDeleted?: boolean;
  mediaUrl?: string;
  mediaType?: 'image' | 'audio' | 'file';
  isSystem?: boolean;
  systemType?: 'task_update' | 'task_assignment' | 'meeting_invite';
  // systemData for meeting_invite:
  //   { meetingId, name, startedAt (ISO string), joinedBy: [{uid, displayName, photoURL, joinedAt}], endedAt (ISO string) }
  systemData?: any;
}

export interface Chat {
  id: string;
  type: 'direct' | 'group';
  participants: string[]; // array of UIDs
  participantDetails: Record<string, { displayName: string; photoURL: string; email: string }>;
  unreadCounts?: Record<string, number>;
  lastMessage?: {
    text: string;
    senderId: string;
    createdAt: Date;
  };
  updatedAt: Date;
  createdAt: Date;
  // For group chats
  name?: string;
  projectId?: string;
}

// ─────────────────────────────────────────────
// MSDev 2.0 — Client Project Tracking
// ─────────────────────────────────────────────
export type MilestoneStatus =
  | 'not_started'
  | 'in_progress'
  | 'under_review'
  | 'completed'
  | 'delayed';

export type ApprovalStatus = 'pending' | 'approved' | 'rejected';

export type ProgressUpdateStatus = 'submitted' | 'approved' | 'rejected' | 'published';

export interface ClientVisibilitySettings {
  showTimeline: boolean;
  showMilestones: boolean;
  showDeliverables: boolean;
  showDeliveryDate: boolean;
  showPayments?: boolean;
}

export interface ProjectClientPortalConfig {
  enabled: boolean;
  clientVisibleName: string;
  clientVisibleDescription: string;
  expectedDeliveryDate: string | null;
  completionStatus: MilestoneStatus;
  overallProgress: number;
  visibility: ClientVisibilitySettings;
  updatedAt?: string;
}

export interface ClientRecord {
  id: string;
  name: string;
  company: string;
  email: string;
  phone?: string;
  notes?: string;
  authUid?: string | null;
  status: 'active' | 'inactive';
  projectIds: string[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface ClientAccessTokenMeta {
  id: string;
  tokenPrefix: string;
  clientId: string;
  projectId: string;
  label: string;
  expiresAt: string;
  revokedAt: string | null;
  revokedBy: string | null;
  createdBy: string;
  createdAt: string;
  lastUsedAt: string | null;
  useCount: number;
  isExpired: boolean;
  isRevoked: boolean;
}

export interface Milestone {
  id: string;
  projectId: string;
  title: string;
  clientDescription: string;
  plannedStartDate: string | null;
  expectedCompletionDate: string | null;
  status: MilestoneStatus;
  completionPercentage: number;
  weight: number;
  approvalStatus: ApprovalStatus;
  clientVisible: boolean;
  order: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  approvedBy?: string | null;
  approvedAt?: string | null;
}

export interface ProgressUpdate {
  id: string;
  projectId: string;
  milestoneId: string | null;
  milestoneTitle?: string | null;
  completedWorkSummary: string;
  clientSummary: string;
  status: ProgressUpdateStatus;
  submittedBy: string;
  submittedByName: string;
  submittedAt: string;
  reviewedBy?: string | null;
  reviewedByName?: string | null;
  reviewedAt?: string | null;
  rejectionReason?: string | null;
  publishedBy?: string | null;
  publishedAt?: string | null;
  updatedAt: string;
}

export interface ProjectDeliverable {
  id: string;
  projectId: string;
  milestoneId: string | null;
  updateId: string | null;
  title: string;
  description: string;
  url: string;
  fileType: string;
  approvalStatus: ApprovalStatus;
  clientVisible: boolean;
  uploadedBy: string;
  uploadedByName: string;
  createdAt: string;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
}

export interface AuditLogEntry {
  id: string;
  action: string;
  entityType:
    | 'client'
    | 'project'
    | 'milestone'
    | 'progress_update'
    | 'deliverable'
    | 'access_token'
    | 'organisation'
    | 'organisation_member'
    | 'organisation_invitation'
    | 'organisation_join_request'
    | 'organisation_request';
  entityId: string;
  projectId: string | null;
  clientId: string | null;
  organisationId?: string | null;
  actorUid: string;
  actorEmail: string | null;
  actorRole: string;
  details: Record<string, unknown>;
  createdAt: string;
}

// ─────────────────────────────────────────────
// Organisation-First Workspace
// ─────────────────────────────────────────────
export type OrganisationRole = 'owner' | 'admin' | 'manager' | 'member' | 'viewer';

export type OrganisationType =
  | 'Software Company'
  | 'Digital Agency'
  | 'Freelancer'
  | 'College / Student Team'
  | 'Other';

export type TeamSizeOption = '1-5' | '6-20' | '21-50' | '50+';

/** Reserved for future paid plans — never required during signup. */
export interface OrganisationBillingInfo {
  billingEmail?: string | null;
  billingAddress?: string | null;
  gstNumber?: string | null;
}

export interface OrganisationPortalDefaults {
  accessMode: 'link' | 'account' | 'both';
  defaultExpiryDays: number;
  showDeliveryDate: boolean;
  showDeliverables: boolean;
  milestones: Array<{ title: string; weight: number }>;
}

export interface Organisation {
  id: string;
  name: string;
  slug: string;
  logoUrl: string | null;
  industry: string;
  organisationType?: OrganisationType | string;
  teamSize?: TeamSizeOption | string | null;
  website: string | null;
  contactInfo: string | null;
  phone?: string | null;
  workEmail?: string | null;
  ownerName?: string | null;
  ownerEmail?: string | null;
  country?: string | null;
  timezone?: string | null;
  githubOrgName?: string | null;
  termsAcceptedAt?: string | null;
  privacyAcceptedAt?: string | null;
  onboardingStep?: number;
  onboardingCompleted?: boolean;
  portalDefaults?: OrganisationPortalDefaults | null;
  billing?: OrganisationBillingInfo | null;
  ownerUid: string;
  allowJoinRequests: boolean;
  memberCount?: number;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface OrganisationSummary {
  id: string;
  name: string;
  slug: string;
  logoUrl: string | null;
  industry: string;
  organisationType?: string;
  onboardingStep?: number;
  onboardingCompleted?: boolean;
  role: OrganisationRole;
  ownerUid: string;
  allowJoinRequests: boolean;
}

export interface OrganisationMember {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  role: OrganisationRole;
  status: 'active' | 'suspended' | 'disabled';
  statusChangedBy?: {
    name: string;
    role: string;
    reason?: string;
    organisationName?: string | null;
    at?: string | null;
  } | null;
  joinedAt: string | null;
  invitedBy: string | null;
}

export interface OrganisationInvitation {
  id: string;
  orgId: string;
  orgName: string;
  email: string;
  role: Exclude<OrganisationRole, 'owner'>;
  status: 'pending' | 'accepted' | 'revoked' | 'expired';
  invitedBy: string;
  invitedByName: string;
  createdAt: string | null;
  expiresAt: string | null;
  acceptedAt: string | null;
}

export interface OrganisationJoinRequest {
  id: string;
  orgId: string;
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  message: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
}

export interface OrganisationRegistrationRequest {
  id: string;
  name: string;
  slug: string;
  organisationType: string;
  teamSize: string;
  phone: string | null;
  website: string | null;
  description: string | null;
  ownerUid: string;
  ownerName: string;
  ownerEmail: string;
  emailVerified: boolean;
  status: 'pending_approval' | 'approved' | 'rejected';
  rejectionReason: string | null;
  approvedOrgId: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  createdAt: string | null;
}

export type PaymentMethod = 'upi' | 'bank_transfer' | 'cash' | 'card' | 'other';
export type PaymentRecordStatus = 'paid' | 'pending' | 'promised' | 'submitted';
export type BillingAckStatus = 'pending' | 'confirmed' | 'disputed';

export interface ClientBillingAck {
  status: BillingAckStatus;
  note: string;
  updatedAt: string | null;
}

export interface ClientPaymentRecord {
  id: string;
  clientId: string;
  projectId: string | null;
  projectName?: string | null;
  amount: number;
  date: string;
  dueDate?: string | null;
  method: PaymentMethod;
  status: PaymentRecordStatus;
  reference: string;
  note: string;
  submittedByClient?: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface ClientBillingSummary {
  totalAmount: number;
  currency: string;
  paidAmount: number;
  pendingAmount: number;
  overpaidAmount: number;
  scheduledPendingAmount: number;
  awaitingVerificationAmount: number;
  paymentProgress: number;
  paymentStatus: 'unpaid' | 'partial' | 'paid';
  clientAck: ClientBillingAck;
}

export interface ClientPortalPaymentPayload {
  summary: ClientBillingSummary;
  history: Array<{
    id: string;
    amount: number;
    date: string;
    dueDate: string | null;
    method: PaymentMethod;
    status: PaymentRecordStatus;
    reference: string;
    note: string;
    submittedByClient: boolean;
  }>;
}

/** Strict client-facing read-only payload — never includes internal data. */
export interface ClientPortalPayload {
  project: {
    id: string;
    name: string;
    description: string;
    status: MilestoneStatus;
    overallProgress: number;
    expectedDeliveryDate: string | null;
  };
  milestones: Array<{
    id: string;
    title: string;
    description: string;
    plannedStartDate: string | null;
    expectedCompletionDate: string | null;
    status: MilestoneStatus;
    completionPercentage: number;
    order: number;
  }>;
  progressTimeline: Array<{
    id: string;
    milestoneId: string | null;
    milestoneTitle: string | null;
    summary: string;
    publishedAt: string;
  }>;
  deliverables: Array<{
    id: string;
    milestoneId: string | null;
    title: string;
    description: string;
    url: string;
    fileType: string;
    publishedAt: string;
  }>;
  visibility: ClientVisibilitySettings;
  payments?: ClientPortalPaymentPayload | null;
  meta: {
    expiresAt: string | null;
    generatedAt: string;
  };
}
