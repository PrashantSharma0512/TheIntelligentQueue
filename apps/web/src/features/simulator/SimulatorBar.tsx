 'use client';

import { useState } from 'react';
import { AlertTriangle, Flame, Clock, Wrench, UserPlus, RotateCcw, ChevronDown, ChevronUp } from 'lucide-react';
import { api } from '@/shared/api/client';

export function SimulatorBar({ onSimulated }: { onSimulated?: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);

  async function trigger(
    scenario: 'URGENT_ARRIVAL' | 'MORNING_RUSH' | 'DOCTOR_DELAY' | 'EQUIPMENT_DOWN' | 'LATE_ARRIVAL' | 'RESET_DEMO',
  ) {
    setBusy(scenario);
    try {
      const res = await api.simulateDisruption(scenario);
      setToast(res.message);
      onSimulated?.();
      setTimeout(() => setToast(null), 4000);
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'Simulation failed');
    } finally {
      setBusy(null);
    }
  }

  const buttons = [
    { id: 'URGENT_ARRIVAL', label: 'Urgent Patient', icon: AlertTriangle, cls: 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100' },
    { id: 'MORNING_RUSH', label: 'Morning Rush (+8)', icon: Flame, cls: 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100' },
    { id: 'DOCTOR_DELAY', label: 'Doctor 45m Late', icon: Clock, cls: 'bg-orange-50 text-orange-800 border-orange-200 hover:bg-orange-100' },
    { id: 'EQUIPMENT_DOWN', label: 'Equipment Down', icon: Wrench, cls: 'bg-purple-50 text-purple-800 border-purple-200 hover:bg-purple-100' },
    { id: 'LATE_ARRIVAL', label: 'Late Arrival (45m)', icon: UserPlus, cls: 'bg-sky-50 text-sky-800 border-sky-200 hover:bg-sky-100' },
    { id: 'RESET_DEMO', label: 'Reset Demo', icon: RotateCcw, cls: 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200' },
  ] as const;

  return (
    <div className="bg-white/95 backdrop-blur border-b border-slate-200 px-4 py-2.5 sticky top-14 z-30">
      <div className="max-w-7xl mx-auto space-y-2">
        <div className="flex items-center justify-between gap-2 sm:hidden">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Scenario Simulator
          </span>
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200"
          >
            {mobileOpen ? 'Hide' : 'Simulate'}
            {mobileOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>

        <div className={`${mobileOpen ? 'flex' : 'hidden'} sm:flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2`}>
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5 sm:gap-2">
            <span className="hidden sm:inline text-xs font-semibold uppercase tracking-wider text-slate-500 mr-1">
              Scenario Simulator:
            </span>
            {buttons.map((b) => {
              const Icon = b.icon;
              return (
                <button
                  key={b.id}
                  disabled={busy !== null}
                  onClick={() => trigger(b.id)}
                  className={`inline-flex items-center justify-center sm:justify-start gap-1.5 px-2.5 py-1.5 sm:py-1 rounded-md text-xs font-medium border transition ${b.cls} disabled:opacity-50`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{busy === b.id ? 'Running...' : b.label}</span>
                </button>
              );
            })}
          </div>

          {toast && (
            <span className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-md self-start sm:self-auto">
              {toast}
            </span>
          )}
        </div>

        {toast && !mobileOpen && (
          <div className="sm:hidden text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-md">
            {toast}
          </div>
        )}
      </div>
    </div>
  );
}
