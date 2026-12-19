'use client';

import { useEffect, useState } from 'react';
import { Clock, CheckCircle2, ArrowRight, AlertCircle } from 'lucide-react';
import type { LiveQueueState } from '@/shared/api/client';
import { useRealtimeQueue } from '@/shared/api/useRealtimeQueue';
import { Pagination } from '@/shared/ui/Pagination';
import { SimulatorBar } from '@/features/simulator/SimulatorBar';

const BOARD_PAGE_SIZE = 10;

export function BoardClient({ initialData }: { initialData: LiveQueueState | null }) {
  const { data, loading, refresh } = useRealtimeQueue(initialData);
  const [page, setPage] = useState(1);

  const readyQueue = data?.readyQueue ?? [];
  const totalPages = Math.max(1, Math.ceil(readyQueue.length / BOARD_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedQueue = readyQueue.slice(
    (safePage - 1) * BOARD_PAGE_SIZE,
    safePage * BOARD_PAGE_SIZE,
  );

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  return (
    <div>
      <SimulatorBar onSimulated={refresh} />

      <div className="max-w-7xl mx-auto px-4 py-6 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Patient Waiting Room Display</h1>
            <p className="text-sm text-slate-600">
              Live room assignments, transparent estimated wait times, and multi-test step guidance.
            </p>
          </div>
          {data?.serverTime && (
            <div
              suppressHydrationWarning
              className="text-xs text-slate-500 bg-white px-3 py-1.5 rounded-lg border border-slate-200"
            >
              Last updated: {new Date(data.serverTime).toLocaleTimeString()}
            </div>
          )}
        </div>

        {/* Now Serving */}
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-emerald-700">
            Now Serving
          </h2>
          {loading ? (
            <p className="text-sm text-slate-500">Loading board...</p>
          ) : data?.inProgress.length === 0 ? (
            <div className="bg-white p-6 rounded-xl border border-slate-200 text-sm text-slate-500">
              No patients currently in a room. Reception will call the next token shortly.
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {data?.inProgress.map((step) => (
                <div
                  key={step.id}
                  className="bg-emerald-900 text-white rounded-xl p-5 shadow-md flex items-center justify-between"
                >
                  <div>
                    <div className="text-xs uppercase tracking-wider text-emerald-300 font-semibold">
                      Token
                    </div>
                    <div className="text-3xl font-bold font-mono mt-0.5">
                      {step.visit.tokenNumber}
                    </div>
                    <div className="text-sm text-emerald-100 mt-1">{step.testType.name}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-emerald-300 uppercase font-semibold">Proceed To</div>
                    <div className="text-base font-semibold mt-0.5">
                      {step.assignedResource?.name ?? 'Assigned Room'}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Up Next & Estimated Wait Times */}
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-600">
            Up Next — Estimated Wait & Multi-Step Journey
          </h2>
          {/* Mobile Card View */}
          <div className="sm:hidden space-y-3">
            {paginatedQueue.map((step) => (
              <div key={step.id} className="bg-white rounded-xl border border-slate-200 p-4 space-y-2.5 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-base font-bold text-slate-900">
                      {step.visit.tokenNumber}
                    </span>
                    {step.visit.urgency === 'URGENT' && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700">
                        PRIORITY
                      </span>
                    )}
                  </div>
                  <span className="inline-flex items-center gap-1 text-sm font-semibold text-slate-900">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    {step.estimatedWaitMin === 0 ? (
                      <span className="text-emerald-600">Next Available</span>
                    ) : (
                      `~${step.estimatedWaitMin} min`
                    )}
                  </span>
                </div>
                <div className="text-sm font-medium text-slate-800">{step.testType.name}</div>
                <div className="flex flex-wrap items-center gap-1.5 text-xs pt-1">
                  {step.visit.steps.map((vs, idx) => (
                    <span key={vs.id} className="inline-flex items-center gap-1">
                      <span
                        className={`px-2 py-0.5 rounded-full font-medium inline-flex items-center gap-1 ${
                          vs.status === 'COMPLETED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : vs.status === 'READY'
                              ? 'bg-indigo-100 text-indigo-800'
                              : vs.status === 'IN_PROGRESS'
                                ? 'bg-sky-100 text-sky-800'
                                : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {vs.status === 'COMPLETED' && <CheckCircle2 className="w-3 h-3" />}
                        {vs.testType.code}
                      </span>
                      {idx < step.visit.steps.length - 1 && (
                        <ArrowRight className="w-3 h-3 text-slate-400" />
                      )}
                    </span>
                  ))}
                </div>
              </div>
            ))}
            {data?.readyQueue.length === 0 && (
              <div className="bg-white rounded-xl border border-slate-200 p-6 text-center text-sm text-slate-500">
                Queue is clear.
              </div>
            )}
          </div>

          {/* Desktop Table */}
          <div className="hidden sm:block bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-3 px-4">Token</th>
                  <th className="py-3 px-4">Current Step</th>
                  <th className="py-3 px-4">Journey Progress</th>
                  <th className="py-3 px-4 text-right">Estimated Wait</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedQueue.map((step) => (
                  <tr key={step.id} className="hover:bg-slate-50">
                    <td className="py-3.5 px-4">
                      <span className="font-mono text-base font-bold text-slate-900">
                        {step.visit.tokenNumber}
                      </span>
                      {step.visit.urgency === 'URGENT' && (
                        <span className="ml-2 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700">
                          PRIORITY
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 font-medium text-slate-800">
                      {step.testType.name}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        {step.visit.steps.map((vs, idx) => (
                          <span key={vs.id} className="inline-flex items-center gap-1">
                            <span
                              className={`px-2 py-0.5 rounded-full font-medium inline-flex items-center gap-1 ${
                                vs.status === 'COMPLETED'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : vs.status === 'READY'
                                    ? 'bg-indigo-100 text-indigo-800'
                                    : vs.status === 'IN_PROGRESS'
                                      ? 'bg-sky-100 text-sky-800'
                                      : 'bg-slate-100 text-slate-500'
                              }`}
                            >
                              {vs.status === 'COMPLETED' && <CheckCircle2 className="w-3 h-3" />}
                              {vs.testType.code}
                            </span>
                            {idx < step.visit.steps.length - 1 && (
                              <ArrowRight className="w-3 h-3 text-slate-400" />
                            )}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                        <Clock className="w-4 h-4 text-slate-400" />
                        {step.estimatedWaitMin === 0 ? (
                          <span className="text-emerald-600">Next Available</span>
                        ) : (
                          `~${step.estimatedWaitMin} min`
                        )}
                      </span>
                    </td>
                  </tr>
                ))}
                {data?.readyQueue.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-slate-500">
                      Queue is clear.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {readyQueue.length > BOARD_PAGE_SIZE && (
            <div className="bg-white rounded-xl border border-slate-200 px-4 pb-3">
              <Pagination
                page={safePage}
                totalPages={totalPages}
                totalItems={readyQueue.length}
                pageSize={BOARD_PAGE_SIZE}
                onPageChange={setPage}
              />
            </div>
          )}
        </section>

        {/* Active Service Alerts (Delays / Outages) */}
        {data && data.resources.some((r) => r.status === 'DOWN' || r.status === 'DELAYED') && (
          <section className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-2">
            <div className="flex items-center gap-2 text-amber-900 font-semibold text-sm">
              <AlertCircle className="w-4 h-4" /> Operational Notices
            </div>
            <ul className="text-xs text-amber-800 space-y-1">
              {data.resources
                .filter((r) => r.status === 'DOWN' || r.status === 'DELAYED')
                .map((r) => (
                  <li key={r.id}>
                    <strong>{r.name}</strong> is currently <strong>{r.status}</strong>
                    {r.statusReason ? ` (${r.statusReason})` : ''}. Patients are automatically routed to alternate rooms where available.
                  </li>
                ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}

