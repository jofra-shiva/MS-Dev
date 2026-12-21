import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, FileText } from 'lucide-react';
import LandingNavbar from '@/components/landing/LandingNavbar';
import { buildPageMetadata } from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'Terms of Service',
  description: 'Terms governing use of the MS-DEV organisation workspace and client portal platform.',
  path: '/terms',
});

export default function TermsPage() {
  return (
    <div className="lp-page">
      <LandingNavbar />
      <main className="lp-section" style={{ paddingTop: 64, paddingBottom: 88 }}>
        <div className="lp-container" style={{ maxWidth: 820 }}>
          <Link href="/" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--text-2)', textDecoration: 'none', fontSize: 13.5, marginBottom: 24 }}>
            <ArrowLeft size={15} /> Back to Home
          </Link>

          <div className="lp-eyebrow">
            <FileText size={13} /> Terms of Service
          </div>
          <h1 className="lp-section-title" style={{ marginBottom: 24 }}>Terms of Service</h1>

          <div className="card" style={{ padding: 32, display: 'flex', flexDirection: 'column', gap: 22, lineHeight: 1.7, color: 'var(--text-2)', fontSize: 14.5 }}>
            <section>
              <h2 style={{ fontSize: 18, fontWeight: 700, color: 'var(--text-1)', marginBottom: 8 }}>1. Account &amp; Authentication</h2>
              <p>
                Access to MSDev workspaces requires authentication through Google Sign-In or an
                approved organisation/client invitation. You are responsible for safeguarding access
                to your Google account and any client portal links you generate or share.
              </p>
            </section>

            <section>
              <h2 style={{ fontSize: 18, fontWeight: 700, color: 'var(--text-1)', marginBottom: 8 }}>2. Organisation Ownership &amp; Roles</h2>
              <p>
                The user who creates an organisation becomes its Organisation Owner and is responsible
                for managing member roles, approving access requests, maintaining client visibility
                settings, and reviewing updates before publishing them to the Client Portal.
              </p>
            </section>

            <section>
              <h2 style={{ fontSize: 18, fontWeight: 700, color: 'var(--text-1)', marginBottom: 8 }}>3. Acceptable Use</h2>
              <p>
                Do not attempt to bypass organisation boundaries, inspect other clients&apos; data,
                or share credentials or personal access tokens inside task notes or configuration fields.
              </p>
            </section>

            <section>
              <h2 style={{ fontSize: 18, fontWeight: 700, color: 'var(--text-1)', marginBottom: 8 }}>4. Service Changes &amp; Data Deletion</h2>
              <p>
                MSDev may evolve features over time. You may delete your account from{' '}
                <strong>Settings → Security → Delete Account</strong>, subject to transferring or
                closing organisations you solely own with other members.
              </p>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
