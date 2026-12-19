'use client';

import { useCallback, useEffect, useState } from 'react';
import { AlertOctagon, Activity, Clock, CheckCircle2 } from 'lucide-react';
import { api, type AnalyticsSummary, type LiveQueueState } from '@/shared/api/client';
import { useRealtimeQueue } from '@/shared/api/useRealtimeQueue';
import { SimulatorBar } from '@/features/simulator/SimulatorBar';

interface ManagerClientProps {
  initialQueue: LiveQueueState | null;
  initialSummary: AnalyticsSummary | null;
}

export function ManagerClient({ initialQueue, initialSummary }: ManagerClientProps) {
  const { data: queueData, refresh: refreshQueue } = useRealtimeQueue(initialQueue);
  const [summary, setSummary] = useState<AnalyticsSummary | null>(initialSummary);
  const [error, setError] = useState<string | null>(null);

  const loadSummary = useCallback(async () => {
    try {
      const s = await api.getAnalytics();
      setSummary(s);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load analytics');
    }
  }, []);

  useEffect(() => {
    if (initialSummary && queueData?.serverTime === initialQueue?.serverTime) {
      return;
    }
    loadSummary();
  }, [loadSummary, queueData?.serverTime, initialSummary, initialQueue?.serverTime]);

  function handleRefreshAll() {
    refreshQueue();
    loadSummary();
  }

  return (
    <div>
      <SimulatorBar onSimulated={handleRefreshAll} />

      <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Centre Manager — Bottleneck & Utilization View</h1>
          <p className="text-sm text-slate-600">
            Real-time visibility into why wait times grow, which stations are overloaded, and where idle capacity exists.
          </p>
        </div>

        {error && (
          <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm">
            {error}
          </div>
        )}

        {/* KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
            <div className="text-xs font-medium text-slate-500 uppercase">Waiting Visits</div>
            <div className="text-2xl font-bold text-slate-900 mt-1">{summary?.kpis.waitingVisits ?? '—'}</div>
          </div>
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
            <div className="text-xs font-medium text-slate-500 uppercase">In Progress</div>
            <div className="text-2xl font-bold text-indigo-600 mt-1">{summary?.kpis.inProgressVisits ?? '—'}</div>
          </div>
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
            <div className="text-xs font-medium text-slate-500 uppercase">Completed</div>
            <div className="text-2xl font-bold text-emerald-600 mt-1">{summary?.kpis.completedVisits ?? '—'}</div>
          </div>
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
            <div className="text-xs font-medium text-slate-500 uppercase flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" /> Avg Current Wait
            </div>
            <div className="text-2xl font-bold text-slate-900 mt-1">
              {summary ? `${summary.kpis.avgWaitMin}m` : '—'}
            </div>
          </div>
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
            <div className="text-xs font-medium text-slate-500 uppercase">Max Current Wait</div>
            <div className="text-2xl font-bold text-rose-600 mt-1">
              {summary ? `${summary.kpis.maxWaitMin}m` : '—'}
            </div>
          </div>
        </div>

        {/* Active Bottleneck Alerts */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
          <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2 mb-3">
            <AlertOctagon className="w-4 h-4 text-rose-600" /> Active Bottleneck Alerts
          </h2>
          {summary?.bottlenecks.length === 0 ? (
            <div className="flex items-center gap-2 text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 p-3 rounded-lg">
              <CheckCircle2 className="w-4 h-4" /> No critical bottlenecks detected right now.
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {summary?.bottlenecks.map((b) => (
                <div key={b.code} className="p-3.5 rounded-lg bg-rose-50 border border-rose-200">
                  <div className="font-semibold text-rose-900 text-sm">{b.name}</div>
                  <div className="text-xs text-rose-700 mt-1">
                    {b.queueDepth} waiting • Avg ETA ~{b.avgEtaMin}m
                    {b.downOrDelayedCount > 0 && ` • ${b.downOrDelayedCount} resource(s) down/delayed`}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Per-Test Capacity & Queue Table */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Activity className="w-4 h-4 text-indigo-600" /> Capacity vs. Demand by Test Type
            </h2>
            <div className="text-xs text-slate-500">
              Resources: {summary?.resourceCounts.available ?? 0} Available • {summary?.resourceCounts.busy ?? 0} Busy •{' '}
              {(summary?.resourceCounts.delayed ?? 0) + (summary?.resourceCounts.down ?? 0)} Delayed/Down
            </div>
          </div>

          {/* Mobile Card View */}
          <div className="md:hidden divide-y divide-slate-100">
            {summary?.byTestType.map((row) => (
              <div key={row.code} className="p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="font-medium text-sm text-slate-900">
                    {row.name} <span className="text-xs text-slate-400">({row.code})</span>
                  </div>
                  {row.isBottleneck ? (
                    <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-rose-100 text-rose-700 shrink-0">
                      Bottleneck
                    </span>
                  ) : row.queueDepth === 0 && row.availableCount > 0 ? (
                    <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-600 shrink-0">
                      Idle Capacity
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700 shrink-0">
                      Healthy
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs text-slate-600 pt-1">
                  <div>Queue: <strong className="text-slate-900">{row.queueDepth}</strong></div>
                  <div>Avg ETA: <strong className="text-slate-900">{row.avgEtaMin > 0 ? `~${row.avgEtaMin}m` : '0m'}</strong></div>
                  <div>Avail: <strong className="text-emerald-700">{row.availableCount}</strong> / Busy: <strong className="text-indigo-700">{row.busyCount}</strong></div>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-2.5 px-4">Test / Service</th>
                  <th className="py-2.5 px-4">Queue Depth</th>
                  <th className="py-2.5 px-4">Avg ETA</th>
                  <th className="py-2.5 px-4">Available</th>
                  <th className="py-2.5 px-4">Busy</th>
                  <th className="py-2.5 px-4">Down / Delayed</th>
                  <th className="py-2.5 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {summary?.byTestType.map((row) => (
                  <tr key={row.code} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-medium text-slate-900">
                      {row.name} <span className="text-xs text-slate-400">({row.code})</span>
                    </td>
                    <td className="py-3 px-4 font-semibold">{row.queueDepth}</td>
                    <td className="py-3 px-4">{row.avgEtaMin > 0 ? `~${row.avgEtaMin}m` : '0m'}</td>
                    <td className="py-3 px-4 text-emerald-700 font-medium">{row.availableCount}</td>
                    <td className="py-3 px-4 text-indigo-700 font-medium">{row.busyCount}</td>
                    <td className="py-3 px-4 text-rose-700 font-medium">{row.downOrDelayedCount}</td>
                    <td className="py-3 px-4">
                      {row.isBottleneck ? (
                        <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-rose-100 text-rose-700">
                          Bottleneck
                        </span>
                      ) : row.queueDepth === 0 && row.availableCount > 0 ? (
                        <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-600">
                          Idle Capacity
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700">
                          Healthy
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

