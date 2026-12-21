'use client';

import { useEffect, useState, use } from 'react';
import { subscribeToProject } from '@/lib/firebase/firestore';
import { useAuth } from '@/lib/hooks/useAuth';
import { Project } from '@/types';
import ProjectWorkspaceNav from '@/components/projects/ProjectWorkspaceNav';

export default function ProjectLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ projectId: string }> | { projectId: string };
}) {
  const resolvedParams = 'then' in params ? use(params) : params;
  const projectId = resolvedParams.projectId;

  const [project, setProject] = useState<Project | null>(null);
  const { user, accountMeta } = useAuth();

  useEffect(() => {
    return subscribeToProject(projectId, setProject);
  }, [projectId]);

  const userProjectRole = user && project?.members ? project.members[user.uid]?.role : null;
  const isFullAdmin =
    Boolean(accountMeta?.isSuperAdmin) ||
    Boolean(accountMeta?.isPlatformAdmin) ||
    userProjectRole === 'admin';
  const isManager = isFullAdmin || userProjectRole === 'task_assigner';
  const isDeveloper = isManager || userProjectRole === 'member';

  return (
    <div className="animate-fadeIn">
      <ProjectWorkspaceNav
        projectId={projectId}
        project={project}
        isFullAdmin={isFullAdmin}
        isManager={isManager}
        isDeveloper={isDeveloper}
      />

      {/* Page Content */}
      {children}
    </div>
  );
}
