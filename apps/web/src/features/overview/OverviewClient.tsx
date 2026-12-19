'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ClipboardList, Monitor, BarChart3, Wifi, WifiOff } from 'lucide-react';
import {
  api,
  type LiveQueueState,
  type PaginatedResponse,
  type QueueEvent,
} from '@/shared/api/client';
import { useRealtimeQueue } from '@/shared/api/useRealtimeQueue';
import { Pagination } from '@/shared/ui/Pagination';
import { SimulatorBar } from '@/features/simulator/SimulatorBar';

interface OverviewClientProps {
  initialData: LiveQueueState | null;
  initialEvents: PaginatedResponse<QueueEvent> | null;
}

export function OverviewClient({ initialData, initialEvents }: OverviewClientProps) {
  const { data, loading, error, connected, refresh } = useRealtimeQueue(initialData);
  const [eventsPage, setEventsPage] = useState(1);
  const [eventsData, setEventsData] = useState<PaginatedResponse<QueueEvent> | null>(initialEvents);

  const loadEvents = useCallback(async (pageNum: number) => {
    try {
      const res = await api.getQueueEvents(pageNum, 8);
      setEventsData(res);
    } catch {
      // handled by main error banner if API is offline
    }
  }, []);

  useEffect(() => {
    if (eventsPage === 1 && initialEvents && data?.serverTime === initialData?.serverTime) {
      return;
    }
    loadEvents(eventsPage);
  }, [loadEvents, eventsPage, data?.serverTime, initialEvents, initialData?.serverTime]);

  const doctorCount = data?.resources.filter((r) => r.kind === 'DOCTOR').length ?? 0;
  const stationCount = data?.resources.filter((r) => r.kind === 'STATION').length ?? 0;
  const testTypeCount = data?.testTypes.length ?? 0;

  return (
    <div>
      <SimulatorBar onSimulated={refresh} />

      <div className="max-w-7xl mx-auto px-4 py-8 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Diagnostic Centre Operations</h1>
            <p className="text-slate-600 text-sm mt-1">
              {loading
                ? 'Loading live diagnostic centre resources from database...'
                : `Fair, transparent, and predictable queue orchestration across ${doctorCount} doctors, ${stationCount} diagnostic stations, and ${testTypeCount} test types.`}
            </p>
          </div>
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium bg-white border border-slate-200 self-start">
            {connected ? (
              <>
                <Wifi className="w-3.5 h-3.5 text-emerald-600" />
                <span className="text-emerald-700">Live WebSocket Sync</span>
              </>
            ) : (
              <>
                <WifiOff className="w-3.5 h-3.5 text-amber-600" />
                <span className="text-amber-700">Polling Mode</span>
              </>
            )}
          </div>
        </div>

        {error && (
          <div className="p-4 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm">
            Could not reach API server ({error}). Make sure the backend is running on port 4000.
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
            <div className="text-xs font-medium text-slate-500 uppercase">Waiting Steps</div>
            <div className="text-3xl font-bold text-slate-900 mt-1">
              {loading ? '—' : data?.readyQueue.length ?? 0}
            </div>
          </div>
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
            <div className="text-xs font-medium text-slate-500 uppercase">In Progress</div>
            <div className="text-3xl font-bold text-indigo-600 mt-1">
              {loading ? '—' : data?.inProgress.length ?? 0}
            </div>
          </div>
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
            <div className="text-xs font-medium text-slate-500 uppercase">Blocked (Multi-Step)</div>
            <div className="text-3xl font-bold text-amber-600 mt-1">
              {loading ? '—' : data?.blocked.length ?? 0}
            </div>
          </div>
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
            <div className="text-xs font-medium text-slate-500 uppercase">Resources Down / Delayed</div>
            <div className="text-3xl font-bold text-rose-600 mt-1">
              {loading
                ? '—'
                : data?.resources.filter((r) => r.status === 'DOWN' || r.status === 'DELAYED').length ?? 0}
            </div>
          </div>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          <Link
            href="/reception"
            className="group bg-white p-6 rounded-xl border border-slate-200 shadow-sm hover:border-indigo-300 hover:shadow-md transition flex flex-col justify-between"
          >
            <div>
              <div className="w-10 h-10 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center mb-4">
                <ClipboardList className="w-5 h-5" />
              </div>
              <h2 className="text-lg font-semibold text-slate-900">Reception & Ops Console</h2>
              <p className="text-sm text-slate-600 mt-1">
                Check in appointments or walk-ins, build multi-test journeys, call next patient, and handle overrides or delays.
              </p>
            </div>
            <div className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-indigo-600 group-hover:gap-2.5 transition-all">
              Open Console <ArrowRight className="w-4 h-4" />
            </div>
          </Link>

          <Link
            href="/board"
            className="group bg-white p-6 rounded-xl border border-slate-200 shadow-sm hover:border-emerald-300 hover:shadow-md transition flex flex-col justify-between"
          >
            <div>
              <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center mb-4">
                <Monitor className="w-5 h-5" />
              </div>
              <h2 className="text-lg font-semibold text-slate-900">Patient Waiting Board</h2>
              <p className="text-sm text-slate-600 mt-1">
                Live waiting-room display showing Now Serving, transparent ETA per token, and next-step guidance.
              </p>
            </div>
            <div className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-emerald-600 group-hover:gap-2.5 transition-all">
              Open Board <ArrowRight className="w-4 h-4" />
            </div>
          </Link>

          <Link
            href="/manager"
            className="group bg-white p-6 rounded-xl border border-slate-200 shadow-sm hover:border-amber-300 hover:shadow-md transition flex flex-col justify-between"
          >
            <div>
              <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center mb-4">
                <BarChart3 className="w-5 h-5" />
              </div>
              <h2 className="text-lg font-semibold text-slate-900">Manager Bottleneck View</h2>
              <p className="text-sm text-slate-600 mt-1">
                Identify where queues are backing up, inspect idle vs. busy resources, and monitor live operational events.
              </p>
            </div>
            <div className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-amber-600 group-hover:gap-2.5 transition-all">
              Open Analytics <ArrowRight className="w-4 h-4" />
            </div>
          </Link>
        </div>

        {/* Live Paginated Event Feed */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
          <h3 className="text-sm font-semibold text-slate-900 uppercase tracking-wider mb-3">
            Recent Operational Events
          </h3>
          <div className="divide-y divide-slate-100">
            {(eventsData?.items ?? data?.events ?? []).map((ev) => (
              <div
                key={ev.id}
                className="py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 sm:gap-4 text-sm"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 text-slate-700 shrink-0">
                    {ev.eventType}
                  </span>
                  <span className="text-slate-700 break-words">{ev.message}</span>
                </div>
                <span
                  suppressHydrationWarning
                  className="text-xs text-slate-400 whitespace-nowrap self-end sm:self-auto"
                >
                  {new Date(ev.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            ))}
          </div>
          {eventsData && (
            <Pagination
              page={eventsData.pagination.page}
              totalPages={eventsData.pagination.totalPages}
              totalItems={eventsData.pagination.total}
              pageSize={eventsData.pagination.limit}
              onPageChange={setEventsPage}
            />
          )}
        </div>
      </div>
    </div>
  );
}

