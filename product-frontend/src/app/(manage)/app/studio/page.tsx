import { redirect } from 'next/navigation';

/** Old entry point: projects moved to /app/studio/<id>, new videos to /app/studio/nuevo. */
export default async function StudioIndexRoute({
  searchParams,
}: {
  searchParams: Promise<{ projectId?: string }>;
}) {
  const { projectId } = await searchParams;
  redirect(projectId ? `/app/studio/${encodeURIComponent(projectId)}` : '/app/studio/nuevo');
}
