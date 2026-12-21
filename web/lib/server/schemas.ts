import { z } from 'zod';

export const milestoneStatusSchema = z.enum([
  'not_started',
  'in_progress',
  'under_review',
  'completed',
  'delayed',
]);

export const approvalStatusSchema = z.enum(['pending', 'approved', 'rejected']);

const isoDateString = z
  .string()
  .trim()
  .refine((val) => !Number.isNaN(Date.parse(val)), { message: 'Invalid date format' });

const safeHttpUrl = z
  .string()
  .trim()
  .url('Must be a valid URL')
  .refine((val) => val.startsWith('https://') || val.startsWith('http://'), {
    message: 'URL must use http or https protocol',
  });

const optionalPhoneSchema = z
  .string()
  .trim()
  .refine((val) => val === '' || /^\+91[0-9]{10}$/.test(val), {
    message: 'Phone must be empty or +91 followed by 10 digits with no spaces',
  });

export const createClientSchema = z.object({
  name: z.string().trim().min(2, 'Client name is required').max(120),
  company: z.string().trim().min(1, 'Company name is required').max(160),
  email: z.string().trim().email('Valid email is required').max(200),
  phone: optionalPhoneSchema.optional().default(''),
  notes: z.string().trim().max(2000).optional().default(''),
  authUid: z.string().trim().max(128).nullable().optional(),
  createAuthAccount: z.boolean().optional().default(false),
  initialPassword: z.string().min(8).max(128).optional(),
});

export const updateClientSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  company: z.string().trim().min(1).max(160).optional(),
  email: z.string().trim().email().max(200).optional(),
  phone: optionalPhoneSchema.optional(),
  notes: z.string().trim().max(2000).optional(),
  authUid: z.string().trim().max(128).nullable().optional(),
  status: z.enum(['active', 'inactive']).optional(),
});

export const createClientProjectSchema = z.object({
  name: z.string().trim().min(2, 'Project name is required').max(120),
  description: z.string().trim().max(2000).optional().default(''),
  liveUrl: z
    .string()
    .trim()
    .refine(
      (val) => val === '' || val.startsWith('https://') || val.startsWith('http://'),
      { message: 'Live URL must start with http:// or https://' }
    )
    .optional()
    .default(''),
  taskPrefix: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{2,8}$/, 'Task prefix must be 2–8 uppercase letters/digits')
    .optional(),
  color: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/).optional().default('#10b981'),
  clientVisibleName: z.string().trim().min(2).max(120).optional(),
  clientVisibleDescription: z.string().trim().max(2000).optional().default(''),
  expectedDeliveryDate: isoDateString.nullable().optional(),
  assigneeUids: z.array(z.string().trim().min(1).max(128)).max(50).optional().default([]),
  managerUids: z.array(z.string().trim().min(1).max(128)).max(20).optional().default([]),
});

export const updateClientPortalSettingsSchema = z.object({
  clientId: z.string().trim().max(128).nullable().optional(),
  enabled: z.boolean().optional(),
  clientVisibleName: z.string().trim().min(1).max(120).optional(),
  clientVisibleDescription: z.string().trim().max(2000).optional(),
  expectedDeliveryDate: isoDateString.nullable().optional(),
  completionStatus: milestoneStatusSchema.optional(),
  visibility: z
    .object({
      showTimeline: z.boolean().optional(),
      showMilestones: z.boolean().optional(),
      showDeliverables: z.boolean().optional(),
      showDeliveryDate: z.boolean().optional(),
      showPayments: z.boolean().optional(),
    })
    .optional(),
});

export const createMilestoneSchema = z.object({
  title: z.string().trim().min(2, 'Milestone title is required').max(160),
  clientDescription: z.string().trim().max(2000).optional().default(''),
  plannedStartDate: isoDateString.nullable().optional(),
  expectedCompletionDate: isoDateString.nullable().optional(),
  status: milestoneStatusSchema.optional().default('not_started'),
  completionPercentage: z.number().min(0).max(100).optional().default(0),
  weight: z.number().positive('Weight must be positive').max(1000).optional().default(1),
  approvalStatus: approvalStatusSchema.optional().default('pending'),
  clientVisible: z.boolean().optional().default(false),
  order: z.number().int().min(0).max(10000).optional(),
});

export const updateMilestoneSchema = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  clientDescription: z.string().trim().max(2000).optional(),
  plannedStartDate: isoDateString.nullable().optional(),
  expectedCompletionDate: isoDateString.nullable().optional(),
  status: milestoneStatusSchema.optional(),
  completionPercentage: z.number().min(0).max(100).optional(),
  weight: z.number().positive().max(1000).optional(),
  approvalStatus: approvalStatusSchema.optional(),
  clientVisible: z.boolean().optional(),
  order: z.number().int().min(0).max(10000).optional(),
});

/** Limited schema for PM/Developer milestone completion requests. */
export const requestMilestoneReviewSchema = z.object({
  status: z.enum(['in_progress', 'under_review', 'delayed']),
  note: z.string().trim().max(1000).optional().default(''),
});

export const submitProgressUpdateSchema = z.object({
  milestoneId: z.string().trim().max(128).nullable().optional(),
  completedWorkSummary: z.string().trim().min(5, 'Completed work summary is required').max(4000),
  clientSummary: z.string().trim().max(2000).optional(),
});

export const reviewProgressUpdateSchema = z.object({
  action: z.enum(['approve', 'reject', 'publish', 'edit']),
  clientSummary: z.string().trim().min(2).max(2000).optional(),
  rejectionReason: z.string().trim().max(1000).optional(),
});

export const createDeliverableSchema = z.object({
  milestoneId: z.string().trim().max(128).nullable().optional(),
  updateId: z.string().trim().max(128).nullable().optional(),
  title: z.string().trim().min(2, 'Title is required').max(160),
  description: z.string().trim().max(1000).optional().default(''),
  url: safeHttpUrl,
  fileType: z.string().trim().max(60).optional().default('link'),
});

export const reviewDeliverableSchema = z.object({
  approvalStatus: approvalStatusSchema.optional(),
  clientVisible: z.boolean().optional(),
  title: z.string().trim().min(2).max(160).optional(),
  description: z.string().trim().max(1000).optional(),
});

export const generateAccessTokenSchema = z.object({
  label: z.string().trim().min(2, 'Label is required').max(100),
  expiresInDays: z.number().int().min(1).max(365).default(30),
});

export const paymentMethodSchema = z.enum(['upi', 'bank_transfer', 'cash', 'card', 'other']);
export const paymentRecordStatusSchema = z.enum(['paid', 'pending', 'promised', 'submitted']);

export const updateClientBillingSchema = z.object({
  totalAmount: z.number().finite().min(0, 'Total amount cannot be negative').max(1_000_000_000),
  currency: z.string().trim().toUpperCase().min(3).max(3).optional().default('INR'),
});

export const createClientPaymentSchema = z.object({
  amount: z.number().finite().positive('Payment amount must be greater than 0').max(1_000_000_000),
  date: isoDateString,
  dueDate: isoDateString.nullable().optional(),
  method: paymentMethodSchema.default('upi'),
  status: paymentRecordStatusSchema.default('paid'),
  projectId: z.string().trim().max(128).nullable().optional(),
  reference: z.string().trim().max(120).optional().default(''),
  note: z.string().trim().max(500).optional().default(''),
});

export const updateClientPaymentSchema = z.object({
  amount: z.number().finite().positive().max(1_000_000_000).optional(),
  date: isoDateString.optional(),
  dueDate: isoDateString.nullable().optional(),
  method: paymentMethodSchema.optional(),
  status: paymentRecordStatusSchema.optional(),
  projectId: z.string().trim().max(128).nullable().optional(),
  reference: z.string().trim().max(120).optional(),
  note: z.string().trim().max(500).optional(),
});

export const clientPaymentActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('confirm_summary'),
    note: z.string().trim().max(500).optional().default(''),
  }),
  z.object({
    action: z.literal('report_issue'),
    note: z.string().trim().min(3, 'Please describe the issue').max(500),
  }),
  z.object({
    action: z.literal('promise_due'),
    amount: z.number().finite().positive('Amount must be greater than 0').max(1_000_000_000),
    dueDate: isoDateString,
    note: z.string().trim().max(500).optional().default(''),
  }),
  z.object({
    action: z.literal('submit_payment'),
    paymentId: z.string().trim().max(128).optional(),
    amount: z.number().finite().positive('Amount must be greater than 0').max(1_000_000_000),
    date: isoDateString,
    method: paymentMethodSchema.default('upi'),
    reference: z.string().trim().min(2, 'Please enter a transaction/UTR reference').max(120),
    note: z.string().trim().max(500).optional().default(''),
  }),
]);

export function formatZodError(error: z.ZodError): string {
  return error.issues
    .map((issue) => {
      const path = issue.path.length ? `${issue.path.join('.')}: ` : '';
      return `${path}${issue.message}`;
    })
    .join('; ');
}

// ─────────────────────────────────────────────
// Organisation-First Workspace Schemas
// ─────────────────────────────────────────────
export const organisationRoleSchema = z.enum(['owner', 'admin', 'manager', 'member', 'viewer']);
export const invitableOrganisationRoleSchema = z.enum(['admin', 'manager', 'member', 'viewer']);

const optionalSafeUrl = z
  .string()
  .trim()
  .refine(
    (val) => val === '' || val.startsWith('https://') || val.startsWith('http://'),
    { message: 'URL must start with http:// or https://' }
  )
  .optional()
  .default('');

export const createOrganisationSchema = z.object({
  name: z.string().trim().min(2, 'Organisation name must be at least 2 characters').max(120),
  logoUrl: optionalSafeUrl,
  industry: z.string().trim().min(2, 'Industry or organisation type is required').max(100).optional().default('Software Company'),
  organisationType: z
    .enum(['Software Company', 'Digital Agency', 'Freelancer', 'College / Student Team', 'Other'])
    .optional(),
  teamSize: z.enum(['1-5', '6-20', '21-50', '50+']).nullable().optional(),
  phone: z
    .string()
    .trim()
    .refine((val) => val === '' || /^[+0-9()-]{7,20}$/.test(val), {
      message: 'Enter a valid phone number',
    })
    .optional()
    .default(''),
  website: optionalSafeUrl,
  contactInfo: z.string().trim().max(300).optional().default(''),
  allowJoinRequests: z.boolean().optional().default(true),
  acceptTerms: z.boolean().optional(),
  acceptPrivacy: z.boolean().optional(),
});

export const updateOrganisationSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9][a-z0-9-]{1,46}[a-z0-9]$/, 'Slug must be 3–48 lowercase letters, numbers, or hyphens')
    .optional(),
  logoUrl: optionalSafeUrl.optional(),
  industry: z.string().trim().min(2).max(100).optional(),
  organisationType: z
    .enum(['Software Company', 'Digital Agency', 'Freelancer', 'College / Student Team', 'Other'])
    .optional(),
  teamSize: z.enum(['1-5', '6-20', '21-50', '50+']).nullable().optional(),
  phone: z.string().trim().max(25).optional(),
  website: optionalSafeUrl.optional(),
  contactInfo: z.string().trim().max(300).optional(),
  country: z.string().trim().max(80).optional(),
  timezone: z.string().trim().max(80).optional(),
  githubOrgName: z.string().trim().max(100).optional(),
  allowJoinRequests: z.boolean().optional(),
  onboardingStep: z.number().int().min(1).max(6).optional(),
  onboardingCompleted: z.boolean().optional(),
  portalDefaults: z
    .object({
      accessMode: z.enum(['link', 'account', 'both']).default('link'),
      defaultExpiryDays: z.number().int().min(1).max(365).default(30),
      showDeliveryDate: z.boolean().default(true),
      showDeliverables: z.boolean().default(true),
      milestones: z
        .array(
          z.object({
            title: z.string().trim().min(2).max(120),
            weight: z.number().min(1).max(100),
          })
        )
        .max(20)
        .refine(
          (arr) => arr.length === 0 || Math.round(arr.reduce((sum, m) => sum + m.weight, 0)) === 100,
          { message: 'Milestone weight percentages must add up to 100%' }
        ),
    })
    .nullable()
    .optional(),
});

export const createOrgClientSchema = z.object({
  company: z.string().trim().min(2, 'Client company name is required').max(160),
  name: z.string().trim().min(2, 'Contact person name is required').max(120),
  email: z.string().trim().email('Valid contact email is required').max(200),
  phone: z.string().trim().max(25).optional().default(''),
  notes: z.string().trim().max(2000).optional().default(''),
});

export const createOrgProjectSchema = z.object({
  name: z.string().trim().min(2, 'Project name is required').max(120),
  taskPrefix: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{2,8}$/, 'Ticket prefix must be 2–8 uppercase letters/digits'),
  description: z.string().trim().max(2000).optional().default(''),
  modules: z.array(z.string().trim().min(1).max(60)).max(20).optional().default([]),
  clientId: z.string().trim().max(128).nullable().optional(),
  githubRepoUrl: optionalSafeUrl,
  liveUrl: optionalSafeUrl,
  startDate: z.string().trim().optional().default(''),
  targetDate: z.string().trim().optional().default(''),
});

export const acceptPendingInviteByIdSchema = z.object({
  orgId: z.string().trim().min(1).max(128),
  inviteId: z.string().trim().min(1).max(128),
});

export const createOrgInvitationSchema = z.object({
  email: z.string().trim().email('Valid email address is required').max(200),
  role: invitableOrganisationRoleSchema.default('member'),
  expiresInDays: z.number().int().min(1).max(30).optional().default(7),
});

export const acceptOrgInvitationSchema = z.object({
  token: z.string().trim().min(16, 'Invalid invitation token').max(200),
});

export const updateOrgMemberRoleSchema = z.object({
  uid: z.string().trim().min(1).max(128),
  role: invitableOrganisationRoleSchema,
});

export const submitJoinRequestSchema = z.object({
  message: z.string().trim().max(500).optional().default(''),
});

export const reviewJoinRequestSchema = z.object({
  requestId: z.string().trim().min(1).max(128),
  action: z.enum(['approve', 'reject']),
  role: invitableOrganisationRoleSchema.optional().default('member'),
});
