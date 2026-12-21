import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import LandingNavbar from '@/components/landing/LandingNavbar';
import { buildPageMetadata } from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'Privacy Policy',
  description: 'How MS-DEV collects, uses, and protects your account and organisation workspace data.',
  path: '/privacy',
});

export default function PrivacyPage() {
  return (
    <div className="lp-page">
      <LandingNavbar />
      <main className="lp-section" style={{ paddingTop: 64, paddingBottom: 88 }}>
        <div className="lp-container" style={{ maxWidth: 820 }}>
          <Link href="/" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--text-2)', textDecoration: 'none', fontSize: 13.5, marginBottom: 24 }}>
            <ArrowLeft size={15} /> Back to Home
          </Link>

          <div className="lp-eyebrow">
            <ShieldCheck size={13} /> Privacy Policy
          </div>
          <h1 className="lp-section-title" style={{ marginBottom: 24 }}>Privacy Policy</h1>

          <div className="card" style={{ padding: 32, display: 'flex', flexDirection: 'column', gap: 22, lineHeight: 1.7, color: 'var(--text-2)', fontSize: 14.5 }}>
            <section>
              <h2 style={{ fontSize: 18, fontWeight: 700, color: 'var(--text-1)', marginBottom: 8 }}>1. Information We Collect</h2>
              <p>
                When you sign in with Google via Firebase Authentication, MSDev receives your basic
                Google profile details: <strong>display name</strong>, <strong>email address</strong>,
                <strong> email verification status</strong>, and <strong>profile photo URL</strong>.
              </p>
              <p style={{ marginTop: 8 }}>
                When you create or manage an organisation, we store essential workspace information
                you choose to provide: organisation name, type, team size, optional logo/website,
                workspace slug, country, timezone, optional phone number, optional GitHub
                organisation name, member invitations, project records, and organisation-private client records.
              </p>
            </section>

            <section>
              <h2 style={{ fontSize: 18, fontWeight: 700, color: 'var(--text-1)', marginBottom: 8 }}>2. Information We Never Collect</h2>
              <ul style={{ paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <li>We never collect your Google password or GitHub password.</li>
                <li>We never require personal identity documents (such as Aadhaar), date of birth, or personal residential addresses.</li>
                <li>Billing details (billing email, billing address, GST) are not required during registration.</li>
              </ul>
            </section>

            <section>
              <h2 style={{ fontSize: 18, fontWeight: 700, color: 'var(--text-1)', marginBottom: 8 }}>3. Data Isolation &amp; Security</h2>
              <p>
                Organisation data is isolated using server-side membership checks and Firestore
                Security Rules. Roles are stored per organisation membership rather than as global
                permissions. Client Portal access links are stored solely as SHA-256 hashes and
                never expose internal tasks, chats, source code, or team analytics.
              </p>
            </section>

            <section>
              <h2 style={{ fontSize: 18, fontWeight: 700, color: 'var(--text-1)', marginBottom: 8 }}>4. Account Deletion</h2>
              <p>
                You may permanently delete your account at any time from <strong>Settings → Security → Delete Account</strong>.
                If you own an organisation with other active members, you must remove other members
                or transfer ownership before deleting your account.
              </p>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
