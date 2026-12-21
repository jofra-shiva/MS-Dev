import type { Metadata } from 'next';
import LandingPage from '@/components/landing/LandingPage';

export const metadata: Metadata = {
  title: 'MSDev — Your Team. Your Projects. One Workspace.',
  description:
    'Bring your organisation, people, projects and client delivery together in one intelligent workspace. Manage work, collaborate with your team and deliver with confidence.',
  openGraph: {
    title: 'MSDev — Your Team. Your Projects. One Workspace.',
    description:
      'Organisation-first project and team management with AI task creation, GitHub commit verification, and secure client portals.',
    type: 'website',
  },
};

export default function RootPage() {
  return <LandingPage />;
}
