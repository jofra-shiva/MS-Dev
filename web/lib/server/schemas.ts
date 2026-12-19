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
