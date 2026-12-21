import type { OrganisationRole, UserRole } from '@/types';

export type ModuleKey =
  | 'overview'
  | 'workboard'
  | 'tracker'
  | 'analytics'
  | 'activity'
  | 'meetings'
  | 'github'
  | 'client_portal'
  | 'settings'
  | 'team'
  | 'clients'
  | 'organisations'
  | 'users'
  | 'audit_logs'
  | 'notifications'
  | 'integrations'
  | 'platform_settings';

export type PermissionAction = 'read' | 'create' | 'update' | 'delete';

export interface ModulePermission {
  read: boolean;
  create: boolean;
  update: boolean;
  delete: boolean;
}

export type PermissionMatrix = Record<ModuleKey, ModulePermission>;

export const ALL_MODULES: Array<{ key: ModuleKey; label: string; scope: 'workspace' | 'platform' }> = [
  { key: 'overview', label: 'Overview', scope: 'workspace' },
  { key: 'workboard', label: 'Workboard', scope: 'workspace' },
  { key: 'tracker', label: 'Tracker', scope: 'workspace' },
  { key: 'analytics', label: 'Analytics', scope: 'workspace' },
  { key: 'activity', label: 'Activity', scope: 'workspace' },
  { key: 'meetings', label: 'Meetings', scope: 'workspace' },
  { key: 'github', label: 'GitHub', scope: 'workspace' },
  { key: 'client_portal', label: 'Client Portal', scope: 'workspace' },
  { key: 'settings', label: 'Settings', scope: 'workspace' },
  { key: 'team', label: 'Team Management', scope: 'workspace' },
  { key: 'clients', label: 'Client Records', scope: 'workspace' },
  { key: 'notifications', label: 'Notifications', scope: 'workspace' },
  { key: 'organisations', label: 'All Organisations', scope: 'platform' },
  { key: 'users', label: 'All Users', scope: 'platform' },
  { key: 'audit_logs', label: 'Audit Logs', scope: 'platform' },
  { key: 'integrations', label: 'Platform Integrations', scope: 'platform' },
  { key: 'platform_settings', label: 'Platform Settings', scope: 'platform' },
];

const ALLOW_ALL: ModulePermission = { read: true, create: true, update: true, delete: true };
const READ_ONLY: ModulePermission = { read: true, create: false, update: false, delete: false };
const DENY_ALL: ModulePermission = { read: false, create: false, update: false, delete: false };
const CRU: ModulePermission = { read: true, create: true, update: true, delete: false };

function emptyMatrix(): PermissionMatrix {
  return ALL_MODULES.reduce((acc, m) => {
    acc[m.key] = { ...DENY_ALL };
    return acc;
  }, {} as PermissionMatrix);
}

function fullMatrix(): PermissionMatrix {
  return ALL_MODULES.reduce((acc, m) => {
    acc[m.key] = { ...ALLOW_ALL };
    return acc;
  }, {} as PermissionMatrix);
}

export function getDefaultPermissionsForRole(
  role: 'super_admin' | OrganisationRole | UserRole | 'client' | null
): PermissionMatrix {
  if (role === 'super_admin') return fullMatrix();

  const m = emptyMatrix();
  m.notifications = { read: true, create: false, update: true, delete: true };

  switch (role) {
    case 'owner':
    case 'admin':
      m.overview = ALLOW_ALL;
      m.workboard = ALLOW_ALL;
      m.tracker = ALLOW_ALL;
      m.analytics = READ_ONLY;
      m.activity = READ_ONLY;
      m.meetings = ALLOW_ALL;
      m.github = CRU;
      m.client_portal = ALLOW_ALL;
      m.settings = CRU;
      m.team = ALLOW_ALL;
      m.clients = ALLOW_ALL;
      return m;

    case 'manager':
    case 'task_assigner':
      m.overview = READ_ONLY;
      m.workboard = CRU;
      m.tracker = CRU;
      m.analytics = READ_ONLY;
      m.activity = READ_ONLY;
      m.meetings = ALLOW_ALL;
      m.github = READ_ONLY;
      m.client_portal = READ_ONLY;
      return m;

    case 'member':
      m.overview = READ_ONLY;
      m.workboard = { read: true, create: true, update: true, delete: false };
      m.tracker = { read: true, create: false, update: true, delete: false };
      m.activity = READ_ONLY;
      m.meetings = { read: true, create: false, update: false, delete: false };
      m.github = READ_ONLY;
      return m;

    case 'viewer':
      m.overview = READ_ONLY;
      m.tracker = READ_ONLY;
      m.activity = READ_ONLY;
      return m;

    case 'client':
      m.client_portal = READ_ONLY;
      return m;

    default:
      m.overview = READ_ONLY;
      return m;
  }
}

export function hasModulePermission(
  matrix: PermissionMatrix,
  module: ModuleKey,
  action: PermissionAction = 'read'
): boolean {
  return Boolean(matrix?.[module]?.[action]);
}

export interface CustomRoleRecord {
  id: string;
  name: string;
  description: string;
  orgId: string | null; // null = global platform role template
  isSystem: boolean;
  permissions: PermissionMatrix;
  createdBy: string;
  createdAt: string | null;
  updatedAt: string | null;
}
