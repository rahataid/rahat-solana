'use client'

import { useQuery } from '@tanstack/react-query'
import { dashboardApi } from '@/lib/api'
import { formatDate } from '@/lib/utils'
import {
  FolderKanban,
  Users,
  Coins,
  AlertTriangle,
  CheckCircle2,
  Clock,
} from 'lucide-react'

interface DashboardStats {
  totalProjects: number
  byStatus: { DRAFT: number; ACTIVE: number; COMPLETED: number }
  totalBeneficiaries: number
  totalTokensDisbursed: number
  recentActivations: Array<{
    id: string
    name: string
    activatedAt: string
    project: { name: string }
  }>
  pendingTriggers: Array<{
    id: string
    name: string
    firedValue: number
    threshold: number
    projectId: string
    project: { name: string }
  }>
}

function StatCard({
  label,
  value,
  sub,
  icon: Icon,
  color,
}: {
  label: string
  value: string | number
  sub?: string
  icon: React.ElementType
  color: string
}) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5 flex items-start gap-4">
      <div className={`p-2.5 rounded-lg ${color}`}>
        <Icon size={20} className="text-white" />
      </div>
      <div>
        <p className="text-2xl font-bold text-slate-800">{value}</p>
        <p className="text-sm text-slate-500">{label}</p>
        {sub && <p className="text-xs text-slate-400 mt-0.5">{sub}</p>}
      </div>
    </div>
  )
}

export default function DashboardPage() {
  const { data: stats, isLoading } = useQuery<DashboardStats>({
    queryKey: ['dashboard-stats'],
    queryFn: async () => {
      const res = await dashboardApi.stats()
      return res.data
    },
  })

  if (isLoading) {
    return (
      <div className="p-8 flex items-center justify-center h-64">
        <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  return (
    <div className="p-8 space-y-6 max-w-6xl">
      <div>
        <h1 className="text-2xl font-bold text-slate-800">Dashboard</h1>
        <p className="text-sm text-slate-500 mt-1">
          Overview of Rahat anticipatory aid operations
        </p>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Projects"
          value={stats?.totalProjects ?? 0}
          sub={`${stats?.byStatus?.ACTIVE ?? 0} active`}
          icon={FolderKanban}
          color="bg-blue-500"
        />
        <StatCard
          label="Total Beneficiaries"
          value={stats?.totalBeneficiaries ?? 0}
          icon={Users}
          color="bg-emerald-500"
        />
        <StatCard
          label="Tokens Disbursed"
          value={stats?.totalTokensDisbursed ?? 0}
          sub="RAHAT tokens"
          icon={Coins}
          color="bg-violet-500"
        />
        <StatCard
          label="Pending Triggers"
          value={stats?.pendingTriggers?.length ?? 0}
          sub="Require action"
          icon={AlertTriangle}
          color="bg-amber-500"
        />
      </div>

      {/* Project status breakdown */}
      <div className="grid grid-cols-3 gap-4">
        {(['DRAFT', 'ACTIVE', 'COMPLETED'] as const).map((s) => {
          const colors = {
            DRAFT: 'bg-slate-100 text-slate-600',
            ACTIVE: 'bg-green-100 text-green-700',
            COMPLETED: 'bg-blue-100 text-blue-700',
          }
          return (
            <div key={s} className="bg-white rounded-xl border border-slate-200 p-4 text-center">
              <p className="text-2xl font-bold text-slate-800">
                {stats?.byStatus?.[s] ?? 0}
              </p>
              <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${colors[s]}`}>
                {s}
              </span>
            </div>
          )
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Pending triggers */}
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h2 className="font-semibold text-slate-800 mb-4 flex items-center gap-2">
            <AlertTriangle size={16} className="text-amber-500" />
            Triggers Requiring Action
          </h2>
          {!stats?.pendingTriggers?.length ? (
            <p className="text-sm text-slate-400">No pending triggers</p>
          ) : (
            <ul className="space-y-3">
              {stats.pendingTriggers.map((t) => (
                <li key={t.id} className="flex items-start justify-between gap-3 p-3 bg-amber-50 rounded-lg border border-amber-100">
                  <div>
                    <p className="text-sm font-medium text-slate-800">{t.name}</p>
                    <p className="text-xs text-slate-500">{t.project?.name}</p>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <p className="text-xs text-amber-700 font-medium">
                      {t.firedValue} / {t.threshold}
                    </p>
                    <span className="text-xs bg-amber-200 text-amber-800 px-1.5 py-0.5 rounded font-medium">
                      THRESHOLD MET
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Recent phase activations */}
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h2 className="font-semibold text-slate-800 mb-4 flex items-center gap-2">
            <CheckCircle2 size={16} className="text-green-500" />
            Recent Phase Activations
          </h2>
          {!stats?.recentActivations?.length ? (
            <p className="text-sm text-slate-400">No recent activations</p>
          ) : (
            <ul className="space-y-3">
              {stats.recentActivations.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 p-3 bg-green-50 rounded-lg border border-green-100">
                  <div>
                    <p className="text-sm font-medium text-slate-800">{a.name}</p>
                    <p className="text-xs text-slate-500">{a.project?.name}</p>
                  </div>
                  <div className="flex items-center gap-1 text-xs text-slate-400">
                    <Clock size={11} />
                    {a.activatedAt ? formatDate(a.activatedAt) : '—'}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}
