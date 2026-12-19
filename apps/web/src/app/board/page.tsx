import { BoardClient } from '@/features/board/BoardClient';
import { fetchInitialQueue } from '@/shared/api/server';

export const dynamic = 'force-dynamic';

export default async function WaitingBoardPage() {
  const initialData = await fetchInitialQueue();
  return <BoardClient initialData={initialData} />;
}
