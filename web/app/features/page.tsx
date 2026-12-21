import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Layers } from 'lucide-react';
import LandingNavbar from '@/components/landing/LandingNavbar';
import JsonLd from '@/components/seo/JsonLd';
import { FEATURE_PAGES } from '@/lib/featuresData';
import {
  buildBreadcrumbJsonLd,
  buildPageMetadata,
  buildSoftwareApplicationJsonLd,
} from '@/lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'Features — Project Management, Workboard, AI & Client Portal',
  description:
    'Explore MS-DEV features: organisation-first project management, Workboard task tracking, AI-assisted task creation, GitHub integration, analytics, and secure client portals.',
  path: '/features',
  keywords: [
    'software project management software',
    'developer collaboration platform',
    'project delivery management',
    'software development workflow',
  ],
});

export default function FeaturesHubPage() {
  const breadcrumb = buildBreadcrumbJsonLd([
    { name: 'Home', path: '/' },
    { name: 'Features', path: '/features' },
  ]);

  const softwareJsonLd = buildSoftwareApplicationJsonLd({
    featureList: FEATURE_PAGES.map((f) => f.name),
  });

  return (
    <div className="lp-page">
      <JsonLd data={breadcrumb} />
      <JsonLd data={softwareJsonLd} />
      <LandingNavbar />

      <main>
        <section className="lp-section" style={{ paddingTop: 72, paddingBottom: 56 }}>
          <div className="lp-container">
            <Link
              href="/"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                color: 'var(--text-2)',
                textDecoration: 'none',
                fontSize: 13.5,
                marginBottom: 24,
              }}
            >
              <ArrowLeft size={15} /> Back to Home
            </Link>

            <div className="lp-eyebrow">
              <Layers size={13} /> Platform Features
            </div>
            <h1 className="lp-hero-title" style={{ maxWidth: 820, marginTop: 12 }}>
              Everything software teams need to plan, build, and{' '}
              <span className="lp-hero-accent">deliver clearly.</span>
            </h1>
            <p className="lp-hero-description" style={{ maxWidth: 680, marginTop: 16 }}>
              Explore the core modules built into MS-DEV—from isolated organisation workspaces and
              Workboard task execution to GitHub commit activity and approval-gated Client Portals.
            </p>
          </div>
        </section>

        <section className="lp-section" style={{ paddingTop: 12, paddingBottom: 88 }}>
          <div className="lp-container">
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
                gap: 20,
              }}
            >
              {FEATURE_PAGES.map((feature) => (
                <article
                  key={feature.slug}
                  className="card"
                  style={{
                    padding: 28,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 12,
                    border: '1px solid var(--border)',
                  }}
                >
                  <div className="lp-eyebrow" style={{ marginBottom: 2 }}>
                    {feature.eyebrow}
                  </div>
                  <h2 style={{ fontSize: 20, fontWeight: 700, color: 'var(--text-1)', lineHeight: 1.3 }}>
                    {feature.name}
                  </h2>
                  <p style={{ fontSize: 14, color: 'var(--text-2)', lineHeight: 1.65 }}>
                    {feature.summary}
                  </p>
                  <Link
                    href={`/features/${feature.slug}`}
                    style={{
                      marginTop: 'auto',
                      paddingTop: 10,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      fontSize: 13.5,
                      fontWeight: 700,
                      color: 'var(--accent)',
                      textDecoration: 'none',
                    }}
                  >
                    Explore {feature.name} <ArrowRight size={15} />
                  </Link>
                </article>
              ))}
            </div>

            <div
              className="card"
              style={{
                marginTop: 48,
                padding: 36,
                textAlign: 'center',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 14,
              }}
            >
              <h2 style={{ fontSize: 24, fontWeight: 800, color: 'var(--text-1)' }}>
                Ready to bring your team into MS-DEV?
              </h2>
              <p style={{ fontSize: 14.5, color: 'var(--text-2)', maxWidth: 520, lineHeight: 1.6 }}>
                Create an account to join an existing workspace, use MS-DEV individually, or submit
                your organisation for Super Admin approval.
              </p>
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', justifyContent: 'center', marginTop: 6 }}>
                <Link href="/login?mode=signup" className="lp-btn-primary lp-btn-lg">
                  Get Started <ArrowRight size={16} />
                </Link>
                <Link href="/download" className="lp-btn-secondary lp-btn-lg">
                  Download Apps
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
