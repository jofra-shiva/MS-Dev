import type { Metadata } from 'next';

export const SITE_URL =
  process.env.NEXT_PUBLIC_APP_URL?.replace(/\/+$/, '') || 'https://msdev-eight.vercel.app';

export const SITE_NAME = 'MS-DEV';
export const DEFAULT_TITLE = 'MS-DEV – Software Project Management & Team Collaboration Platform';
export const DEFAULT_DESCRIPTION =
  'Manage software projects, developer tasks, team collaboration, GitHub activity, and client progress in one unified platform with MS-DEV.';

export interface PageMetadataOptions {
  title: string;
  description: string;
  path: string;
  keywords?: string[];
  noIndex?: boolean;
  type?: 'website' | 'article';
}

export function buildPageMetadata({
  title,
  description,
  path,
  keywords,
  noIndex = false,
  type = 'website',
}: PageMetadataOptions): Metadata {
  const canonicalPath = path.startsWith('/') ? path : `/${path}`;
  const fullUrl = canonicalPath === '/' ? SITE_URL : `${SITE_URL}${canonicalPath}`;

  return {
    title,
    description,
    ...(keywords?.length ? { keywords } : {}),
    alternates: {
      canonical: canonicalPath,
    },
    robots: noIndex
      ? {
          index: false,
          follow: false,
          nocache: true,
          googleBot: {
            index: false,
            follow: false,
            noimageindex: true,
          },
        }
      : {
          index: true,
          follow: true,
          googleBot: {
            index: true,
            follow: true,
            'max-image-preview': 'large',
            'max-snippet': -1,
            'max-video-preview': -1,
          },
        },
    openGraph: {
      title,
      description,
      url: fullUrl,
      siteName: SITE_NAME,
      type,
      locale: 'en_US',
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
    },
  };
}

export function buildOrganizationJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: SITE_NAME,
    url: SITE_URL,
    logo: `${SITE_URL}/logo.png`,
    description: DEFAULT_DESCRIPTION,
  };
}

export function buildWebSiteJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE_NAME,
    url: SITE_URL,
    description: DEFAULT_DESCRIPTION,
    inLanguage: 'en',
  };
}

export function buildSoftwareApplicationJsonLd(overrides?: {
  name?: string;
  description?: string;
  url?: string;
  operatingSystem?: string;
  featureList?: string[];
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: overrides?.name || SITE_NAME,
    applicationCategory: 'BusinessApplication',
    applicationSubCategory: 'Project Management Software',
    operatingSystem: overrides?.operatingSystem || 'Web, Android, VS Code',
    url: overrides?.url || SITE_URL,
    description: overrides?.description || DEFAULT_DESCRIPTION,
    ...(overrides?.featureList?.length ? { featureList: overrides.featureList } : {}),
  };
}

export function buildBreadcrumbJsonLd(items: Array<{ name: string; path: string }>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: item.path === '/' ? SITE_URL : `${SITE_URL}${item.path}`,
    })),
  };
}
