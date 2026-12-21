'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Building2,
  Users,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  Plus,
  Trash2,
  Mail,
  ShieldCheck,
  AlertTriangle,
  Globe,
  FolderKanban,
  SlidersHorizontal,
  Briefcase,
  Check,
  Clock,
  RefreshCw,
  LogOut,
  User as UserIcon,
  XCircle,
  Sparkles,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '@/lib/hooks/useAuth';
import {
  reloadAndRefreshUser,
  sendVerificationFallback,
  setUserAccountType,
  signOutUser,
} from '@/lib/firebase/auth';
import { AuraOrb } from '@/components/ui/AuraOrb';
import type { Organisation, OrganisationInvitation, OrganisationRole, OrganisationType, TeamSizeOption } from '@/types';

type ViewMode = 'verify' | 'choose' | 'select' | 'request' | 'pending' | 'welcome' | 'create' | 'join' | 'wizard';

const ORG_TYPES: OrganisationType[] = [
  'Software Company',
  'Digital Agency',
  'Freelancer',
  'College / Student Team',
  'Other',
];

const TEAM_SIZES: TeamSizeOption[] = ['1-5', '6-20', '21-50', '50+'];

const WIZARD_STEPS = [
  { step: 1, title: 'Organisation Profile', Icon: Building2 },
  { step: 2, title: 'Workspace Config', Icon: Globe },
  { step: 3, title: 'Invite Team', Icon: Users },
  { step: 4, title: 'Client Setup', Icon: Briefcase },
  { step: 5, title: 'Client Portal', Icon: SlidersHorizontal },
  { step: 6, title: 'First Project', Icon: FolderKanban },
];

const TIMEZONES = [
  'Asia/Kolkata',
  'UTC',
  'America/New_York',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
];

const COUNTRIES = [
  'India',
  'United States',
  'United Kingdom',
  'Canada',
  'Germany',
  'Singapore',
  'Australia',
  'Other',
];

interface InviteDraft {
  email: string;
  role: Exclude<OrganisationRole, 'owner'>;
}

interface MilestoneDraft {
  title: string;
  weight: number;
}

function OnboardingContent() {
  const { user, loading, accountMeta, refreshAccountMeta, setActiveOrganisation } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const inviteParam = searchParams.get('invite') || '';
  const modeParam = searchParams.get('mode');
  const orgIdParam = searchParams.get('orgId') || '';
  const verifyParam = searchParams.get('verify') === '1';
  const verifiedParam = searchParams.get('verified') === '1';
  const welcomeParam = searchParams.get('welcome') === '1';
  const intentParam = searchParams.get('intent') || '';
  const orgNameParam = searchParams.get('orgName') || '';

  const [mode, setMode] = useState<ViewMode>(() => {
    if (verifyParam) return 'verify';
    if (orgIdParam && welcomeParam) return 'welcome';
    if (orgIdParam) return 'wizard';
    if (inviteParam) return 'join';
    if (modeParam === 'pending') return 'pending';
    if (modeParam === 'request') return 'request';
    if (modeParam === 'select') return 'select';
    if (modeParam === 'create') return 'create';
    if (modeParam === 'join') return 'join';
    return 'choose';
  });

  const [resendCooldown, setResendCooldown] = useState(0);
  const [reqDescription, setReqDescription] = useState('');
  const [checkingVerify, setCheckingVerify] = useState(false);

  const [activeOrgId, setActiveOrgId] = useState<string>(orgIdParam);
  const [wizardStep, setWizardStep] = useState<number>(1);
  const [saving, setSaving] = useState(false);

  // Initial Create Organisation form
  const [orgName, setOrgName] = useState(orgNameParam);
  const [phone, setPhone] = useState('');
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [acceptPrivacy, setAcceptPrivacy] = useState(false);

  // Join form
  const [inviteToken, setInviteToken] = useState(inviteParam);

  // Step 1 — Profile
  const [logoUrl, setLogoUrl] = useState('');
  const [orgType, setOrgType] = useState<OrganisationType>('Software Company');
  const [teamSize, setTeamSize] = useState<TeamSizeOption>('1-5');
  const [website, setWebsite] = useState('');

  // Step 2 — Workspace Config
  const [slug, setSlug] = useState('');
  const [slugStatus, setSlugStatus] = useState<{ checking: boolean; available: boolean | null; reason?: string }>({
    checking: false,
    available: null,
  });
  const [country, setCountry] = useState('India');
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [githubOrgName, setGithubOrgName] = useState('');

  // Step 3 — Invites
  const [inviteDrafts, setInviteDrafts] = useState<InviteDraft[]>([{ email: '', role: 'member' }]);

  // Step 4 — Client Setup
  const [createdClients, setCreatedClients] = useState<Array<{ id: string; company: string; name: string }>>([]);
  const [clientCompany, setClientCompany] = useState('');
  const [clientContact, setClientContact] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [clientNotes, setClientNotes] = useState('');

  // Step 5 — Client Portal Defaults
  const [accessMode, setAccessMode] = useState<'link' | 'account' | 'both'>('link');
  const [defaultExpiryDays, setDefaultExpiryDays] = useState(30);
  const [showDeliveryDate, setShowDeliveryDate] = useState(true);
  const [showDeliverables, setShowDeliverables] = useState(true);
  const [milestones, setMilestones] = useState<MilestoneDraft[]>([
    { title: 'Discovery & Planning', weight: 20 },
    { title: 'Core Development', weight: 50 },
    { title: 'QA & Delivery', weight: 30 },
  ]);

  // Step 6 — First Project
  const [projectName, setProjectName] = useState('');
  const [ticketPrefix, setTicketPrefix] = useState('MSD');
  const [projectDesc, setProjectDesc] = useState('');
  const [modulesInput, setModulesInput] = useState('Auth, Dashboard, API');
  const [linkedClientId, setLinkedClientId] = useState('');
  const [githubRepoUrl, setGithubRepoUrl] = useState('');
  const [liveUrl, setLiveUrl] = useState('');
  const [startDate, setStartDate] = useState('');
  const [targetDate, setTargetDate] = useState('');

  const pendingInvitations: OrganisationInvitation[] = accountMeta?.pendingInvitations || [];
  const existingOrgs = accountMeta?.organisations || [];
  const pendingOrgRequest = accountMeta?.pendingOrgRequest || null;
  const isSuperAdmin = Boolean(accountMeta?.isSuperAdmin);
  const savedOrgName = (orgNameParam || accountMeta?.pendingOrgName || '').trim();
  const isOrgNameLocked = Boolean(savedOrgName) && pendingOrgRequest?.status !== 'rejected';
  const isEmailVerified = Boolean(accountMeta?.emailVerified || user?.emailVerified);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const id = window.setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => window.clearTimeout(id);
  }, [resendCooldown]);

  // Enforce email verification & pending approval routing cleanly after auth loads
  useEffect(() => {
    if (loading || !user || !accountMeta) return;
    let active = true;
    const sync = async () => {
      if (verifiedParam && !user.emailVerified) {
        await reloadAndRefreshUser(user).catch(() => false);
        const refreshed = await refreshAccountMeta();
        if (!active) return;
        if (refreshed?.emailVerified) {
          toast.success('Email verified successfully!');
          if (intentParam === 'organisation') {
            setMode('request');
            return;
          }
        }
      }
      if (!active) return;
      if (!accountMeta.isSuperAdmin && !accountMeta.emailVerified && !user.emailVerified) {
        setMode('verify');
        return;
      }
      if (
        !orgIdParam &&
        !inviteParam &&
        accountMeta.pendingOrgRequest &&
        (accountMeta.pendingOrgRequest.status === 'pending_approval' ||
          (accountMeta.pendingOrgRequest.status === 'rejected' && modeParam === 'pending'))
      ) {
        setMode('pending');
        return;
      }
      if (
        intentParam === 'organisation' &&
        (accountMeta.emailVerified || user.emailVerified) &&
        !accountMeta.pendingOrgRequest &&
        existingOrgs.length === 0 &&
        mode === 'verify'
      ) {
        setMode('request');
      }
    };
    void sync();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, user, accountMeta?.emailVerified, accountMeta?.pendingOrgRequest?.status, verifiedParam, orgIdParam, inviteParam, modeParam, intentParam]);

  useEffect(() => {
    if (!loading && !user) {
      const next = inviteParam
        ? `/onboarding?invite=${encodeURIComponent(inviteParam)}`
        : orgIdParam
          ? `/onboarding?orgId=${encodeURIComponent(orgIdParam)}`
          : '/onboarding';
      router.replace(`/login?next=${encodeURIComponent(next)}`);
    }
  }, [loading, user, router, inviteParam, orgIdParam]);

  // Load existing org state when resuming wizard via ?orgId=
  useEffect(() => {
    if (!user || !orgIdParam) return;
    let active = true;
    (async () => {
      try {
        const token = await user.getIdToken();
        const res = await fetch(`/api/organisations/${orgIdParam}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok || !active) return;
        const data = await res.json();
        const o = data.organisation as Organisation;
        setActiveOrgId(o.id);
        setOrgName(o.name);
        setSlug(o.slug || '');
        setLogoUrl(o.logoUrl || '');
        if (o.organisationType && ORG_TYPES.includes(o.organisationType as OrganisationType)) {
          setOrgType(o.organisationType as OrganisationType);
        }
        if (o.teamSize && TEAM_SIZES.includes(o.teamSize as TeamSizeOption)) {
          setTeamSize(o.teamSize as TeamSizeOption);
        }
        setWebsite(o.website || '');
        setCountry(o.country || 'India');
        setTimezone(o.timezone || 'Asia/Kolkata');
        setGithubOrgName(o.githubOrgName || '');
        if (o.onboardingStep && o.onboardingStep >= 1 && o.onboardingStep <= 6) {
          setWizardStep(o.onboardingStep);
        }
        if (o.portalDefaults) {
          setAccessMode(o.portalDefaults.accessMode);
          setDefaultExpiryDays(o.portalDefaults.defaultExpiryDays);
          setShowDeliveryDate(o.portalDefaults.showDeliveryDate);
          setShowDeliverables(o.portalDefaults.showDeliverables);
          if (o.portalDefaults.milestones?.length) {
            setMilestones(o.portalDefaults.milestones);
          }
        }
        const isWelcomeUrl =
          typeof window !== 'undefined' &&
          new URLSearchParams(window.location.search).get('welcome') === '1';
        setMode(isWelcomeUrl || o.onboardingCompleted === false ? 'welcome' : 'wizard');

        // Load any clients already added to this org
        const cRes = await fetch(`/api/organisations/${orgIdParam}/clients`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (cRes.ok && active) {
          const cd = await cRes.json();
          setCreatedClients(
            (cd.clients || []).map((c: { id: string; company: string; name: string }) => ({
              id: c.id,
              company: c.company,
              name: c.name,
            }))
          );
        }
      } catch {
        // Non-blocking
      }
    })();
    return () => {
      active = false;
    };
  }, [user, orgIdParam]);

  if (loading || !user) {
    return (
      <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)' }}>
        <AuraOrb subtitle="Workspace Setup" />
      </div>
    );
  }

  const getToken = async () => user.getIdToken();

  const patchOrg = async (payload: Record<string, unknown>) => {
    const token = await getToken();
    const res = await fetch(`/api/organisations/${activeOrgId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Could not save settings');
    return data.organisation as Organisation;
  };

  const checkSlug = async (value: string) => {
    const clean = value.trim().toLowerCase();
    setSlug(clean);
    if (clean.length < 3) {
      setSlugStatus({ checking: false, available: false, reason: 'Use at least 3 characters.' });
      return;
    }
    setSlugStatus({ checking: true, available: null });
    try {
      const token = await getToken();
      const res = await fetch(
        `/api/organisations/slug-check?slug=${encodeURIComponent(clean)}&orgId=${encodeURIComponent(activeOrgId)}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const data = await res.json();
      setSlugStatus({ checking: false, available: Boolean(data.available), reason: data.reason });
    } catch {
      setSlugStatus({ checking: false, available: null });
    }
  };

  const handleResendVerification = async () => {
    if (resendCooldown > 0) return;
    setSaving(true);
    try {
      const token = await getToken();
      let sentViaServer = false;
      try {
        const res = await fetch('/api/auth/send-verification', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ intent: intentParam || 'organisation', orgName: orgName.trim() }),
        });
        const data = await res.json();
        sentViaServer = Boolean(res.ok && data.sent);
      } catch {
        sentViaServer = false;
      }
      if (!sentViaServer) {
        const orgQuery = orgName.trim() ? `&orgName=${encodeURIComponent(orgName.trim())}` : '';
        const continueUrl =
          typeof window !== 'undefined'
            ? `${window.location.origin}/onboarding?verified=1&intent=${encodeURIComponent(intentParam || 'organisation')}${orgQuery}`
            : undefined;
        await sendVerificationFallback(user, continueUrl);
      }
      setResendCooldown(60);
      toast.success(`Verification email sent to ${user.email}`);
    } catch {
      toast.error('Could not resend verification email. Please wait a minute and try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleCheckVerified = async () => {
    setCheckingVerify(true);
    try {
      const verified = await reloadAndRefreshUser(user);
      if (!verified) {
        toast.error('Your email is not verified yet. Open the link we sent to your inbox first.');
        return;
      }
      const meta = await refreshAccountMeta();
      toast.success('Email verified!');
      if (meta?.pendingOrgRequest?.status === 'pending_approval') {
        setMode('pending');
      } else if (intentParam === 'organisation') {
        setMode('request');
      } else if (meta?.accountType === 'individual') {
        router.replace('/dashboard');
      } else {
        setMode('choose');
      }
    } catch {
      toast.error('Could not refresh verification status.');
    } finally {
      setCheckingVerify(false);
    }
  };

  const handleContinueIndividual = async () => {
    setSaving(true);
    try {
      await setUserAccountType(user.uid, 'individual');
      await refreshAccountMeta();
      toast.success('Continuing with your individual account.');
      router.replace('/dashboard');
    } catch {
      toast.error('Could not update account mode.');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitOrgRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalOrgName = (isOrgNameLocked ? savedOrgName : orgName).trim();
    if (!finalOrgName) return toast.error('Organisation name is required');
    if (!acceptTerms || !acceptPrivacy) {
      return toast.error('Please accept the Terms of Service and Privacy Policy');
    }
    setSaving(true);
    try {
      const token = await getToken();
      const res = await fetch('/api/organisations/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          name: finalOrgName,
          organisationType: orgType,
          teamSize,
          phone: phone.trim(),
          website: website.trim(),
          description: reqDescription.trim(),
          acceptTerms: true,
          acceptPrivacy: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) return toast.error(data.error || 'Could not submit request');
      await setUserAccountType(user.uid, 'organisation').catch(() => {});
      await refreshAccountMeta();
      setMode('pending');
      toast.success('Organisation request submitted for Super Admin approval!');
    } catch {
      toast.error('Network error while submitting request');
    } finally {
      setSaving(false);
    }
  };

  const handleCheckApprovalStatus = async () => {
    setSaving(true);
    try {
      const meta = await refreshAccountMeta();
      if (meta?.organisations?.length) {
        const first = meta.organisations[0];
        setActiveOrgId(first.id);
        setOrgName(first.name);
        setSlug(first.slug || '');
        if (first.organisationType && ORG_TYPES.includes(first.organisationType as OrganisationType)) {
          setOrgType(first.organisationType as OrganisationType);
        }
        toast.success(`"${first.name}" has been approved!`);
        setMode('welcome');
        return;
      }
      if (meta?.pendingOrgRequest?.status === 'rejected') {
        toast.error('Your request was not approved.');
        return;
      }
      toast('Still waiting for Super Admin approval.');
    } finally {
      setSaving(false);
    }
  };

  const handleInitialCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgName.trim()) return toast.error('Organisation name is required');
    if (!acceptTerms || !acceptPrivacy) {
      return toast.error('Please accept the Terms of Service and Privacy Policy');
    }
    setSaving(true);
    try {
      const token = await getToken();
      const res = await fetch('/api/organisations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          name: orgName.trim(),
          phone: phone.trim(),
          acceptTerms,
          acceptPrivacy,
          organisationType: orgType,
        }),
      });
      const data = await res.json();
      if (!res.ok) return toast.error(data.error || 'Could not create organisation');
      const created = data.organisation as Organisation;
      setActiveOrgId(created.id);
      setSlug(created.slug);
      setWizardStep(1);
      setMode('wizard');
      await refreshAccountMeta();
      toast.success('Organisation created. Complete setup or skip optional steps anytime.');
    } catch {
      toast.error('Network error while creating organisation');
    } finally {
      setSaving(false);
    }
  };

  const handleAcceptInvite = async (payload: { token?: string; orgId?: string; inviteId?: string }) => {
    setSaving(true);
    try {
      const idToken = await getToken();
      const res = await fetch('/api/organisations/invitations/accept', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) return toast.error(data.error || 'Could not accept invitation');
      await refreshAccountMeta();
      toast.success(`Joined ${data.organisation.name}`);
      router.replace('/dashboard');
    } catch {
      toast.error('Failed to accept invitation');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveStep1 = async () => {
    setSaving(true);
    try {
      await patchOrg({
        logoUrl: logoUrl.trim(),
        organisationType: orgType,
        teamSize,
        website: website.trim(),
        onboardingStep: 2,
      });
      setWizardStep(2);
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveStep2 = async () => {
    if (slugStatus.available === false) {
      return toast.error(slugStatus.reason || 'Choose an available workspace URL slug');
    }
    setSaving(true);
    try {
      await patchOrg({
        slug: slug.trim().toLowerCase(),
        country,
        timezone,
        githubOrgName: githubOrgName.trim(),
        onboardingStep: 3,
      });
      setWizardStep(3);
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveStep3 = async () => {
    const validInvites = inviteDrafts.filter((d) => d.email.trim().includes('@'));
    setSaving(true);
    try {
      if (validInvites.length > 0) {
        const token = await getToken();
        let sentCount = 0;
        for (const inv of validInvites) {
          const res = await fetch(`/api/organisations/${activeOrgId}/invitations`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({ email: inv.email.trim(), role: inv.role }),
          });
          if (res.ok) sentCount += 1;
        }
        if (sentCount > 0) {
          toast.success(`Created ${sentCount} invitation${sentCount === 1 ? '' : 's'}`);
        }
      }
      await patchOrg({ onboardingStep: 4 });
      setWizardStep(4);
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : 'Could not send invitations');
    } finally {
      setSaving(false);
    }
  };

  const handleAddClientStep4 = async () => {
    if (!clientCompany.trim() || !clientContact.trim() || !clientEmail.trim()) {
      return toast.error('Company name, contact name, and email are required');
    }
    setSaving(true);
    try {
      const token = await getToken();
      const res = await fetch(`/api/organisations/${activeOrgId}/clients`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          company: clientCompany.trim(),
          name: clientContact.trim(),
          email: clientEmail.trim(),
          phone: clientPhone.trim(),
          notes: clientNotes.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) return toast.error(data.error || 'Could not add client');
      setCreatedClients((prev) => [
        ...prev,
        { id: data.client.id, company: data.client.company, name: data.client.name },
      ]);
      setLinkedClientId(data.client.id);
      setClientCompany('');
      setClientContact('');
      setClientEmail('');
      setClientPhone('');
      setClientNotes('');
      toast.success('Client saved privately in your organisation');
    } catch {
      toast.error('Failed to add client');
    } finally {
      setSaving(false);
    }
  };

  const totalMilestoneWeight = Math.round(
    milestones.reduce((sum, m) => sum + (Number(m.weight) || 0), 0)
  );

  const handleSaveStep5 = async () => {
    if (milestones.length > 0 && totalMilestoneWeight !== 100) {
      return toast.error(`Milestone weights must total 100% (currently ${totalMilestoneWeight}%)`);
    }
    setSaving(true);
    try {
      await patchOrg({
        portalDefaults: {
          accessMode,
          defaultExpiryDays: Number(defaultExpiryDays) || 30,
          showDeliveryDate,
          showDeliverables,
          milestones: milestones.filter((m) => m.title.trim().length >= 2),
        },
        onboardingStep: 6,
      });
      setWizardStep(6);
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const finishOnboarding = async () => {
    try {
      if (activeOrgId) {
        await patchOrg({ onboardingCompleted: true, onboardingStep: 6 });
        await refreshAccountMeta();
      }
    } catch {
      // Proceed even if mark fails
    }
    router.replace('/dashboard');
  };

  const handleCreateFirstProject = async () => {
    if (!projectName.trim()) return toast.error('Project name is required');
    if (!ticketPrefix.trim()) return toast.error('Ticket prefix is required');
    setSaving(true);
    try {
      const token = await getToken();
      const modules = modulesInput
        .split(',')
        .map((m) => m.trim())
        .filter(Boolean);
      const res = await fetch(`/api/organisations/${activeOrgId}/projects`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          name: projectName.trim(),
          taskPrefix: ticketPrefix.trim().toUpperCase(),
          description: projectDesc.trim(),
          modules,
          clientId: linkedClientId || null,
          githubRepoUrl: githubRepoUrl.trim(),
          liveUrl: liveUrl.trim(),
          startDate,
          targetDate,
        }),
      });
      const data = await res.json();
      if (!res.ok) return toast.error(data.error || 'Could not create project');
      await patchOrg({ onboardingCompleted: true, onboardingStep: 6 });
      await refreshAccountMeta();
      toast.success('Workspace and first project are ready!');
      router.replace(`/projects/${data.projectId}`);
    } catch {
      toast.error('Network error while creating project');
    } finally {
      setSaving(false);
    }
  };

  const advanceStep = async (next: number) => {
    if (activeOrgId) {
      await patchOrg({ onboardingStep: Math.min(6, next) }).catch(() => {});
    }
    setWizardStep(next);
  };

  return (
    <div style={{ minHeight: '100dvh', background: 'var(--bg-primary)', color: 'var(--text-1)', display: 'flex', flexDirection: 'column' }}>
      <header style={{ height: 64, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 24px', borderBottom: '1px solid var(--border-subtle)', background: 'var(--bg-card)' }}>
        <Link href="/" style={{ display: 'inline-flex', alignItems: 'center', gap: 10, textDecoration: 'none', color: 'var(--text-1)' }}>
          <img src="/logo.png" alt="MSDev" width={30} height={30} style={{ borderRadius: 8, objectFit: 'cover' }} />
          <span style={{ fontWeight: 800, fontSize: 16, letterSpacing: '-0.02em' }}>MSDev</span>
        </Link>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {user.photoURL && (
            <img src={user.photoURL} alt="" width={26} height={26} style={{ borderRadius: '50%', objectFit: 'cover' }} />
          )}
          <span style={{ fontSize: 12.5, color: 'var(--text-2)' }}>{user.email}</span>
          {(existingOrgs.length > 0 || accountMeta?.hasExistingProjects || accountMeta?.isPlatformAdmin) && (
            <Link href="/dashboard" className="btn btn-secondary btn-sm">
              Dashboard
            </Link>
          )}
        </div>
      </header>

      {accountMeta && !accountMeta.emailVerified && (
        <div style={{ background: 'rgba(245,158,11,0.12)', borderBottom: '1px solid rgba(245,158,11,0.3)', padding: '10px 24px', fontSize: 13, color: 'var(--text-1)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <AlertTriangle size={15} style={{ color: '#f59e0b' }} />
          <span>Your Google email is not marked verified. Pending invitations require a verified email address.</span>
        </div>
      )}

      <main style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '36px 20px' }}>
        <div style={{ width: '100%', maxWidth: mode === 'wizard' ? 780 : 720 }}>
          <AnimatePresence mode="wait">
            {/* ── EMAIL VERIFICATION GATE ── */}
            {mode === 'verify' && (
              <motion.div
                key="verify"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="card"
                style={{ maxWidth: 520, margin: '0 auto', padding: 34, textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}
              >
                <span className="lp-icon-box" style={{ width: 52, height: 52 }}>
                  <Mail size={24} style={{ color: 'var(--accent)' }} />
                </span>
                <div>
                  <h1 style={{ fontSize: 24, fontWeight: 800, letterSpacing: '-0.02em', marginBottom: 8 }}>
                    Verify Your Email Address
                  </h1>
                  <p style={{ fontSize: 14, color: 'var(--text-2)', lineHeight: 1.6 }}>
                    We sent a verification link to <strong>{user.email}</strong>. Click the link in your email to confirm your account, then press the button below to continue.
                  </p>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%', maxWidth: 320, marginTop: 4 }}>
                  <button
                    type="button"
                    disabled={checkingVerify}
                    onClick={handleCheckVerified}
                    className="btn btn-primary"
                    style={{ justifyContent: 'center' }}
                  >
                    <CheckCircle2 size={16} />
                    {checkingVerify ? 'Checking...' : "I've Verified — Continue"}
                  </button>
                  <button
                    type="button"
                    disabled={saving || resendCooldown > 0}
                    onClick={handleResendVerification}
                    className="btn btn-secondary"
                    style={{ justifyContent: 'center' }}
                  >
                    <RefreshCw size={15} />
                    {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend Verification Email'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await signOutUser();
                      router.replace('/login');
                    }}
                    className="btn btn-ghost btn-sm"
                    style={{ justifyContent: 'center', marginTop: 4 }}
                  >
                    <LogOut size={14} /> Use a different account
                  </button>
                </div>
              </motion.div>
            )}

            {/* ── ORGANISATION APPROVAL REQUEST FORM ── */}
            {mode === 'request' && (
              <motion.form
                key="request"
                onSubmit={handleSubmitOrgRequest}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="card"
                style={{ maxWidth: 580, margin: '0 auto', padding: 32, display: 'flex', flexDirection: 'column', gap: 16 }}
              >
                <button type="button" onClick={() => setMode('choose')} className="btn btn-ghost btn-sm" style={{ width: 'fit-content', paddingLeft: 4 }}>
                  <ArrowLeft size={14} /> Back
                </button>
                <div>
                  <h1 style={{ fontSize: 24, fontWeight: 800, letterSpacing: '-0.02em', marginBottom: 4 }}>
                    Register Your Organisation
                  </h1>
                  <p style={{ fontSize: 13.5, color: 'var(--text-2)', lineHeight: 1.55 }}>
                    Submit your organisation details for <strong>Super Admin approval</strong>. Once approved, you can add employees, clients, and projects.
                  </p>
                </div>

                <div>
                  <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12, fontWeight: 600, color: 'var(--text-2)', marginBottom: 6 }}>
                    <span>Organisation Name *</span>
                    {isOrgNameLocked && (
                      <span style={{ fontSize: 11, color: 'var(--accent)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <ShieldCheck size={12} /> Locked from signup
                      </span>
                    )}
                  </label>
                  <input
                    className="input"
                    value={isOrgNameLocked ? savedOrgName : orgName}
                    onChange={(e) => {
                      if (!isOrgNameLocked) setOrgName(e.target.value);
                    }}
                    readOnly={isOrgNameLocked}
                    style={isOrgNameLocked ? { opacity: 0.82, cursor: 'not-allowed', background: 'var(--bg-elevated)' } : undefined}
                    placeholder="e.g. Acme Software Labs"
                    required
                    minLength={2}
                  />
                </div>

                <div className="lp-grid-2">
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-2)', marginBottom: 6 }}>
                      Organisation Type *
                    </label>
                    <select className="input" value={orgType} onChange={(e) => setOrgType(e.target.value as OrganisationType)}>
                      {ORG_TYPES.map((t) => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-2)', marginBottom: 6 }}>
                      Team Size *
                    </label>
                    <select className="input" value={teamSize} onChange={(e) => setTeamSize(e.target.value as TeamSizeOption)}>
                      {TEAM_SIZES.map((s) => (
                        <option key={s} value={s}>{s} members</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="lp-grid-2">
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-2)', marginBottom: 6 }}>
                      Owner Name
                    </label>
                    <input className="input" value={user.displayName || 'Verified User'} readOnly style={{ opacity: 0.78 }} />
                  </div>
                  <div>
                    <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12, fontWeight: 600, color: 'var(--text-2)', marginBottom: 6 }}>
                      <span>Verified Email</span>
                      {isEmailVerified && (
                        <span style={{ fontSize: 11, color: '#34d399', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <CheckCircle2 size={13} /> Verified
                        </span>
                      )}
                    </label>
                    <div style={{ position: 'relative' }}>
                      <input
                        className="input"
                        value={user.email || ''}
                        readOnly
                        style={{
                          opacity: 0.88,
                          paddingRight: isEmailVerified ? 38 : undefined,
                          borderColor: isEmailVerified ? 'rgba(52,211,153,0.45)' : undefined,
                          cursor: 'not-allowed',
                        }}
                      />
                      {isEmailVerified && (
                        <CheckCircle2
                          size={16}
                          aria-label="Email verified"
                          style={{
                            position: 'absolute',
                            right: 12,
                            top: '50%',
                            transform: 'translateY(-50%)',
                            color: '#34d399',
                            pointerEvents: 'none',
                          }}
                        />
                      )}
                    </div>
                  </div>
                </div>

                <div className="lp-grid-2">
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-2)', marginBottom: 6 }}>
                      Phone Number (optional)
                    </label>
                    <input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+919876543210" />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-2)', marginBottom: 6 }}>
                      Website (optional)
                    </label>
                    <input className="input" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="https://yourcompany.com" />
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-2)', marginBottom: 6 }}>
                    About your organisation (optional)
                  </label>
                  <textarea className="input" rows={3} value={reqDescription} onChange={(e) => setReqDescription(e.target.value)} placeholder="Briefly describe your team or projects..." />
                </div>

                <label style={{ display: 'flex', alignItems: 'flex-start', gap: 9, fontSize: 13, color: 'var(--text-2)', cursor: 'pointer' }}>
                  <input type="checkbox" checked={acceptTerms} onChange={(e) => setAcceptTerms(e.target.checked)} style={{ marginTop: 3 }} required />
                  <span>
                    I accept the{' '}
                    <Link href="/terms" target="_blank" style={{ color: 'var(--accent)', textDecoration: 'underline' }}>
                      Terms of Service
                    </Link>
                  </span>
                </label>

                <label style={{ display: 'flex', alignItems: 'flex-start', gap: 9, fontSize: 13, color: 'var(--text-2)', cursor: 'pointer' }}>
                  <input type="checkbox" checked={acceptPrivacy} onChange={(e) => setAcceptPrivacy(e.target.checked)} style={{ marginTop: 3 }} required />
                  <span>
                    I accept the{' '}
                    <Link href="/privacy" target="_blank" style={{ color: 'var(--accent)', textDecoration: 'underline' }}>
                      Privacy Policy
                    </Link>
                  </span>
                </label>

                <button type="submit" disabled={saving || !acceptTerms || !acceptPrivacy} className="btn btn-primary" style={{ justifyContent: 'center', marginTop: 4 }}>
                  {saving ? 'Submitting...' : 'Submit for Super Admin Approval'}
                  <ArrowRight size={15} />
                </button>
              </motion.form>
            )}

            {/* ── WAITING FOR SUPER ADMIN APPROVAL / REJECTED ── */}
            {mode === 'pending' && (
              <motion.div
                key="pending"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="card"
                style={{ maxWidth: 540, margin: '0 auto', padding: 36, textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}
              >
                {pendingOrgRequest?.status === 'rejected' ? (
                  <>
                    <XCircle size={40} style={{ color: 'var(--danger)' }} />
                    <div>
                      <h1 style={{ fontSize: 24, fontWeight: 800, marginBottom: 6 }}>
                        Organisation Request Not Approved
                      </h1>
                      <p style={{ fontSize: 14, color: 'var(--text-2)', lineHeight: 1.6 }}>
                        Your request for <strong>{pendingOrgRequest.name}</strong> was not approved.
                      </p>
                      {pendingOrgRequest.rejectionReason && (
                        <div style={{ marginTop: 12, padding: '10px 14px', borderRadius: 10, background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.28)', color: 'var(--danger)', fontSize: 13 }}>
                          <strong>Reason:</strong> {pendingOrgRequest.rejectionReason}
                        </div>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
                      <button type="button" onClick={() => setMode('request')} className="btn btn-primary btn-sm">
                        Update &amp; Resubmit
                      </button>
                      <button type="button" onClick={() => setMode('choose')} className="btn btn-secondary btn-sm">
                        Other Options
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <Clock size={40} style={{ color: '#f59e0b' }} />
                    <div>
                      <span className="lp-status lp-status-upcoming" style={{ marginBottom: 10, display: 'inline-block' }}>
                        Pending Super Admin Approval
                      </span>
                      <h1 style={{ fontSize: 24, fontWeight: 800, marginBottom: 8 }}>
                        {pendingOrgRequest?.name || 'Your Organisation'}
                      </h1>
                      <p style={{ fontSize: 14, color: 'var(--text-2)', lineHeight: 1.6, maxWidth: 420 }}>
                        Your verified organisation request is under review by the MSDev Super Admin. You&apos;ll receive an email as soon as it is approved — after that you can add employees, clients, and projects.
                      </p>
                    </div>
                    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center', marginTop: 4 }}>
                      <button type="button" disabled={saving} onClick={handleCheckApprovalStatus} className="btn btn-primary btn-sm">
                        <RefreshCw size={14} /> {saving ? 'Checking...' : 'Check Status'}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await signOutUser();
                          router.replace('/login');
                        }}
                        className="btn btn-secondary btn-sm"
                      >
                        <LogOut size={14} /> Sign Out
                      </button>
                    </div>
                  </>
                )}
              </motion.div>
            )}

            {/* ── GRAND WELCOME INVITATION AFTER SUPER ADMIN APPROVAL ── */}
            {mode === 'welcome' && (
              <motion.div
                key="welcome"
                initial={{ opacity: 0, scale: 0.96, y: 18 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                className="card"
                style={{
                  position: 'relative',
                  overflow: 'hidden',
                  maxWidth: 700,
                  margin: '0 auto',
                  padding: '44px 36px',
                  textAlign: 'center',
                  border: '1px solid rgba(52,211,153,0.4)',
                  background: 'linear-gradient(160deg, rgba(6,78,59,0.28) 0%, var(--bg-card) 48%, rgba(15,23,42,0.92) 100%)',
                  boxShadow: '0 24px 60px rgba(0,0,0,0.45), 0 0 80px rgba(52,211,153,0.1)',
                }}
              >
                {/* Decorative soft glow orbs */}
                <div aria-hidden="true" style={{ position: 'absolute', top: -70, left: '50%', transform: 'translateX(-50%)', width: 320, height: 180, borderRadius: '50%', background: 'radial-gradient(circle, rgba(52,211,153,0.28) 0%, transparent 70%)', pointerEvents: 'none' }} />

                <motion.div
                  initial={{ scale: 0.6, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: 0.12, type: 'spring', stiffness: 220, damping: 18 }}
                  style={{
                    position: 'relative',
                    width: 68,
                    height: 68,
                    borderRadius: 20,
                    margin: '0 auto 20px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: 'linear-gradient(135deg, #34d399 0%, #10b981 100%)',
                    color: '#04120c',
                    boxShadow: '0 0 40px rgba(52,211,153,0.45)',
                  }}
                >
                  <Sparkles size={32} strokeWidth={2.2} />
                </motion.div>

                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '5px 14px',
                    borderRadius: 99,
                    background: 'rgba(52,211,153,0.14)',
                    border: '1px solid rgba(52,211,153,0.4)',
                    color: '#34d399',
                    fontSize: 11.5,
                    fontWeight: 800,
                    letterSpacing: '0.1em',
                    textTransform: 'uppercase',
                    marginBottom: 14,
                  }}
                >
                  <CheckCircle2 size={13} /> Officially Approved &amp; Live
                </div>

                <h1 style={{ fontSize: 'clamp(28px, 4.5vw, 38px)', fontWeight: 800, letterSpacing: '-0.03em', color: 'var(--text-1)', lineHeight: 1.15, marginBottom: 10 }}>
                  Welcome to MSDev, {user.displayName?.split(' ')[0] || 'Leader'}!
                </h1>
                <p style={{ fontSize: 15.5, color: 'var(--text-2)', lineHeight: 1.65, maxWidth: 500, margin: '0 auto 26px' }}>
                  Congratulations — your organisation has been approved by the Super Admin. We&apos;re honored to welcome your team aboard!
                </p>

                {/* Highlighted Organisation Card */}
                <div
                  style={{
                    padding: '20px 24px',
                    borderRadius: 14,
                    background: 'rgba(14,25,45,0.85)',
                    border: '1px solid rgba(52,211,153,0.3)',
                    marginBottom: 26,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.09em' }}>
                    Your Dedicated Workspace
                  </div>
                  <div style={{ fontSize: 24, fontWeight: 800, color: '#34d399', letterSpacing: '-0.02em' }}>
                    {orgName || existingOrgs[0]?.name || 'Your Organisation'}
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center', marginTop: 2 }}>
                    <span className="lp-role-badge" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <ShieldCheck size={12} /> Organisation Owner
                    </span>
                    <span style={{ fontSize: 12, color: 'var(--text-3)', padding: '3px 10px', borderRadius: 99, background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}>
                      {orgType} · Team {teamSize}
                    </span>
                    {slug && (
                      <span className="mono" style={{ fontSize: 11.5, color: 'var(--text-3)', padding: '3px 10px', borderRadius: 99, background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}>
                        /{slug}
                      </span>
                    )}
                  </div>
                </div>

                {/* 3 Quickstart Pillars */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12, marginBottom: 30, textAlign: 'left' }}>
                  {[
                    { Icon: Users, title: 'Invite Employees', desc: 'Add admins, PMs, and developers with role-based access.' },
                    { Icon: Briefcase, title: 'Add Clients', desc: 'Manage client profiles and share private Client Portals.' },
                    { Icon: FolderKanban, title: 'Launch Projects', desc: 'Run Workboards, milestones, GitHub sync, and AI tasks.' },
                  ].map(({ Icon, title, desc }) => (
                    <div key={title} style={{ padding: 16, borderRadius: 12, background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <span className="lp-icon-box" style={{ width: 34, height: 34 }}>
                        <Icon size={16} />
                      </span>
                      <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text-1)' }}>{title}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-3)', lineHeight: 1.45 }}>{desc}</div>
                    </div>
                  ))}
                </div>

                <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => setMode('wizard')}
                    className="btn btn-primary"
                    style={{ padding: '12px 26px', fontSize: 14.5, fontWeight: 700 }}
                  >
                    Start Workspace Setup <ArrowRight size={16} />
                  </button>
                  {activeOrgId && (
                    <Link
                      href={`/organisations/${encodeURIComponent(activeOrgId)}`}
                      className="btn btn-secondary"
                      style={{ padding: '12px 22px', fontSize: 14 }}
                    >
                      Open Organisation Hub
                    </Link>
                  )}
                </div>
              </motion.div>
            )}

            {/* ── NEW USER: WELCOME & CHOICE ── */}
            {mode === 'choose' && (
              <motion.div key="choose" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
                <div style={{ textAlign: 'center', marginBottom: 32 }}>
                  <div className="lp-eyebrow" style={{ marginBottom: 12 }}>Organisation Onboarding</div>
                  <h1 style={{ fontSize: 'clamp(28px, 4vw, 38px)', fontWeight: 800, letterSpacing: '-0.03em', marginBottom: 10 }}>
                    Welcome to MSDev!
                  </h1>
                  <p style={{ fontSize: 15, color: 'var(--text-2)', maxWidth: 500, margin: '0 auto' }}>
                    How would you like to get started?
                  </p>
                </div>

                {pendingInvitations.length > 0 && (
                  <div className="card" style={{ padding: 20, marginBottom: 20, border: '1px solid rgba(52,211,153,0.35)' }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent)', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 7 }}>
                      <Mail size={15} /> You have {pendingInvitations.length} pending invitation{pendingInvitations.length === 1 ? '' : 's'}
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {pendingInvitations.map((inv) => (
                        <div key={inv.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '10px 12px', borderRadius: 10, background: 'var(--bg-elevated)' }}>
                          <div>
                            <div style={{ fontWeight: 700, fontSize: 14 }}>{inv.orgName}</div>
                            <div style={{ fontSize: 12, color: 'var(--text-3)' }}>Invited as {inv.role} by {inv.invitedByName}</div>
                          </div>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => handleAcceptInvite({ orgId: inv.orgId, inviteId: inv.id })}
                            className="btn btn-primary btn-sm"
                          >
                            Accept &amp; Join
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="lp-grid-2" style={{ gap: 16 }}>
                  {isSuperAdmin ? (
                    <button
                      type="button"
                      onClick={() => setMode('create')}
                      className="card"
                      style={{ padding: 26, textAlign: 'left', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 14, border: '1px solid var(--border)' }}
                    >
                      <span className="lp-icon-box" style={{ width: 44, height: 44 }}>
                        <Building2 size={20} />
                      </span>
                      <div>
                        <h2 style={{ fontSize: 18, fontWeight: 700, color: 'var(--text-1)', marginBottom: 6 }}>
                          Create Organisation (Super Admin)
                        </h2>
                        <p style={{ fontSize: 13.5, color: 'var(--text-2)', lineHeight: 1.55 }}>
                          Create a live organisation workspace immediately without waiting for approval.
                        </p>
                      </div>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13.5, fontWeight: 600, color: 'var(--accent)', marginTop: 'auto' }}>
                        Create Now <ArrowRight size={15} />
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setMode('request')}
                      className="card"
                      style={{ padding: 26, textAlign: 'left', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 14, border: '1px solid var(--border)' }}
                    >
                      <span className="lp-icon-box" style={{ width: 44, height: 44 }}>
                        <Building2 size={20} />
                      </span>
                      <div>
                        <h2 style={{ fontSize: 18, fontWeight: 700, color: 'var(--text-1)', marginBottom: 6 }}>
                          Register an Organisation
                        </h2>
                        <p style={{ fontSize: 13.5, color: 'var(--text-2)', lineHeight: 1.55 }}>
                          Submit your organisation details for Super Admin approval. Once approved, add employees and clients.
                        </p>
                      </div>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13.5, fontWeight: 600, color: 'var(--accent)', marginTop: 'auto' }}>
                        Request Approval <ArrowRight size={15} />
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setMode('join')}
                    className="card"
                    style={{ padding: 26, textAlign: 'left', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 14, border: '1px solid var(--border)' }}
                  >
                    <span className="lp-icon-box" style={{ width: 44, height: 44 }}>
                      <Users size={20} />
                    </span>
                    <div>
                      <h2 style={{ fontSize: 18, fontWeight: 700, color: 'var(--text-1)', marginBottom: 6 }}>
                        Join an Existing Organisation
                      </h2>
                      <p style={{ fontSize: 13.5, color: 'var(--text-2)', lineHeight: 1.55 }}>
                        {pendingInvitations.length > 0
                          ? 'Accept your pending invitation or enter an invite token.'
                          : 'Use an invitation token from your Organisation Admin.'}
                      </p>
                    </div>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13.5, fontWeight: 600, color: 'var(--accent)', marginTop: 'auto' }}>
                      {pendingInvitations.length > 0 ? 'View Invitations' : 'Enter Invite Token'} <ArrowRight size={15} />
                    </span>
                  </button>
                </div>

                {!isSuperAdmin && (
                  <div style={{ textAlign: 'center', marginTop: 18 }}>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleContinueIndividual}
                      className="btn btn-ghost btn-sm"
                      style={{ color: 'var(--text-2)' }}
                    >
                      <UserIcon size={14} /> Continue as Individual (Personal Workspace)
                    </button>
                  </div>
                )}
              </motion.div>
            )}

            {/* ── EXISTING USER: MULTI-ORG SELECTOR ── */}
            {mode === 'select' && (
              <motion.div key="select" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
                <div style={{ textAlign: 'center', marginBottom: 28 }}>
                  <h1 style={{ fontSize: 30, fontWeight: 800, letterSpacing: '-0.03em', marginBottom: 8 }}>
                    Choose your workspace
                  </h1>
                  <p style={{ fontSize: 14.5, color: 'var(--text-2)' }}>
                    Select an organisation to open, accept an invitation, or create a new workspace.
                  </p>
                </div>

                {pendingInvitations.length > 0 && (
                  <div className="card" style={{ padding: 18, marginBottom: 18, border: '1px solid rgba(52,211,153,0.35)' }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent)', marginBottom: 10 }}>
                      Pending Invitations
                    </div>
                    {pendingInvitations.map((inv) => (
                      <div key={inv.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '10px 12px', borderRadius: 10, background: 'var(--bg-elevated)', marginBottom: 8 }}>
                        <div>
                          <strong>{inv.orgName}</strong> · <span style={{ color: 'var(--text-3)', fontSize: 12.5 }}>{inv.role}</span>
                        </div>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleAcceptInvite({ orgId: inv.orgId, inviteId: inv.id })}
                          className="btn btn-primary btn-sm"
                        >
                          Accept
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 20 }}>
                  {existingOrgs.map((org) => (
                    <div key={org.id} className="card" style={{ padding: 18, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                      <div>
                        <div style={{ fontSize: 16, fontWeight: 700 }}>{org.name}</div>
                        <div style={{ fontSize: 12.5, color: 'var(--text-3)' }}>
                          {org.organisationType || org.industry} · <span className="mono">{org.role}</span>
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 8 }}>
                        {org.onboardingCompleted === false && org.role === 'owner' && (
                          <button
                            type="button"
                            onClick={() => router.push(`/onboarding?orgId=${encodeURIComponent(org.id)}`)}
                            className="btn btn-secondary btn-sm"
                          >
                            Resume Setup
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            await setActiveOrganisation(org.id);
                            router.push('/dashboard');
                          }}
                          className="btn btn-primary btn-sm"
                        >
                          Open Workspace <ArrowRight size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div style={{ display: 'flex', justifyContent: 'center', gap: 12 }}>
                  {isSuperAdmin && (
                    <button type="button" onClick={() => setMode('create')} className="btn btn-secondary btn-sm">
                      <Plus size={14} /> Create Another Organisation
                    </button>
                  )}
                </div>
              </motion.div>
            )}

            {/* ── INITIAL ORGANISATION REGISTRATION (Super Admin Only) ── */}
            {mode === 'create' && !isSuperAdmin && (
              <motion.div
                key="create-restricted"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="card"
                style={{ maxWidth: 500, margin: '0 auto', padding: 32, textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}
              >
                <ShieldCheck size={34} style={{ color: 'var(--text-3)' }} />
                <h1 style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-0.02em' }}>
                  Organisation Creation Restricted
                </h1>
                <p style={{ fontSize: 14, color: 'var(--text-2)', lineHeight: 1.6 }}>
                  New organisations require Super Admin approval. Submit your organisation details for review, or join an existing organisation with an invitation token.
                </p>
                <div style={{ display: 'flex', gap: 10, marginTop: 4, flexWrap: 'wrap', justifyContent: 'center' }}>
                  <button type="button" onClick={() => setMode('request')} className="btn btn-primary btn-sm">
                    Request Organisation Approval
                  </button>
                  <button type="button" onClick={() => setMode('join')} className="btn btn-secondary btn-sm">
                    Join with Invitation
                  </button>
                  {(existingOrgs.length > 0 || accountMeta?.hasExistingProjects) && (
                    <Link href="/dashboard" className="btn btn-secondary btn-sm">
                      Back to Dashboard
                    </Link>
                  )}
                </div>
              </motion.div>
            )}

            {mode === 'create' && isSuperAdmin && (
              <motion.form
                key="create"
                onSubmit={handleInitialCreate}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="card"
                style={{ maxWidth: 540, margin: '0 auto', padding: 32, display: 'flex', flexDirection: 'column', gap: 16 }}
              >
                <button type="button" onClick={() => setMode('choose')} className="btn btn-ghost btn-sm" style={{ width: 'fit-content', paddingLeft: 4 }}>
                  <ArrowLeft size={14} /> Back
                </button>
                <div>
                  <h1 style={{ fontSize: 24, fontWeight: 800, letterSpacing: '-0.02em', marginBottom: 4 }}>
                    Create Organisation
                  </h1>
                  <p style={{ fontSize: 13.5, color: 'var(--text-2)' }}>
                    Enter the essentials now. You can configure workspace details next or skip optional steps.
                  </p>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-2)', marginBottom: 6 }}>
                    Organisation Name *
                  </label>
                  <input className="input" value={orgName} onChange={(e) => setOrgName(e.target.value)} placeholder="e.g. Acme Software Labs" required minLength={2} />
                </div>

                <div className="lp-grid-2">
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-2)', marginBottom: 6 }}>
                      Organisation Owner
                    </label>
                    <input className="input" value={user.displayName || 'Google User'} readOnly style={{ opacity: 0.78 }} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-2)', marginBottom: 6 }}>
                      Work Email
                    </label>
                    <input className="input" value={user.email || ''} readOnly style={{ opacity: 0.78 }} />
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-2)', marginBottom: 6 }}>
                    Phone Number (optional)
                  </label>
                  <input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+919876543210" />
                </div>

                <label style={{ display: 'flex', alignItems: 'flex-start', gap: 9, fontSize: 13, color: 'var(--text-2)', cursor: 'pointer' }}>
                  <input type="checkbox" checked={acceptTerms} onChange={(e) => setAcceptTerms(e.target.checked)} style={{ marginTop: 3 }} required />
                  <span>
                    I accept the{' '}
                    <Link href="/terms" target="_blank" style={{ color: 'var(--accent)', textDecoration: 'underline' }}>
                      Terms of Service
                    </Link>
                  </span>
                </label>

                <label style={{ display: 'flex', alignItems: 'flex-start', gap: 9, fontSize: 13, color: 'var(--text-2)', cursor: 'pointer' }}>
                  <input type="checkbox" checked={acceptPrivacy} onChange={(e) => setAcceptPrivacy(e.target.checked)} style={{ marginTop: 3 }} required />
                  <span>
                    I accept the{' '}
                    <Link href="/privacy" target="_blank" style={{ color: 'var(--accent)', textDecoration: 'underline' }}>
                      Privacy Policy
                    </Link>
                  </span>
                </label>

                <button type="submit" disabled={saving || !acceptTerms || !acceptPrivacy} className="btn btn-primary" style={{ justifyContent: 'center', marginTop: 4 }}>
                  {saving ? 'Creating...' : 'Create & Continue Setup'}
                  <ArrowRight size={15} />
                </button>
              </motion.form>
            )}

            {/* ── JOIN ORGANISATION ── */}
            {mode === 'join' && (
              <motion.div key="join" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} style={{ maxWidth: 540, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
                <button type="button" onClick={() => setMode('choose')} className="btn btn-ghost btn-sm" style={{ width: 'fit-content', paddingLeft: 4 }}>
                  <ArrowLeft size={14} /> Back
                </button>

                {pendingInvitations.length > 0 && (
                  <div className="card" style={{ padding: 24 }}>
                    <h2 style={{ fontSize: 17, fontWeight: 700, marginBottom: 12 }}>Pending Invitations for {user.email}</h2>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      {pendingInvitations.map((inv) => (
                        <div key={inv.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '12px 14px', borderRadius: 10, background: 'var(--bg-elevated)' }}>
                          <div>
                            <div style={{ fontWeight: 700 }}>{inv.orgName}</div>
                            <div style={{ fontSize: 12, color: 'var(--text-3)' }}>Role: {inv.role}</div>
                          </div>
                          <button type="button" disabled={saving} onClick={() => handleAcceptInvite({ orgId: inv.orgId, inviteId: inv.id })} className="btn btn-primary btn-sm">
                            Accept
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!inviteToken.trim()) return toast.error('Enter your invitation token');
                    handleAcceptInvite({ token: inviteToken.trim() });
                  }}
                  className="card"
                  style={{ padding: 28, display: 'flex', flexDirection: 'column', gap: 14 }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <KeyRound size={18} style={{ color: 'var(--accent)' }} />
                    <h2 style={{ fontSize: 18, fontWeight: 700 }}>Accept Invitation Token</h2>
                  </div>
                  <p style={{ fontSize: 13.5, color: 'var(--text-2)' }}>
                    Paste the invite token shared by your Organisation Admin for <strong>{user.email}</strong>.
                  </p>
                  <input className="input mono" value={inviteToken} onChange={(e) => setInviteToken(e.target.value)} placeholder="msdev_org_..." />
                  <button type="submit" disabled={saving} className="btn btn-primary" style={{ justifyContent: 'center' }}>
                    {saving ? 'Verifying...' : 'Accept & Join'}
                  </button>
                </form>
              </motion.div>
            )}

            {/* ── 6-STEP ORGANISATION SETUP WIZARD ── */}
            {mode === 'wizard' && (
              <motion.div key="wizard" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                {/* Step Progress Bar */}
                <div className="card" style={{ padding: '16px 20px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
                    <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-1)' }}>
                      {orgName || 'Organisation'} Setup · Step {wizardStep} of 6
                    </span>
                    <button type="button" onClick={finishOnboarding} className="btn btn-ghost btn-sm" style={{ fontSize: 12.5 }}>
                      Save &amp; finish later
                    </button>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 6 }}>
                    {WIZARD_STEPS.map((s) => {
                      const done = s.step < wizardStep;
                      const active = s.step === wizardStep;
                      return (
                        <button
                          key={s.step}
                          type="button"
                          onClick={() => setWizardStep(s.step)}
                          style={{
                            border: 'none',
                            background: 'transparent',
                            padding: 0,
                            cursor: 'pointer',
                            textAlign: 'left',
                          }}
                        >
                          <div style={{ height: 4, borderRadius: 99, background: done || active ? 'var(--accent)' : 'var(--border)', marginBottom: 6 }} />
                          <div style={{ fontSize: 11, fontWeight: active ? 700 : 500, color: active ? 'var(--text-1)' : done ? 'var(--accent)' : 'var(--text-3)', display: 'flex', alignItems: 'center', gap: 4 }}>
                            {done && <Check size={11} />}
                            <span className="truncate-1">{s.title}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Wizard Card */}
                <div className="card" style={{ padding: 28, display: 'flex', flexDirection: 'column', gap: 18 }}>
                  {wizardStep === 1 && (
                    <>
                      <div>
                        <h2 style={{ fontSize: 22, fontWeight: 800 }}>Organisation Profile</h2>
                        <p style={{ fontSize: 13.5, color: 'var(--text-2)' }}>Tell us about your team so we can personalize your workspace.</p>
                      </div>
                      <div className="lp-grid-2">
                        <div>
                          <label style={{ display: 'block', fontSize: 12, color: 'var(--text-2)', marginBottom: 6 }}>Organisation Type</label>
                          <select className="input" value={orgType} onChange={(e) => setOrgType(e.target.value as OrganisationType)}>
                            {ORG_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                          </select>
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: 12, color: 'var(--text-2)', marginBottom: 6 }}>Team Size</label>
                          <select className="input" value={teamSize} onChange={(e) => setTeamSize(e.target.value as TeamSizeOption)}>
                            {TEAM_SIZES.map((sz) => <option key={sz} value={sz}>{sz}</option>)}
                          </select>
                        </div>
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: 12, color: 'var(--text-2)', marginBottom: 6 }}>Organisation Logo URL (optional)</label>
                        <input className="input" type="url" value={logoUrl} onChange={(e) => setLogoUrl(e.target.value)} placeholder="https://example.com/logo.png" />
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: 12, color: 'var(--text-2)', marginBottom: 6 }}>Website (optional)</label>
                        <input className="input" type="url" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="https://example.com" />
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8 }}>
                        <button type="button" onClick={() => advanceStep(2)} className="btn btn-ghost">Skip for Now</button>
                        <button type="button" disabled={saving} onClick={handleSaveStep1} className="btn btn-primary">
                          {saving ? 'Saving...' : 'Continue'} <ArrowRight size={15} />
                        </button>
                      </div>
                    </>
                  )}

                  {wizardStep === 2 && (
                    <>
                      <div>
                        <h2 style={{ fontSize: 22, fontWeight: 800 }}>Workspace Configuration</h2>
                        <p style={{ fontSize: 13.5, color: 'var(--text-2)' }}>Choose a unique workspace URL slug and regional settings.</p>
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: 12, color: 'var(--text-2)', marginBottom: 6 }}>Workspace URL / Slug</label>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span className="mono" style={{ fontSize: 12.5, color: 'var(--text-3)' }}>msdev/</span>
                          <input className="input mono" value={slug} onChange={(e) => checkSlug(e.target.value)} placeholder="acme-labs" />
                        </div>
                        {slugStatus.checking && <div style={{ fontSize: 11.5, color: 'var(--text-3)', marginTop: 5 }}>Checking availability...</div>}
                        {!slugStatus.checking && slugStatus.available === true && (
                          <div style={{ fontSize: 11.5, color: 'var(--accent)', marginTop: 5 }}>✓ Slug is available</div>
                        )}
                        {!slugStatus.checking && slugStatus.available === false && (
                          <div style={{ fontSize: 11.5, color: 'var(--danger)', marginTop: 5 }}>{slugStatus.reason}</div>
                        )}
                      </div>
                      <div className="lp-grid-2">
                        <div>
                          <label style={{ display: 'block', fontSize: 12, color: 'var(--text-2)', marginBottom: 6 }}>Country</label>
                          <select className="input" value={country} onChange={(e) => setCountry(e.target.value)}>
                            {COUNTRIES.map((c) => <option key={c} value={c}>{c}</option>)}
                          </select>
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: 12, color: 'var(--text-2)', marginBottom: 6 }}>Timezone</label>
                          <select className="input" value={timezone} onChange={(e) => setTimezone(e.target.value)}>
                            {TIMEZONES.map((tz) => <option key={tz} value={tz}>{tz}</option>)}
                          </select>
                        </div>
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: 12, color: 'var(--text-2)', marginBottom: 6 }}>GitHub Organisation Name (optional)</label>
                        <input className="input" value={githubOrgName} onChange={(e) => setGithubOrgName(e.target.value)} placeholder="acme-org (never paste passwords or tokens here)" />
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8 }}>
                        <button type="button" onClick={() => setWizardStep(1)} className="btn btn-secondary"><ArrowLeft size={14} /> Back</button>
                        <div style={{ display: 'flex', gap: 10 }}>
                          <button type="button" onClick={() => advanceStep(3)} className="btn btn-ghost">Skip</button>
                          <button type="button" disabled={saving} onClick={handleSaveStep2} className="btn btn-primary">
                            {saving ? 'Saving...' : 'Continue'} <ArrowRight size={15} />
                          </button>
                        </div>
                      </div>
                    </>
                  )}

                  {wizardStep === 3 && (
                    <>
                      <div>
                        <h2 style={{ fontSize: 22, fontWeight: 800 }}>Invite Team Members</h2>
                        <p style={{ fontSize: 13.5, color: 'var(--text-2)' }}>Invite teammates by email and assign their organisation role.</p>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        {inviteDrafts.map((row, idx) => (
                          <div key={idx} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                            <input
                              type="email"
                              className="input"
                              value={row.email}
                              onChange={(e) =>
                                setInviteDrafts((prev) =>
                                  prev.map((item, i) => (i === idx ? { ...item, email: e.target.value } : item))
                                )
                              }
                              placeholder="teammate@company.com"
                              style={{ flex: '1 1 220px' }}
                            />
                            <select
                              className="input"
                              value={row.role}
                              onChange={(e) =>
                                setInviteDrafts((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, role: e.target.value as Exclude<OrganisationRole, 'owner'> } : item
                                  )
                                )
                              }
                              style={{ width: 160 }}
                            >
                              <option value="admin">Admin</option>
                              <option value="manager">Project Manager</option>
                              <option value="member">Developer</option>
                              <option value="viewer">Viewer</option>
                            </select>
                            {inviteDrafts.length > 1 && (
                              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setInviteDrafts((prev) => prev.filter((_, i) => i !== idx))}>
                                <Trash2 size={15} />
                              </button>
                            )}
                          </div>
                        ))}
                        <button type="button" onClick={() => setInviteDrafts((prev) => [...prev, { email: '', role: 'member' }])} className="btn btn-secondary btn-sm" style={{ width: 'fit-content' }}>
                          <Plus size={14} /> Add Another
                        </button>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8 }}>
                        <button type="button" onClick={() => setWizardStep(2)} className="btn btn-secondary"><ArrowLeft size={14} /> Back</button>
                        <div style={{ display: 'flex', gap: 10 }}>
                          <button type="button" onClick={() => advanceStep(4)} className="btn btn-ghost">Skip for Now</button>
                          <button type="button" disabled={saving} onClick={handleSaveStep3} className="btn btn-primary">
                            {saving ? 'Sending...' : 'Continue'} <ArrowRight size={15} />
                          </button>
                        </div>
                      </div>
                    </>
                  )}

                  {wizardStep === 4 && (
                    <>
                      <div>
                        <h2 style={{ fontSize: 22, fontWeight: 800 }}>Client Management</h2>
                        <p style={{ fontSize: 13.5, color: 'var(--text-2)' }}>Optionally add a client record. Client details stay strictly private to your organisation.</p>
                      </div>
                      <div className="lp-grid-2">
                        <div>
                          <label style={{ display: 'block', fontSize: 12, color: 'var(--text-2)', marginBottom: 6 }}>Client Company Name</label>
                          <input className="input" value={clientCompany} onChange={(e) => setClientCompany(e.target.value)} placeholder="Acme Corp" />
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: 12, color: 'var(--text-2)', marginBottom: 6 }}>Contact Person Name</label>
                          <input className="input" value={clientContact} onChange={(e) => setClientContact(e.target.value)} placeholder="Jane Doe" />
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: 12, color: 'var(--text-2)', marginBottom: 6 }}>Contact Email</label>
                          <input type="email" className="input" value={clientEmail} onChange={(e) => setClientEmail(e.target.value)} placeholder="jane@acmecorp.com" />
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: 12, color: 'var(--text-2)', marginBottom: 6 }}>Phone Number (optional)</label>
                          <input className="input" value={clientPhone} onChange={(e) => setClientPhone(e.target.value)} placeholder="+919876543210" />
                        </div>
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: 12, color: 'var(--text-2)', marginBottom: 6 }}>Internal Notes (private to authorised org members)</label>
                        <textarea className="input" rows={2} value={clientNotes} onChange={(e) => setClientNotes(e.target.value)} placeholder="Never visible to the client" />
                      </div>
                      <button type="button" disabled={saving} onClick={handleAddClientStep4} className="btn btn-secondary btn-sm" style={{ width: 'fit-content' }}>
                        <Plus size={14} /> Add Client Record
                      </button>

                      {createdClients.length > 0 && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                          {createdClients.map((c) => (
                            <div key={c.id} style={{ padding: '9px 12px', borderRadius: 8, background: 'var(--bg-elevated)', fontSize: 13, display: 'flex', alignItems: 'center', gap: 8 }}>
                              <CheckCircle2 size={14} style={{ color: 'var(--accent)' }} />
                              <strong>{c.company}</strong> · {c.name}
                            </div>
                          ))}
                        </div>
                      )}

                      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8 }}>
                        <button type="button" onClick={() => setWizardStep(3)} className="btn btn-secondary"><ArrowLeft size={14} /> Back</button>
                        <div style={{ display: 'flex', gap: 10 }}>
                          <button type="button" onClick={() => advanceStep(5)} className="btn btn-ghost">Skip for Now</button>
                          <button type="button" onClick={() => advanceStep(5)} className="btn btn-primary">Continue <ArrowRight size={15} /></button>
                        </div>
                      </div>
                    </>
                  )}

                  {wizardStep === 5 && (
                    <>
                      <div>
                        <h2 style={{ fontSize: 22, fontWeight: 800 }}>Client Portal Configuration</h2>
                        <p style={{ fontSize: 13.5, color: 'var(--text-2)' }}>
                          Optional defaults applied when you create a client-linked project. Milestone weights must total 100%.
                        </p>
                      </div>
                      <div className="lp-grid-2">
                        <div>
                          <label style={{ display: 'block', fontSize: 12, color: 'var(--text-2)', marginBottom: 6 }}>Client Access Method</label>
                          <select className="input" value={accessMode} onChange={(e) => setAccessMode(e.target.value as 'link' | 'account' | 'both')}>
                            <option value="link">Expiring Access Link</option>
                            <option value="account">Client Account</option>
                            <option value="both">Both Account &amp; Link</option>
                          </select>
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: 12, color: 'var(--text-2)', marginBottom: 6 }}>Default Link Expiry (days)</label>
                          <input type="number" min={1} max={365} className="input" value={defaultExpiryDays} onChange={(e) => setDefaultExpiryDays(Number(e.target.value))} />
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', fontSize: 13, color: 'var(--text-2)' }}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                          <input type="checkbox" checked={showDeliveryDate} onChange={(e) => setShowDeliveryDate(e.target.checked)} />
                          Show expected delivery date
                        </label>
                        <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                          <input type="checkbox" checked={showDeliverables} onChange={(e) => setShowDeliverables(e.target.checked)} />
                          Show Admin-approved deliverables
                        </label>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontSize: 13, fontWeight: 700 }}>Default Milestones</span>
                          <span className="mono" style={{ fontSize: 12, color: totalMilestoneWeight === 100 || milestones.length === 0 ? 'var(--accent)' : 'var(--danger)' }}>
                            Total: {totalMilestoneWeight}%
                          </span>
                        </div>
                        {milestones.map((m, idx) => (
                          <div key={idx} style={{ display: 'flex', gap: 8 }}>
                            <input
                              className="input"
                              value={m.title}
                              onChange={(e) => setMilestones((prev) => prev.map((item, i) => (i === idx ? { ...item, title: e.target.value } : item)))}
                              placeholder="Milestone title"
                              style={{ flex: 1 }}
                            />
                            <input
                              type="number"
                              min={1}
                              max={100}
                              className="input mono"
                              value={m.weight}
                              onChange={(e) => setMilestones((prev) => prev.map((item, i) => (i === idx ? { ...item, weight: Number(e.target.value) } : item)))}
                              style={{ width: 90 }}
                            />
                            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setMilestones((prev) => prev.filter((_, i) => i !== idx))}>
                              <Trash2 size={14} />
                            </button>
                          </div>
                        ))}
                        <button type="button" onClick={() => setMilestones((prev) => [...prev, { title: '', weight: 0 }])} className="btn btn-secondary btn-sm" style={{ width: 'fit-content' }}>
                          <Plus size={14} /> Add Milestone
                        </button>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8 }}>
                        <button type="button" onClick={() => setWizardStep(4)} className="btn btn-secondary"><ArrowLeft size={14} /> Back</button>
                        <div style={{ display: 'flex', gap: 10 }}>
                          <button type="button" onClick={() => advanceStep(6)} className="btn btn-ghost">Skip for Now</button>
                          <button type="button" disabled={saving} onClick={handleSaveStep5} className="btn btn-primary">
                            {saving ? 'Saving...' : 'Continue'} <ArrowRight size={15} />
                          </button>
                        </div>
                      </div>
                    </>
                  )}

                  {wizardStep === 6 && (
                    <>
                      <div>
                        <h2 style={{ fontSize: 22, fontWeight: 800 }}>Create Your First Project</h2>
                        <p style={{ fontSize: 13.5, color: 'var(--text-2)' }}>Launch a project right away or skip to enter your organisation dashboard.</p>
                      </div>
                      <div className="lp-grid-2">
                        <div>
                          <label style={{ display: 'block', fontSize: 12, color: 'var(--text-2)', marginBottom: 6 }}>Project Name *</label>
                          <input className="input" value={projectName} onChange={(e) => setProjectName(e.target.value)} placeholder="Customer Portal v2" />
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: 12, color: 'var(--text-2)', marginBottom: 6 }}>Ticket Prefix *</label>
                          <input className="input mono" value={ticketPrefix} onChange={(e) => setTicketPrefix(e.target.value.toUpperCase())} placeholder="MSD" maxLength={8} />
                        </div>
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: 12, color: 'var(--text-2)', marginBottom: 6 }}>Project Description</label>
                        <textarea className="input" rows={2} value={projectDesc} onChange={(e) => setProjectDesc(e.target.value)} placeholder="What is this project delivering?" />
                      </div>
                      <div className="lp-grid-2">
                        <div>
                          <label style={{ display: 'block', fontSize: 12, color: 'var(--text-2)', marginBottom: 6 }}>Modules (comma separated)</label>
                          <input className="input" value={modulesInput} onChange={(e) => setModulesInput(e.target.value)} />
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: 12, color: 'var(--text-2)', marginBottom: 6 }}>Linked Client (optional)</label>
                          <select className="input" value={linkedClientId} onChange={(e) => setLinkedClientId(e.target.value)}>
                            <option value="">None</option>
                            {createdClients.map((c) => <option key={c.id} value={c.id}>{c.company} ({c.name})</option>)}
                          </select>
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: 12, color: 'var(--text-2)', marginBottom: 6 }}>GitHub Repository URL (optional)</label>
                          <input className="input" type="url" value={githubRepoUrl} onChange={(e) => setGithubRepoUrl(e.target.value)} placeholder="https://github.com/org/repo" />
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: 12, color: 'var(--text-2)', marginBottom: 6 }}>Live Project URL (optional)</label>
                          <input className="input" type="url" value={liveUrl} onChange={(e) => setLiveUrl(e.target.value)} placeholder="https://app.example.com" />
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: 12, color: 'var(--text-2)', marginBottom: 6 }}>Start Date</label>
                          <input className="input" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: 12, color: 'var(--text-2)', marginBottom: 6 }}>Target Date</label>
                          <input className="input" type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
                        </div>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8, flexWrap: 'wrap', gap: 10 }}>
                        <button type="button" onClick={() => setWizardStep(5)} className="btn btn-secondary"><ArrowLeft size={14} /> Back</button>
                        <div style={{ display: 'flex', gap: 10 }}>
                          <button type="button" onClick={finishOnboarding} className="btn btn-ghost">Skip &amp; Open Workspace</button>
                          <button type="button" disabled={saving} onClick={handleCreateFirstProject} className="btn btn-primary">
                            {saving ? 'Creating...' : 'Create Project & Launch'} <ArrowRight size={15} />
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontSize: 12, color: 'var(--text-3)' }}>
                  <ShieldCheck size={13} style={{ color: 'var(--accent)' }} />
                  <span>We never ask for Google passwords, GitHub passwords, Aadhaar, DOB, or billing details during signup.</span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>
    </div>
  );
}

export default function OnboardingPage() {
  return (
    <Suspense
      fallback={
        <div style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)' }}>
          <AuraOrb subtitle="Workspace Setup" />
        </div>
      }
    >
      <OnboardingContent />
    </Suspense>
  );
}
