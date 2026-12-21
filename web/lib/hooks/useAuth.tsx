'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState, ReactNode } from 'react';
import { User } from 'firebase/auth';
import {
  ACTIVE_ORG_STORAGE_KEY,
  clearClientSessionArtifacts,
  onIdTokenChange,
} from '@/lib/firebase/auth';
import { getPendingInvitations, acceptInvitation } from '@/lib/firebase/firestore';
import type {
  OrganisationInvitation,
  OrganisationRegistrationRequest,
  OrganisationRole,
  OrganisationSummary,
} from '@/types';
import type { PermissionMatrix } from '@/lib/server/permissions';

export interface AccountMeta {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  displayName: string;
  photoURL: string;
  isSuperAdmin: boolean;
  isPlatformAdmin: boolean;
  accountRole: 'super_admin' | 'admin' | 'client' | 'staff';
  accountType?: 'individual' | 'organisation' | null;
  pendingOrgName?: string | null;
  accountStatus?: 'active' | 'suspended' | 'disabled' | 'deleted';
  statusChangedBy?: {
    name?: string;
    role?: string;
    reason?: string;
    organisationName?: string | null;
    at?: string | null;
  } | null;
  hasExistingProjects: boolean;
  activeOrganisationId: string | null;
  activeOrganisationRole: OrganisationRole | null;
  effectivePermissions?: PermissionMatrix;
  organisations: OrganisationSummary[];
  pendingInvitations: OrganisationInvitation[];
  pendingOrgRequest?: OrganisationRegistrationRequest | null;
}

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  accountMeta: AccountMeta | null;
  accountMetaLoading: boolean;
  activeOrganisationId: string | null;
  setActiveOrganisation: (orgId: string) => Promise<void>;
  refreshAccountMeta: () => Promise<AccountMeta | null>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  accountMeta: null,
  accountMetaLoading: false,
  activeOrganisationId: null,
  setActiveOrganisation: async () => {},
  refreshAccountMeta: async () => null,
});

function writeSessionCookies(token: string) {
  try {
    document.cookie = `firebaseToken=${token}; path=/; max-age=3600; SameSite=Lax`;
    // UX-only session restoration marker so browser restarts after >1h let Firebase
    // restore local persistence instead of flashing /login prematurely.
    // All API routes and Firestore rules strictly verify the real Firebase ID token.
    document.cookie = `msdev_auth=1; path=/; max-age=2592000; SameSite=Lax`;
  } catch {
    // Cookies unavailable
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [accountMeta, setAccountMeta] = useState<AccountMeta | null>(null);
  const [accountMetaLoading, setAccountMetaLoading] = useState(false);
  const [activeOrganisationId, setActiveOrganisationId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      return localStorage.getItem(ACTIVE_ORG_STORAGE_KEY);
    } catch {
      return null;
    }
  });

  const lastLoadedUidRef = useRef<string | null>(null);

  const fetchAccountMeta = useCallback(async (firebaseUser: User | null): Promise<AccountMeta | null> => {
    if (!firebaseUser) {
      setAccountMeta(null);
      setAccountMetaLoading(false);
      lastLoadedUidRef.current = null;
      return null;
    }
    setAccountMetaLoading(true);
    try {
      const token = await firebaseUser.getIdToken();
      const res = await fetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        if (res.status === 401) {
          clearClientSessionArtifacts();
        }
        setAccountMeta(null);
        return null;
      }
      const data = (await res.json()) as AccountMeta;
      setAccountMeta(data);
      lastLoadedUidRef.current = firebaseUser.uid;

      // Retain previously selected organisation across refreshes if user is still a valid member
      const validIds = new Set(data.organisations.map((o) => o.id));
      let stored: string | null = null;
      try {
        stored = localStorage.getItem(ACTIVE_ORG_STORAGE_KEY);
      } catch {
        stored = null;
      }
      const resolvedOrg =
        stored && validIds.has(stored)
          ? stored
          : data.activeOrganisationId && validIds.has(data.activeOrganisationId)
            ? data.activeOrganisationId
            : data.organisations[0]?.id || null;

      setActiveOrganisationId(resolvedOrg);
      try {
        if (resolvedOrg) localStorage.setItem(ACTIVE_ORG_STORAGE_KEY, resolvedOrg);
        else localStorage.removeItem(ACTIVE_ORG_STORAGE_KEY);
      } catch {
        // Ignore storage error
      }

      return data;
    } catch {
      setAccountMeta(null);
      return null;
    } finally {
      setAccountMetaLoading(false);
    }
  }, []);

  const refreshAccountMeta = useCallback(async () => {
    return fetchAccountMeta(user);
  }, [fetchAccountMeta, user]);

  const setActiveOrganisation = useCallback(
    async (orgId: string) => {
      setActiveOrganisationId(orgId);
      try {
        localStorage.setItem(ACTIVE_ORG_STORAGE_KEY, orgId);
      } catch {
        // Ignore storage error
      }
      if (!user) return;
      try {
        const token = await user.getIdToken();
        await fetch('/api/auth/active-org', {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ orgId }),
        });
      } catch {
        // Non-blocking — localStorage still preserves choice for this browser
      }
    },
    [user]
  );

  // Listen to ID token changes (fires on initial restore, sign-in, sign-out, and automatic refreshes)
  useEffect(() => {
    const unsub = onIdTokenChange(async (firebaseUser) => {
      if (firebaseUser) {
        try {
          const token = await firebaseUser.getIdToken();
          writeSessionCookies(token);
        } catch (e) {
          console.error('Failed to refresh Firebase ID token', e);
        }
      } else {
        clearClientSessionArtifacts();
        setActiveOrganisationId(null);
      }

      setUser(firebaseUser);
      setLoading(false);

      if (firebaseUser) {
        // Only refetch /api/auth/me when the authenticated user actually changes
        // (avoids redundant network requests on routine hourly token refreshes).
        if (lastLoadedUidRef.current !== firebaseUser.uid) {
          fetchAccountMeta(firebaseUser);
          if (firebaseUser.email) {
            try {
              const invites = await getPendingInvitations(firebaseUser.email);
              for (const inv of invites as Array<{ id: string }>) {
                await acceptInvitation(
                  inv.id,
                  firebaseUser.uid,
                  firebaseUser.displayName || '',
                  firebaseUser.photoURL || '',
                  firebaseUser.email || ''
                );
              }
            } catch (e) {
              console.warn('Could not auto-accept project invitations:', e);
            }
          }
        }
      } else {
        setAccountMeta(null);
        setAccountMetaLoading(false);
        lastLoadedUidRef.current = null;
      }
    });
    return unsub;
  }, [fetchAccountMeta]);

  // Proactively refresh Firebase ID token cookie every 50 minutes & when tab becomes visible
  useEffect(() => {
    if (!user) return;
    const refreshCookie = async () => {
      try {
        const token = await user.getIdToken(false);
        writeSessionCookies(token);
      } catch {
        // Ignore transient refresh error; onIdTokenChange handles sign-out if revoked
      }
    };
    const interval = window.setInterval(refreshCookie, 50 * 60 * 1000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void refreshCookie();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [user]);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        accountMeta,
        accountMetaLoading,
        activeOrganisationId,
        setActiveOrganisation,
        refreshAccountMeta,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
