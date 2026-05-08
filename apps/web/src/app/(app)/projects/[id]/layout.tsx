'use client'

import { useQuery } from '@tanstack/react-query'
import { useParams, usePathname } from 'next/navigation'
import Link from 'next/link'
import { projectsApi, sensorApi } from '@/lib/api'
import { cn } from '@/lib/utils'
import {
  LayoutDashboard,
  Users,
  CloudRain,
  Activity,
  Zap,
  Layers,
  Package,
  ArrowLeft,
  Waves,
} from 'lucide-react'

const typeColors: Record<string, string> = {
  FLOOD: 'bg-blue-100 text-blue-700',
  HEATWAVE: 'bg-orange-100 text-orange-700',
  CUSTOM: 'bg-purple-100 text-purple-700',
}

const statusColors: Record<string, string> = {
  DRAFT: 'bg-slate-100 text-slate-600',
  ACTIVE: 'bg-green-100 text-green-700',
  COMPLETED: 'bg-blue-100 text-blue-700',
}

interface Project {
  id: string
  name: string
  type: string
  status: string
  sensor?: { id: string; name: string; location: string; type: string }
  phases?: Array<{ name: string; status: string; order: number }>
  _count?: { projectBeneficiaries: number }
  tokenTransactions?: Array<{ amount: number }>
}

export default function ProjectLayout({ children }: { children: React.ReactNode }) {
  const { id } = useParams<{ id: string }>()
  const pathname = usePathname()

  const { data: project } = useQuery<Project>({
    queryKey: ['project', id],
    queryFn: async () => {
      const res = await projectsApi.get(id)
      return res.data
    },
    enabled: !!id,
  })

  // Latest sensor reading for the project sensor
  const { data: latestReading } = useQuery({
    queryKey: ['sensor-latest', project?.sensor?.id],
    queryFn: async () => {
      if (!project?.sensor?.id) return null
      const metric =
        project.sensor.type === 'FLOOD_SENSOR'
          ? 'water_level_meters'
          : 'heat_index_celsius'
      const res = await sensorApi.getLatest(project.sensor.id, metric)
      return res.data as { value: number; metric: string } | null
    },
    enabled: !!project?.sensor?.id,
    refetchInterval: 60000,
  })

  const navItems = [
    { href: `/projects/${id}`, label: 'Dashboard', icon: LayoutDashboard, exact: true },
    { href: `/projects/${id}/beneficiaries`, label: 'Beneficiaries', icon: Users },
    { href: `/projects/${id}/inkind`, label: 'InKind', icon: Package },
    { href: `/projects/${id}/phases`, label: 'Phases', icon: Layers },
    { href: `/projects/${id}/triggers`, label: 'Triggers', icon: Zap },
    { href: `/projects/${id}/forecast`, label: 'Forecast', icon: CloudRain },
    { href: `/projects/${id}/activities`, label: 'Activities', icon: Activity },
  ]

  const activePhase = project?.phases?.find((p) => p.status === 'ACTIVE')
  const totalTokens =
    project?.tokenTransactions?.reduce((s, t) => s + (t.amount ?? 0), 0) ?? 0

  return (
    <div className="flex flex-col h-full">
      {/* Project header */}
      <div className="bg-white border-b border-slate-200 px-6 py-4">
        <div className="flex items-start justify-between gap-4 max-w-6xl">
          <div className="flex items-start gap-4">
            <Link
              href="/projects"
              className="p-1.5 text-slate-400 hover:text-slate-600 mt-0.5"
            >
              <ArrowLeft size={18} />
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold text-slate-800">
                  {project?.name ?? '…'}
                </h1>
                {project && (
                  <>
                    <span className={cn('text-xs px-2 py-0.5 rounded-full font-medium', typeColors[project.type] ?? 'bg-slate-100')}>
                      {project.type}
                    </span>
                    <span className={cn('text-xs px-2 py-0.5 rounded-full font-medium', statusColors[project.status] ?? 'bg-slate-100')}>
                      {project.status}
                    </span>
                  </>
                )}
              </div>
              {activePhase && (
                <p className="text-xs text-green-600 font-medium mt-0.5">
                  Phase: {activePhase.name} — ACTIVE
                </p>
              )}
            </div>
          </div>

          {/* Quick stats + sensor reading */}
          <div className="flex items-center gap-6 text-sm">
            <div className="text-center">
              <p className="font-semibold text-slate-800">{project?._count?.projectBeneficiaries ?? 0}</p>
              <p className="text-xs text-slate-400">Beneficiaries</p>
            </div>
            <div className="text-center">
              <p className="font-semibold text-slate-800">{totalTokens}</p>
              <p className="text-xs text-slate-400">Tokens</p>
            </div>
            {project?.sensor && latestReading && (
              <div className="flex items-center gap-1.5 bg-blue-50 border border-blue-100 rounded-lg px-3 py-1.5">
                <Waves size={14} className="text-blue-500" />
                <span className="text-xs font-medium text-blue-700">
                  {project.sensor.name}: {latestReading.value}
                  {latestReading.metric === 'water_level_meters' ? 'm' : '°C'}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Inner nav */}
        <div className="flex gap-1 mt-4 max-w-6xl">
          {navItems.map(({ href, label, icon: Icon, exact }) => {
            const active = exact ? pathname === href : pathname.startsWith(href)
            return (
              <Link
                key={href}
                href={href}
                className={cn(
                  'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors',
                  active
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-500 hover:text-slate-700 hover:bg-slate-100'
                )}
              >
                <Icon size={14} />
                {label}
              </Link>
            )
          })}
        </div>
      </div>

      {/* Page content */}
      <div className="flex-1 overflow-auto">{children}</div>
    </div>
  )
}
