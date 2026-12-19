import type { Metadata } from 'next';
import LandingPage from '@/components/landing/LandingPage';

export const metadata: Metadata = {
  title: 'MSDev — Manage Projects Smarter. Build Faster. Deliver Better.',
  description:
    'MSDev brings project management, team collaboration, AI-powered task creation, GitHub commit verification, automated email notifications, and read-only client progress tracking together in one platform.',
  openGraph: {
    title: 'MSDev — Manage Projects Smarter. Build Faster. Deliver Better.',
    description:
      'Unified project management, AI task intelligence, GitHub verification, automated notifications, and admin-controlled client portals.',
    type: 'website',
  },
};

export default function RootPage() {
  return <LandingPage />;
}
