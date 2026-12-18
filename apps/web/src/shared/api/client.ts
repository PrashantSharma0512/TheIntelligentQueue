export const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
export const WS_URL = process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:4000/ws';

export interface TestType {
  id: string;
  code: string;
  name: string;
  avgDurationMin: number;
  resourceKind: 'DOCTOR' | 'STATION';
}

export interface ScoreBreakdown {
  score: number;
  urgencyWeight: number;
  appointmentWeight: number;
  agingWeight: number;
  multiStepBonus: number;
  manualBoost: number;
  waitMinutes: number;
  adherenceLabel: 'URGENT' | 'ON_TIME_APPT' | 'EARLY_APPT' | 'LATE_APPT' | 'WALK_IN';
}

export interface VisitStep {
  id: string;
  visitId: string;
  testTypeId: string;
  stepOrder: number;
  dependsOnStepIds: string[];
  assignedResourceId: string | null;
  status: 'BLOCKED' | 'READY' | 'IN_PROGRESS' | 'COMPLETED' | 'SKIPPED';
  estimatedWaitMin: number;
  priorityScore: number;
  readyAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  testType: TestType;
  assignedResource?: Resource | null;
  visit: {
    id: string;
    tokenNumber: string;
    patientName: string;
    patientAge: number;
    visitType: 'APPOINTMENT' | 'WALK_IN';
    urgency: 'ROUTINE' | 'URGENT';
    status: string;
    manualPriorityBoost: number;
    scheduledAt: string | null;
    arrivedAt: string;
    notes: string | null;
    steps: Array<{
      id: string;
      stepOrder: number;
      status: string;
      testType: TestType;
    }>;
  };
  scoreBreakdown?: ScoreBreakdown;
}

export interface Resource {
  id: string;
  code: string;
  name: string;
  kind: 'DOCTOR' | 'STATION';
  supportedTestCodes: string[];
  status: 'AVAILABLE' | 'BUSY' | 'DELAYED' | 'DOWN';
  shiftLabel: string;
  unavailableUntil: string | null;
  statusReason: string | null;
  assignedSteps?: Array<{
    id: string;
    startedAt: string | null;
    visit: { tokenNumber: string; patientName: string; urgency: string };
    testType: TestType;
  }>;
}

export interface QueueEvent {
  id: string;
  eventType: string;
  message: string;
  createdAt: string;
}

export interface LiveQueueState {
  readyQueue: VisitStep[];
  inProgress: VisitStep[];
  blocked: VisitStep[];
  resources: Resource[];
  events: QueueEvent[];
  testTypes: TestType[];
  serverTime: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface VisitSummary {
  id: string;
  tokenNumber: string;
  patientName: string;
  patientAge: number;
  visitType: 'APPOINTMENT' | 'WALK_IN';
  urgency: 'ROUTINE' | 'URGENT';
  status: string;
  arrivedAt: string;
}

export interface AnalyticsSummary {
  kpis: {
    waitingVisits: number;
    inProgressVisits: number;
    completedVisits: number;
    avgWaitMin: number;
    maxWaitMin: number;
  };
  resourceCounts: {
    total: number;
    available: number;
    busy: number;
    delayed: number;
    down: number;
  };
  byTestType: Array<{
    code: string;
    name: string;
    queueDepth: number;
    avgEtaMin: number;
    totalResources: number;
    availableCount: number;
    busyCount: number;
    downOrDelayedCount: number;
    isBottleneck: boolean;
  }>;
  bottlenecks: Array<{
    code: string;
    name: string;
    queueDepth: number;
    avgEtaMin: number;
    downOrDelayedCount: number;
  }>;
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers ?? {}),
    },
    cache: 'no-store',
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Request failed (${res.status})`);
  }

  return res.json();
}

export const api = {
  getQueue: () => request<LiveQueueState>('/api/queue'),
  getQueueEvents: (page = 1, limit = 10) =>
    request<PaginatedResponse<QueueEvent>>(`/api/queue/events?page=${page}&limit=${limit}`),
  getVisits: (params?: { status?: string; search?: string; page?: number; limit?: number }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.search) qs.set('search', params.search);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    return request<PaginatedResponse<VisitSummary>>(`/api/visits?${qs.toString()}`);
  },
  getAnalytics: () => request<AnalyticsSummary>('/api/analytics/summary'),
  createVisit: (payload: {
    patientName: string;
    patientAge: number;
    visitType: 'APPOINTMENT' | 'WALK_IN';
    urgency: 'ROUTINE' | 'URGENT';
    scheduledAt?: string | null;
    testCodes: string[];
    finalStepDependsOnPrevious: boolean;
    notes?: string;
  }) => request('/api/visits', { method: 'POST', body: JSON.stringify(payload) }),
  assignNext: (resourceId: string) =>
    request('/api/queue/assign-next', { method: 'POST', body: JSON.stringify({ resourceId }) }),
  completeStep: (stepId: string) =>
    request(`/api/queue/steps/${stepId}/complete`, { method: 'POST' }),
  overrideVisit: (
    visitId: string,
    payload: { manualPriorityBoost?: number; urgency?: 'ROUTINE' | 'URGENT'; reason?: string },
  ) => request(`/api/queue/visits/${visitId}/override`, { method: 'PATCH', body: JSON.stringify(payload) }),
  updateVisitStatus: (visitId: string, action: 'MARK_NO_SHOW' | 'MARK_RETURNED' | 'CANCEL') =>
    request(`/api/visits/${visitId}/status`, { method: 'PATCH', body: JSON.stringify({ action }) }),
  updateResourceStatus: (
    resourceId: string,
    payload: { status: 'AVAILABLE' | 'BUSY' | 'DELAYED' | 'DOWN'; durationMin?: number; reason?: string },
  ) => request(`/api/resources/${resourceId}/status`, { method: 'PATCH', body: JSON.stringify(payload) }),
  simulateDisruption: (
    scenario: 'URGENT_ARRIVAL' | 'MORNING_RUSH' | 'DOCTOR_DELAY' | 'EQUIPMENT_DOWN' | 'LATE_ARRIVAL' | 'RESET_DEMO',
  ) => request<{ scenario: string; message: string }>('/api/disruptions/simulate', {
    method: 'POST',
    body: JSON.stringify({ scenario }),
  }),
};

