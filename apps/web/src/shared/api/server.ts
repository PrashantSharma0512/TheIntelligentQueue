import type {
  AnalyticsSummary,
  LiveQueueState,
  PaginatedResponse,
  QueueEvent,
} from './client';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

async function serverFetch<T>(path: string, revalidateSeconds?: number): Promise<T | null> {
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      ...(revalidateSeconds !== undefined
        ? { next: { revalidate: revalidateSeconds } }
        : { cache: 'no-store' }),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export function fetchInitialQueue(revalidateSeconds?: number) {
  return serverFetch<LiveQueueState>('/api/queue', revalidateSeconds);
}

export function fetchInitialEvents(page = 1, limit = 8, revalidateSeconds?: number) {
  return serverFetch<PaginatedResponse<QueueEvent>>(
    `/api/queue/events?page=${page}&limit=${limit}`,
    revalidateSeconds,
  );
}

export function fetchInitialAnalytics(revalidateSeconds?: number) {
  return serverFetch<AnalyticsSummary>('/api/analytics/summary', revalidateSeconds);
}

