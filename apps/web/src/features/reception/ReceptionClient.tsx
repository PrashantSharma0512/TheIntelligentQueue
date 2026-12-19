'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Play,
  CheckCircle2,
  AlertTriangle,
  ArrowUpCircle,
  UserX,
  Plus,
  Wrench,
  Search,
  RotateCcw,
} from 'lucide-react';
import { api, type LiveQueueState, type Resource, type VisitSummary } from '@/shared/api/client';
import { useRealtimeQueue } from '@/shared/api/useRealtimeQueue';
import { Pagination } from '@/shared/ui/Pagination';
import { SimulatorBar } from '@/features/simulator/SimulatorBar';

const QUEUE_PAGE_SIZE = 8;

export function ReceptionClient({ initialData }: { initialData: LiveQueueState | null }) {
  const { data, loading, refresh } = useRealtimeQueue(initialData);

  // Check-in form state
  const [patientName, setPatientName] = useState('');
  const [patientAge, setPatientAge] = useState('35');
  const [visitType, setVisitType] = useState<'WALK_IN' | 'APPOINTMENT'>('WALK_IN');
  const [urgency, setUrgency] = useState<'ROUTINE' | 'URGENT'>('ROUTINE');
  const [selectedTests, setSelectedTests] = useState<string[]>([]);
  const [finalDepends, setFinalDepends] = useState(true);

  useEffect(() => {
    if (selectedTests.length === 0 && data?.testTypes?.length) {
      setSelectedTests([data.testTypes[0].code]);
    }
  }, [data?.testTypes, selectedTests.length]);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Queue search, filter & pagination
  const [searchQuery, setSearchQuery] = useState('');
  const [testFilter, setTestFilter] = useState('ALL');
  const [queuePage, setQueuePage] = useState(1);
  const [noShowVisits, setNoShowVisits] = useState<VisitSummary[]>([]);

  const loadNoShows = useCallback(async () => {
    try {
      const res = await api.getVisits({ status: 'NO_SHOW', page: 1, limit: 10 });
      setNoShowVisits(res.items);
    } catch {
      // handled gracefully
    }
  }, []);

  useEffect(() => {
    loadNoShows();
  }, [loadNoShows, data?.serverTime]);

  const filteredQueue = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (data?.readyQueue ?? []).filter((step) => {
      const matchesTest = testFilter === 'ALL' || step.testType.code === testFilter;
      const matchesSearch =
        !q ||
        step.visit.tokenNumber.toLowerCase().includes(q) ||
        step.visit.patientName.toLowerCase().includes(q);
      return matchesTest && matchesSearch;
    });
  }, [data?.readyQueue, searchQuery, testFilter]);

  const totalQueuePages = Math.max(1, Math.ceil(filteredQueue.length / QUEUE_PAGE_SIZE));
  const safeQueuePage = Math.min(queuePage, totalQueuePages);
  const paginatedQueue = filteredQueue.slice(
    (safeQueuePage - 1) * QUEUE_PAGE_SIZE,
    safeQueuePage * QUEUE_PAGE_SIZE,
  );

  useEffect(() => {
    setQueuePage(1);
  }, [searchQuery, testFilter]);

  function showFeedback(msg: string) {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 3500);
  }

  function toggleTest(code: string) {
    setSelectedTests((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code],
    );
  }

  async function handleCheckIn(e: React.FormEvent) {
    e.preventDefault();
    if (!patientName.trim() || selectedTests.length === 0) return;
    setSubmitting(true);
    try {
      await api.createVisit({
        patientName: patientName.trim(),
        patientAge: Number(patientAge) || 30,
        visitType,
        urgency,
        scheduledAt: visitType === 'APPOINTMENT' ? new Date(Date.now() + 5 * 60_000).toISOString() : null,
        testCodes: selectedTests,
        finalStepDependsOnPrevious: finalDepends,
      });
      setPatientName('');
      setSelectedTests(data?.testTypes?.[0] ? [data.testTypes[0].code] : []);
      setUrgency('ROUTINE');
      showFeedback('Patient checked in and queued.');
      refresh();
    } catch (err) {
      showFeedback(err instanceof Error ? err.message : 'Check-in failed');
    } finally {
      setSubmitting(false);
    }
  }

  async function runAction(action: () => Promise<unknown>, successMessage?: string) {
    try {
      await action();
      if (successMessage) showFeedback(successMessage);
      refresh();
    } catch (err) {
      showFeedback(err instanceof Error ? err.message : 'Action failed');
    }
  }

  function handleAssignNext(resourceId: string) {
    return runAction(() => api.assignNext(resourceId), 'Assigned next highest-priority compatible patient.');
  }

  function handleCompleteStep(stepId: string) {
    return runAction(() => api.completeStep(stepId), 'Step completed; dependent steps unlocked.');
  }

  function handleToggleUrgent(visitId: string, current: 'ROUTINE' | 'URGENT') {
    const next = current === 'URGENT' ? 'ROUTINE' : 'URGENT';
    return runAction(
      () =>
        api.overrideVisit(visitId, {
          urgency: next,
          reason: next === 'URGENT' ? 'Staff-verified urgent escalation' : 'Returned to routine',
        }),
      next === 'URGENT' ? 'Marked patient URGENT.' : 'Returned patient to ROUTINE.',
    );
  }

  function handleBoost(visitId: string, currentBoost: number) {
    return runAction(
      () =>
        api.overrideVisit(visitId, {
          manualPriorityBoost: currentBoost + 30,
          reason: 'Receptionist priority boost (+30)',
        }),
      'Applied +30 priority boost.',
    );
  }

  function handleNoShow(visitId: string) {
    return runAction(() => api.updateVisitStatus(visitId, 'MARK_NO_SHOW'), 'Marked no-show / skipped.');
  }

  function handleMarkReturned(visitId: string) {
    return runAction(
      () => api.updateVisitStatus(visitId, 'MARK_RETURNED'),
      'Patient returned and rejoined queue with wait credit preserved.',
    );
  }

  function handleToggleResource(resource: Resource) {
    const nextStatus = resource.status === 'DOWN' || resource.status === 'DELAYED' ? 'AVAILABLE' : 'DOWN';
    return runAction(
      () =>
        api.updateResourceStatus(resource.id, {
          status: nextStatus,
          durationMin: nextStatus === 'DOWN' ? 60 : undefined,
          reason: nextStatus === 'DOWN' ? 'Manual maintenance hold' : undefined,
        }),
      `${resource.name} marked ${nextStatus}.`,
    );
  }

  return (
    <div>
      <SimulatorBar onSimulated={refresh} />

      <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Reception & Operations Console</h1>
            <p className="text-sm text-slate-600">
              Manage check-ins, fair priority scoring, multi-step dependencies, and live room assignments.
            </p>
          </div>
          {feedback && (
            <div className="px-3 py-1.5 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-800 text-sm font-medium self-start sm:self-auto">
              {feedback}
            </div>
          )}
        </div>

        <div className="grid lg:grid-cols-12 gap-6">
          {/* Left Column: Sticky Check-in Sidebar */}
          <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200 shadow-sm p-5 self-start lg:sticky lg:top-[7.25rem] lg:max-h-[calc(100vh-8.5rem)] lg:overflow-y-auto">
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2 mb-4">
              <Plus className="w-4 h-4 text-indigo-600" /> Quick Check-In
            </h2>

            <form onSubmit={handleCheckIn} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-600 mb-1">Patient Name (Fictional)</label>
                  <input
                    required
                    value={patientName}
                    onChange={(e) => setPatientName(e.target.value)}
                    placeholder="e.g. Priya Deshmukh"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Age</label>
                  <input
                    type="number"
                    min={0}
                    max={120}
                    value={patientAge}
                    onChange={(e) => setPatientAge(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Visit Type</label>
                  <select
                    value={visitType}
                    onChange={(e) => setVisitType(e.target.value as 'WALK_IN' | 'APPOINTMENT')}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    <option value="WALK_IN">Walk-In</option>
                    <option value="APPOINTMENT">Appointment (On-Time)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Staff Urgency</label>
                  <select
                    value={urgency}
                    onChange={(e) => setUrgency(e.target.value as 'ROUTINE' | 'URGENT')}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                  >
                    <option value="ROUTINE">Routine</option>
                    <option value="URGENT">Urgent (Clinical Staff)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  Required Tests / Consultations ({selectedTests.length} selected)
                </label>
                <div className="grid grid-cols-2 gap-1.5 max-h-44 overflow-y-auto p-1">
                  {data?.testTypes.map((tt) => {
                    const active = selectedTests.includes(tt.code);
                    return (
                      <button
                        type="button"
                        key={tt.code}
                        onClick={() => toggleTest(tt.code)}
                        className={`text-left px-2.5 py-1.5 rounded-md text-xs border transition ${
                          active
                            ? 'bg-indigo-50 border-indigo-400 text-indigo-800 font-medium'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {tt.code} ({tt.avgDurationMin}m)
                      </button>
                    );
                  })}
                </div>
              </div>

              {selectedTests.length > 1 && (
                <label className="flex items-start gap-2 text-xs text-slate-700 bg-amber-50 border border-amber-200 p-2.5 rounded-lg">
                  <input
                    type="checkbox"
                    checked={finalDepends}
                    onChange={(e) => setFinalDepends(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    Final step (<strong>{selectedTests[selectedTests.length - 1]}</strong>) waits until earlier tests finish.
                  </span>
                </label>
              )}

              <button
                type="submit"
                disabled={submitting || selectedTests.length === 0}
                className="w-full py-2.5 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50 transition"
              >
                {submitting ? 'Checking In...' : 'Check In & Queue Patient'}
              </button>
            </form>
          </div>

          {/* Right Column: Live Priority Queue */}
          <div className="lg:col-span-8 space-y-6">
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3">
                <h2 className="text-base font-semibold text-slate-900">
                  Prioritized Ready Queue ({filteredQueue.length})
                </h2>
                <span className="text-xs text-slate-500">
                  Score = Urgency + Adherence + Aging (1.5/min) + Multi-Step
                </span>
              </div>

              {/* Search & Test Filter */}
              <div className="flex flex-col sm:flex-row gap-2 mb-4">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search token or patient name..."
                    className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <select
                  value={testFilter}
                  onChange={(e) => setTestFilter(e.target.value)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm bg-white"
                >
                  <option value="ALL">All Tests</option>
                  {data?.testTypes.map((tt) => (
                    <option key={tt.code} value={tt.code}>
                      {tt.code} — {tt.name}
                    </option>
                  ))}
                </select>
              </div>

              {loading ? (
                <p className="text-sm text-slate-500">Loading queue...</p>
              ) : (
                <>
                  {/* Mobile Card List */}
                  <div className="md:hidden space-y-3">
                    {paginatedQueue.map((step) => (
                      <div key={step.id} className="p-3.5 rounded-lg border border-slate-200 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-slate-900">{step.visit.tokenNumber}</span>
                              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 text-xs font-medium">
                                {step.testType.code}
                              </span>
                              {step.visit.urgency === 'URGENT' && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-700">
                                  URGENT
                                </span>
                              )}
                            </div>
                            <div className="font-medium text-sm text-slate-900 mt-1">{step.visit.patientName}</div>
                            <div className="text-xs text-slate-500">
                              {step.visit.visitType === 'APPOINTMENT' ? 'Appointment' : 'Walk-in'} • Waited{' '}
                              {step.scoreBreakdown?.waitMinutes ?? 0}m
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="text-sm font-semibold text-slate-900">
                              {step.estimatedWaitMin === 0 ? (
                                <span className="text-emerald-600">Now</span>
                              ) : (
                                `~${step.estimatedWaitMin}m`
                              )}
                            </div>
                            <div className="text-xs font-semibold text-indigo-700">
                              Score {step.scoreBreakdown?.score ?? step.priorityScore}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                          <span className="text-[11px] text-slate-500">
                            {step.scoreBreakdown?.adherenceLabel} (+{step.scoreBreakdown?.agingWeight} age)
                          </span>
                          <div className="inline-flex items-center gap-1">
                            <button
                              title="Toggle Staff Urgent"
                              onClick={() => handleToggleUrgent(step.visitId, step.visit.urgency)}
                              className="p-1.5 rounded bg-rose-50 text-rose-600"
                            >
                              <AlertTriangle className="w-4 h-4" />
                            </button>
                            <button
                              title="Boost Priority (+30)"
                              onClick={() => handleBoost(step.visitId, step.visit.manualPriorityBoost)}
                              className="p-1.5 rounded bg-indigo-50 text-indigo-600"
                            >
                              <ArrowUpCircle className="w-4 h-4" />
                            </button>
                            <button
                              title="Mark No-Show"
                              onClick={() => handleNoShow(step.visitId)}
                              className="p-1.5 rounded bg-slate-100 text-slate-600"
                            >
                              <UserX className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                    {filteredQueue.length === 0 && (
                      <p className="py-6 text-center text-sm text-slate-500">
                        No matching patients in the ready queue.
                      </p>
                    )}
                  </div>

                  {/* Desktop Table */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="text-xs text-slate-500 uppercase bg-slate-50 border-y border-slate-200">
                        <tr>
                          <th className="py-2.5 px-3">Token</th>
                          <th className="py-2.5 px-3">Patient</th>
                          <th className="py-2.5 px-3">Test</th>
                          <th className="py-2.5 px-3">Score & Fairness</th>
                          <th className="py-2.5 px-3">ETA</th>
                          <th className="py-2.5 px-3 text-right">Controls</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {paginatedQueue.map((step) => (
                          <tr key={step.id} className="hover:bg-slate-50/80">
                            <td className="py-2.5 px-3 font-mono font-semibold text-slate-900">
                              {step.visit.tokenNumber}
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="font-medium text-slate-900 flex items-center gap-1.5">
                                {step.visit.patientName}
                                {step.visit.urgency === 'URGENT' && (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-700">
                                    URGENT
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-slate-500">
                                {step.visit.visitType === 'APPOINTMENT' ? 'Appointment' : 'Walk-in'} • Waited{' '}
                                {step.scoreBreakdown?.waitMinutes ?? 0}m
                              </div>
                            </td>
                            <td className="py-2.5 px-3">
                              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 text-xs font-medium">
                                {step.testType.code}
                              </span>
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="font-semibold text-indigo-700">
                                {step.scoreBreakdown?.score ?? step.priorityScore}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {step.scoreBreakdown?.adherenceLabel} (+{step.scoreBreakdown?.agingWeight} age)
                              </div>
                            </td>
                            <td className="py-2.5 px-3 font-medium text-slate-700">
                              {step.estimatedWaitMin === 0 ? (
                                <span className="text-emerald-600 font-semibold">Now</span>
                              ) : (
                                `~${step.estimatedWaitMin}m`
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  title="Toggle Staff Urgent"
                                  onClick={() => handleToggleUrgent(step.visitId, step.visit.urgency)}
                                  className="p-1.5 rounded hover:bg-rose-50 text-rose-600"
                                >
                                  <AlertTriangle className="w-4 h-4" />
                                </button>
                                <button
                                  title="Boost Priority (+30)"
                                  onClick={() => handleBoost(step.visitId, step.visit.manualPriorityBoost)}
                                  className="p-1.5 rounded hover:bg-indigo-50 text-indigo-600"
                                >
                                  <ArrowUpCircle className="w-4 h-4" />
                                </button>
                                <button
                                  title="Mark No-Show"
                                  onClick={() => handleNoShow(step.visitId)}
                                  className="p-1.5 rounded hover:bg-slate-100 text-slate-500"
                                >
                                  <UserX className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                        {filteredQueue.length === 0 && (
                          <tr>
                            <td colSpan={6} className="py-6 text-center text-slate-500">
                              No matching patients in the ready queue.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                  <Pagination
                    page={safeQueuePage}
                    totalPages={totalQueuePages}
                    totalItems={filteredQueue.length}
                    pageSize={QUEUE_PAGE_SIZE}
                    onPageChange={setQueuePage}
                  />
                </>
              )}
            </div>

            {/* No-Show / On-Hold Recovery */}
            {noShowVisits.length > 0 && (
              <div className="bg-amber-50/70 rounded-xl border border-amber-200 p-4 space-y-2.5">
                <h3 className="text-sm font-semibold text-amber-900">
                  On-Hold / Missed Call ({noShowVisits.length})
                </h3>
                <div className="grid sm:grid-cols-2 gap-2">
                  {noShowVisits.map((v) => (
                    <div
                      key={v.id}
                      className="bg-white rounded-lg border border-amber-200 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <span className="font-mono font-bold text-slate-900 mr-1.5">{v.tokenNumber}</span>
                        <span className="text-slate-700 font-medium">{v.patientName}</span>
                      </div>
                      <button
                        onClick={() => handleMarkReturned(v.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-600 text-white font-medium hover:bg-amber-700 shrink-0"
                      >
                        <RotateCcw className="w-3 h-3" /> Return
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Active Rooms & Doctors */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
              <h2 className="text-base font-semibold text-slate-900 mb-4">
                Doctors & Diagnostic Stations ({data?.resources.length ?? 0})
              </h2>
              <div className="grid sm:grid-cols-2 gap-3">
                {data?.resources.map((res) => {
                  const activeStep = res.assignedSteps?.[0];
                  const statusColor =
                    res.status === 'AVAILABLE'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : res.status === 'BUSY'
                        ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                        : 'bg-rose-50 text-rose-700 border-rose-200';

                  return (
                    <div
                      key={res.id}
                      className="p-3.5 rounded-lg border border-slate-200 flex flex-col justify-between gap-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-semibold text-sm text-slate-900">{res.name}</div>
                          <div className="text-xs text-slate-500">
                            {res.supportedTestCodes.join(', ')} • Shift {res.shiftLabel}
                          </div>
                        </div>
                        <span className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${statusColor}`}>
                          {res.status}
                        </span>
                      </div>

                      {activeStep ? (
                        <div className="flex items-center justify-between bg-slate-50 p-2 rounded border border-slate-200 text-xs">
                          <span>
                            Serving <strong>{activeStep.visit.tokenNumber}</strong> ({activeStep.testType.code})
                          </span>
                          <button
                            onClick={() => handleCompleteStep(activeStep.id)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-600 text-white font-medium hover:bg-emerald-700"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Complete
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-2">
                          <button
                            disabled={res.status !== 'AVAILABLE'}
                            onClick={() => handleAssignNext(res.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700 disabled:opacity-40"
                          >
                            <Play className="w-3.5 h-3.5" /> Call Next
                          </button>
                          <button
                            onClick={() => handleToggleResource(res)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 text-xs text-slate-600 hover:bg-slate-50"
                          >
                            <Wrench className="w-3.5 h-3.5" />
                            {res.status === 'DOWN' || res.status === 'DELAYED' ? 'Restore' : 'Mark Down'}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

