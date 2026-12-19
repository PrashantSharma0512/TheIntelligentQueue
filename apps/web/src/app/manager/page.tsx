import { ManagerClient } from '@/features/manager/ManagerClient';
import { fetchInitialAnalytics, fetchInitialQueue } from '@/shared/api/server';

export const revalidate = 15;

export default async function ManagerPage() {
  const [initialQueue, initialSummary] = await Promise.all([
    fetchInitialQueue(15),
    fetchInitialAnalytics(15),
  ]);

  return <ManagerClient initialQueue={initialQueue} initialSummary={initialSummary} />;
}
