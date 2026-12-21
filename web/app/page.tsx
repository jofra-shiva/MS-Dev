import type { Metadata } from 'next';
import LandingPage from '@/components/landing/LandingPage';
import JsonLd from '@/components/seo/JsonLd';
import { FEATURE_PAGES } from '@/lib/featuresData';
import {
  buildPageMetadata,
  buildSoftwareApplicationJsonLd,
  DEFAULT_DESCRIPTION,
  DEFAULT_TITLE,
} from '@/lib/seo';

const baseHomeMeta = buildPageMetadata({
  title: DEFAULT_TITLE,
  description: DEFAULT_DESCRIPTION,
  path: '/',
  keywords: [
    'software project management software',
    'software development management tool',
    'developer task management',
    'team collaboration software',
    'client project management portal',
    'kanban project management',
    'github task integration',
    'ai task management',
  ],
});

export const metadata: Metadata = {
  ...baseHomeMeta,
  title: {
    absolute: DEFAULT_TITLE,
  },
};

export default function RootPage() {
  const softwareJsonLd = buildSoftwareApplicationJsonLd({
    featureList: FEATURE_PAGES.map((f) => f.name),
  });

  return (
    <>
      <JsonLd data={softwareJsonLd} />
      <LandingPage />
    </>
  );
}
