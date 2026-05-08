'use client'

import { useQuery } from '@tanstack/react-query'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { projectsApi, phaseApi, triggerApi, inkindApi, logsApi } from '@/lib/api'
import { formatDate, cn } from '@/lib/utils'
import { CheckCircle2, Circle, Clock, Zap, AlertTriangle } from 'lucide-react'

// ── Phase Timeline ──────────────────────────────────────────────────────────────
function PhaseTimeline({ phases }: { phases: Phase[] }) {
  const sorted = [...phases].sort((a, b) => a.order - b.order)
  return (
    <div className="flex items-start gap-0 overflow-x-auto pb-2">
      {sorted.map((phase, i) => (
        <div key={phase.id} className="flex items-center">
          <div className="flex flex-col items-center min-w-[120px]">
            <div
              className={cn(
                'w-9 h-9 rounded-full flex items-center justify-center border-2',
                phase.status === 'ACTIVE'
                  ? 'bg-green-500 border-green-500 text-white'
                  : phase.status === 'COMPLETED'
                  ? 'bg-blue-500 border-blue-500 text-white'
                  : 'bg-white border-slate-300 text-slate-400'
              )}
            >
              {phase.status === 'COMPLETED' ? (
                <CheckCircle2 size={18} />
              ) : phase.status === 'ACTIVE' ? (
                <Clock size={18} />
              ) : (
                <Circle size={18} />
              )}
            </div>
            <p className="text-xs font-medium text-slate-700 text-center mt-1 px-1">{phase.name}</p>
            <span
              className={cn(
                'text-xs px-1.5 py-0.5 rounded-full mt-0.5',
                phase.status === 'ACTIVE'
                  ? 'bg-green-100 text-green-700'
                  : phase.status === 'COMPLETED'
                  ? 'bg-blue-100 text-blue-700'
                  : 'bg-slate-100 text-slate-500'
              )}
            >
              {phase.status}
            </span>
            {phase.activatedAt && (
              <p className="text-xs text-slate-400 mt-0.5 text-center">
                {new Date(phase.activatedAt).toLocaleDateString()}
              </p>
            )}
            {phase.isTriggerPhase && (
              <span className="text-xs text-orange-600 flex items-center gap-0.5 mt-0.5">
                <Zap size={10} /> trigger
              </span>
            )}
          </div>
          {i < sorted.length - 1 && (
            <div className={cn('h-0.5 w-8 flex-shrink-0 mb-6', phase.status === 'COMPLETED' ? 'bg-blue-400' : 'bg-slate-200')} />
          )}
        </div>
      ))}
    </div>
  )
}

interface Phase {
  id: string
  name: string
  status: string
  order: number
  isTriggerPhase: boolean
  activatedAt?: string
  activatedBy?: string
}

interface Trigger {
  id: string
  name: string
  status: string
  metric: string
  operator: string
  threshold: number
  sensor?: { name: string }
  firedValue?: number
}

interface AuditLog {
  id: string
  action: string
  entityType: string
  details?: string
  createdAt: string
  user?: { name: string }
}

export default function ProjectDashboardPage() {
  const { id } = useParams<{ id: string }>()

  const { data: project } = useQuery({
    queryKey: ['project', id],
    queryFn: async () => {
      const res = await projectsApi.get(id)
      return res.data
    },
  })

  const { data: phases } = useQuery<Phase[]>({
    queryKey: ['phases', id],
    queryFn: async () => {
      const res = await phaseApi.listByProject(id)
      return res.data
    },
    enabled: !!id,
  })

  const { data: triggers } = useQuery<Trigger[]>({
    queryKey: ['triggers', id],
    queryFn: async () => {
      const res = await triggerApi.listByProject(id)
      return res.data
    },
    enabled: !!id,
  })

  const { data: auditLogs } = useQuery<AuditLog[]>({
    queryKey: ['audit-logs', id],
    queryFn: async () => {
      const res = await logsApi.audit({ projectId: id })
      return res.data?.slice(0, 10)
    },
    enabled: !!id,
  })

  const { data: inkinds } = useQuery({
    queryKey: ['inkinds', id],
    queryFn: async () => {
      const res = await inkindApi.listByProject(id)
      return res.data as Array<{
        id: string
        name: string
        status: string
        assignments?: Array<{ status: string }>
      }>
    },
    enabled: !!id,
  })

  const triggerStatusColors: Record<string, string> = {
    ARMED: 'bg-blue-100 text-blue-700',
    THRESHOLD_MET: 'bg-yellow-100 text-yellow-700 animate-pulse',
    FIRED: 'bg-red-100 text-red-700',
    DISMISSED: 'bg-slate-100 text-slate-500',
    DISARMED: 'bg-slate-100 text-slate-400',
  }

  return (
    <div className="p-6 max-w-6xl space-y-6">
      {/* Phase Timeline */}
      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <h2 className="font-semibold text-slate-800 mb-4">Phase Timeline</h2>
        {phases?.length ? (
          <PhaseTimeline phases={phases} />
        ) : (
          <p className="text-sm text-slate-400">No phases configured</p>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Trigger Status */}
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-slate-800">Triggers</h2>
            <Link href={`/projects/${id}/triggers`} className="text-xs text-blue-600 hover:underline">
              Manage →
            </Link>
          </div>
          {!triggers?.length ? (
            <p className="text-sm text-slate-400">No triggers configured</p>
          ) : (
            <ul className="space-y-2">
              {triggers.map((t) => (
                <li key={t.id} className="flex items-center justify-between p-2.5 bg-slate-50 rounded-lg">
                  <div>
                    <p className="text-sm font-medium text-slate-700">{t.name}</p>
                    <p className="text-xs text-slate-400">
                      {t.sensor?.name} · {t.metric} {t.operator} {t.threshold}
                      {t.firedValue != null && ` (current: ${t.firedValue})`}
                    </p>
                  </div>
                  <span className={cn('text-xs px-2 py-0.5 rounded-full font-medium', triggerStatusColors[t.status] ?? 'bg-slate-100')}>
                    {t.status}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* InKind Summary */}
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-slate-800">InKind Summary</h2>
            <Link href={`/projects/${id}/inkind`} className="text-xs text-blue-600 hover:underline">
              Manage →
            </Link>
          </div>
          {!inkinds?.length ? (
            <p className="text-sm text-slate-400">No inkinds configured</p>
          ) : (
            <ul className="space-y-2">
              {inkinds.map((ik) => {
                const total = ik.assignments?.length ?? 0
                const redeemed = ik.assignments?.filter((a) => a.status === 'REDEEMED').length ?? 0
                const pct = total ? Math.round((redeemed / total) * 100) : 0
                return (
                  <li key={ik.id} className="p-2.5 bg-slate-50 rounded-lg">
                    <div className="flex items-center justify-between mb-1">
                      <p className="text-sm font-medium text-slate-700">{ik.name}</p>
                      <span className="text-xs text-slate-400">{redeemed}/{total} redeemed</span>
                    </div>
                    <div className="h-1.5 bg-slate-200 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-green-500 rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </div>

      {/* Recent Activity */}
      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-slate-800">Recent Activity</h2>
          <Link href={`/projects/${id}/activities`} className="text-xs text-blue-600 hover:underline">
            View all →
          </Link>
        </div>
        {!auditLogs?.length ? (
          <p className="text-sm text-slate-400">No activity yet</p>
        ) : (
          <ul className="space-y-2">
            {auditLogs.map((log) => (
              <li key={log.id} className="flex items-start gap-3 py-2 border-b border-slate-50 last:border-0">
                <div className="w-1.5 h-1.5 rounded-full bg-blue-400 mt-1.5 flex-shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-slate-700">
                    <span className="font-medium">{log.action}</span>
                    {' on '}
                    <span className="text-slate-500">{log.entityType}</span>
                    {log.details && (
                      <span className="text-slate-400"> · {log.details}</span>
                    )}
                  </p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {log.user?.name ?? 'system'} · {formatDate(log.createdAt)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
