import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/seo';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/features', '/features/', '/download', '/privacy', '/terms'],
        disallow: [
          '/api/',
          '/dashboard',
          '/projects',
          '/projects/',
          '/organisations',
          '/organisations/',
          '/super-admin',
          '/super-admin/',
          '/clients',
          '/clients/',
          '/client-portal',
          '/client-portal/',
          '/messages',
          '/notifications',
          '/profile',
          '/settings',
          '/onboarding',
          '/account-disabled',
          '/login',
          '/register',
        ],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
