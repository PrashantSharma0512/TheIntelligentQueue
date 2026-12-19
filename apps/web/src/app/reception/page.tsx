import { ReceptionClient } from '@/features/reception/ReceptionClient';
import { fetchInitialQueue } from '@/shared/api/server';

export const dynamic = 'force-dynamic';

export default async function ReceptionPage() {
  const initialData = await fetchInitialQueue();
  return <ReceptionClient initialData={initialData} />;
}
