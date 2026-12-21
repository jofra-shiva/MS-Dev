import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/seo';
import { FEATURE_PAGES } from '@/lib/featuresData';

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();

  const staticPublicRoutes: MetadataRoute.Sitemap = [
    {
      url: SITE_URL,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 1,
    },
    {
      url: `${SITE_URL}/features`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/download`,
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    {
      url: `${SITE_URL}/privacy`,
      lastModified: now,
      changeFrequency: 'yearly',
      priority: 0.3,
    },
    {
      url: `${SITE_URL}/terms`,
      lastModified: now,
      changeFrequency: 'yearly',
      priority: 0.3,
    },
  ];

  const featureRoutes: MetadataRoute.Sitemap = FEATURE_PAGES.map((feature) => ({
    url: `${SITE_URL}/features/${feature.slug}`,
    lastModified: now,
    changeFrequency: 'monthly',
    priority: 0.85,
  }));

  return [...staticPublicRoutes, ...featureRoutes];
}
