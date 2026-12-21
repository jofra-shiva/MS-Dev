import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowRight, CheckCircle2, Info } from 'lucide-react';
import LandingNavbar from '@/components/landing/LandingNavbar';
import JsonLd from '@/components/seo/JsonLd';
import { FEATURE_PAGES, getFeatureBySlug } from '@/lib/featuresData';
import {
  buildBreadcrumbJsonLd,
  buildPageMetadata,
  buildSoftwareApplicationJsonLd,
  SITE_URL,
} from '@/lib/seo';

export function generateStaticParams() {
  return FEATURE_PAGES.map((feature) => ({ slug: feature.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const feature = getFeatureBySlug(slug);
  if (!feature) {
    return buildPageMetadata({
      title: 'Feature Not Found',
      description: 'The requested MS-DEV feature page could not be found.',
      path: '/features',
      noIndex: true,
    });
  }

  return buildPageMetadata({
    title: feature.metaTitle,
    description: feature.metaDescription,
    path: `/features/${feature.slug}`,
    keywords: feature.keywords,
  });
}

export default async function FeatureDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const feature = getFeatureBySlug(slug);
  if (!feature) notFound();

  const related = feature.relatedSlugs
    .map((s) => getFeatureBySlug(s))
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  const breadcrumb = buildBreadcrumbJsonLd([
    { name: 'Home', path: '/' },
    { name: 'Features', path: '/features' },
    { name: feature.name, path: `/features/${feature.slug}` },
  ]);

  const softwareJsonLd = buildSoftwareApplicationJsonLd({
    name: `MS-DEV — ${feature.name}`,
    description: feature.metaDescription,
    url: `${SITE_URL}/features/${feature.slug}`,
    featureList: feature.highlights.map((h) => h.title),
  });

  return (
    <div className="lp-page">
      <JsonLd data={breadcrumb} />
      <JsonLd data={softwareJsonLd} />
      <LandingNavbar />

      <main>
        <section className="lp-section" style={{ paddingTop: 72, paddingBottom: 48 }}>
          <div className="lp-container" style={{ maxWidth: 960 }}>
            <nav
              aria-label="Breadcrumb"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                fontSize: 13,
                color: 'var(--text-3)',
                marginBottom: 24,
                flexWrap: 'wrap',
              }}
            >
              <Link href="/" style={{ color: 'var(--text-2)', textDecoration: 'none' }}>Home</Link>
              <span>/</span>
              <Link href="/features" style={{ color: 'var(--text-2)', textDecoration: 'none' }}>Features</Link>
              <span>/</span>
              <span style={{ color: 'var(--accent)', fontWeight: 600 }}>{feature.name}</span>
            </nav>

            <div className="lp-eyebrow">{feature.eyebrow}</div>
            <h1 className="lp-hero-title" style={{ marginTop: 12 }}>
              {feature.title}
            </h1>
            <p className="lp-hero-description" style={{ marginTop: 16, maxWidth: 740 }}>
              {feature.summary}
            </p>

            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 28 }}>
              <Link href="/login?mode=signup" className="lp-btn-primary lp-btn-lg">
                Get Started <ArrowRight size={16} />
              </Link>
              <Link href="/download" className="lp-btn-secondary lp-btn-lg">
                Download Apps
              </Link>
            </div>
          </div>
        </section>

        <section className="lp-section" style={{ paddingTop: 12, paddingBottom: 48 }}>
          <div className="lp-container" style={{ maxWidth: 960 }}>
            <h2 className="lp-section-title" style={{ fontSize: 28, marginBottom: 20 }}>
              Key Capabilities
            </h2>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                gap: 18,
              }}
            >
              {feature.highlights.map((item) => (
                <article
                  key={item.title}
                  className="card"
                  style={{ padding: 24, border: '1px solid var(--border)' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                    <CheckCircle2 size={17} style={{ color: 'var(--accent)', flexShrink: 0 }} />
                    <h3 style={{ fontSize: 16.5, fontWeight: 700, color: 'var(--text-1)' }}>
                      {item.title}
                    </h3>
                  </div>
                  <p style={{ fontSize: 14, color: 'var(--text-2)', lineHeight: 1.65 }}>
                    {item.description}
                  </p>
                </article>
              ))}
            </div>

            {feature.workflowNote && (
              <div
                className="card"
                style={{
                  marginTop: 20,
                  padding: '14px 18px',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 10,
                  border: '1px solid var(--border-subtle)',
                  fontSize: 13.5,
                  color: 'var(--text-2)',
                  lineHeight: 1.6,
                }}
              >
                <Info size={16} style={{ color: 'var(--accent)', flexShrink: 0, marginTop: 3 }} />
                <span>{feature.workflowNote}</span>
              </div>
            )}
          </div>
        </section>

        <section className="lp-section" style={{ paddingTop: 12, paddingBottom: 48 }}>
          <div className="lp-container" style={{ maxWidth: 960 }}>
            <h2 className="lp-section-title" style={{ fontSize: 28, marginBottom: 20 }}>
              Who It Helps
            </h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {feature.useCases.map((uc) => (
                <div
                  key={uc.role}
                  className="card"
                  style={{
                    padding: '18px 22px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <h3 style={{ fontSize: 15.5, fontWeight: 700, color: 'var(--accent)' }}>
                    {uc.role}
                  </h3>
                  <p style={{ fontSize: 14, color: 'var(--text-2)', lineHeight: 1.6 }}>
                    {uc.benefit}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {related.length > 0 && (
          <section className="lp-section" style={{ paddingTop: 12, paddingBottom: 88 }}>
            <div className="lp-container" style={{ maxWidth: 960 }}>
              <h2 className="lp-section-title" style={{ fontSize: 24, marginBottom: 18 }}>
                Explore Related Features
              </h2>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                  gap: 16,
                }}
              >
                {related.map((rel) => (
                  <Link
                    key={rel.slug}
                    href={`/features/${rel.slug}`}
                    className="card"
                    style={{
                      padding: 20,
                      textDecoration: 'none',
                      border: '1px solid var(--border)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 6,
                    }}
                  >
                    <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                      {rel.eyebrow}
                    </span>
                    <span style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-1)' }}>
                      {rel.name}
                    </span>
                    <span style={{ fontSize: 13, color: 'var(--accent)', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4, marginTop: 4 }}>
                      Learn more <ArrowRight size={13} />
                    </span>
                  </Link>
                ))}
              </div>

              <div style={{ marginTop: 32 }}>
                <Link
                  href="/features"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13.5, color: 'var(--text-2)', textDecoration: 'none' }}
                >
                  <ArrowLeft size={14} /> View all MS-DEV features
                </Link>
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
