import { OverviewClient } from '@/features/overview/OverviewClient';
import { fetchInitialEvents, fetchInitialQueue } from '@/shared/api/server';

export const revalidate = 30;

export default async function HomePage() {
  const [initialData, initialEvents] = await Promise.all([
    fetchInitialQueue(30),
    fetchInitialEvents(1, 8, 30),
  ]);

  return <OverviewClient initialData={initialData} initialEvents={initialEvents} />;
}
