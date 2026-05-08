'use client'

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useParams } from 'next/navigation'
import { triggerApi, sensorApi, phaseApi } from '@/lib/api'
import { cn, formatDate } from '@/lib/utils'
import { Plus, AlertTriangle, X } from 'lucide-react'
import { toast } from 'sonner'

interface Trigger {
  id: string
  name: string
  status: string
  metric: string
  operator: string
  thresholdValue: number
  threshold?: number
  type: string
  firedValue?: number
  firedAt?: string
  sensor?: { name: string; type: string }
  phase?: { name: string }
}

const statusColors: Record<string, string> = {
  ARMED: 'bg-blue-100 text-blue-700',
  THRESHOLD_MET: 'bg-yellow-100 text-yellow-700',
  FIRED: 'bg-red-100 text-red-700',
  DISMISSED: 'bg-slate-100 text-slate-400',
  DISARMED: 'bg-slate-100 text-slate-400',
}

function CreateTriggerModal({
  projectId,
  onClose,
}: {
  projectId: string
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const [form, setForm] = useState({
    name: '',
    sensorId: '',
    metric: 'water_level_meters',
    operator: 'GT',
    threshold: '5',
    type: 'AUTOMATIC',
    phaseId: '',
  })

  const { data: sensors } = useQuery({
    queryKey: ['sensors'],
    queryFn: async () => {
      const res = await sensorApi.list()
      return res.data as Array<{ id: string; name: string; type: string; location: string }>
    },
  })

  const { data: phases } = useQuery({
    queryKey: ['phases', projectId],
    queryFn: async () => {
      const res = await phaseApi.listByProject(projectId)
      return res.data as Array<{ id: string; name: string; isTriggerPhase: boolean }>
    },
  })

  const mutation = useMutation({
    mutationFn: (data: typeof form) =>
      triggerApi.create({
        name: data.name,
        sensorId: data.sensorId,
        metric: data.metric,
        operator: data.operator,
        thresholdValue: Number(data.threshold),
        type: data.type,
        phaseId: data.phaseId || undefined,
        projectId,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['triggers', projectId] })
      toast.success('Trigger created')
      onClose()
    },
    onError: () => toast.error('Failed to create trigger'),
  })

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-2xl">
        <h2 className="text-lg font-semibold text-slate-800 mb-5">Add Trigger</h2>
        <div className="space-y-3">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Name *</label>
            <input
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Rapti River High Alert"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Sensor</label>
            <select
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              value={form.sensorId}
              onChange={(e) => setForm({ ...form, sensorId: e.target.value })}
            >
              <option value="">— Select sensor —</option>
              {sensors?.map((s) => (
                <option key={s.id} value={s.id}>{s.name} ({s.location})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Metric</label>
            <select
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              value={form.metric}
              onChange={(e) => setForm({ ...form, metric: e.target.value })}
            >
              <option value="water_level_meters">Water Level (m)</option>
              <option value="heat_index_celsius">Heat Index (°C)</option>
              <option value="rainfall_mm">Rainfall (mm)</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Operator</label>
              <select
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                value={form.operator}
                onChange={(e) => setForm({ ...form, operator: e.target.value })}
              >
              <option value="GT">&gt;</option>
              <option value="GTE">&gt;=</option>
              <option value="LT">&lt;</option>
              <option value="LTE">&lt;=</option>
              <option value="EQ">==</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Threshold</label>
              <input
                type="number"
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                value={form.threshold}
                onChange={(e) => setForm({ ...form, threshold: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Type</label>
            <div className="flex gap-3">
              {['AUTOMATIC', 'MANUAL'].map((t) => (
                <label key={t} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    value={t}
                    checked={form.type === t}
                    onChange={() => setForm({ ...form, type: t })}
                  />
                  <span className="text-sm text-slate-700">{t}</span>
                </label>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Linked Phase</label>
            <select
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              value={form.phaseId}
              onChange={(e) => setForm({ ...form, phaseId: e.target.value })}
            >
              <option value="">— Select phase —</option>
              {phases?.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} {p.isTriggerPhase ? '(trigger phase)' : ''}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="flex gap-3 mt-5">
          <button onClick={onClose} className="flex-1 border border-slate-300 rounded-lg py-2 text-sm text-slate-700 hover:bg-slate-50">
            Cancel
          </button>
          <button
            onClick={() => mutation.mutate(form)}
            disabled={!form.name || mutation.isPending}
            className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white rounded-lg py-2 text-sm font-medium"
          >
            {mutation.isPending ? 'Creating…' : 'Create Trigger'}
          </button>
        </div>
      </div>
    </div>
  )
}

export default function TriggersPage() {
  const { id } = useParams<{ id: string }>()
  const queryClient = useQueryClient()
  const [showCreate, setShowCreate] = useState(false)
  const [confirmId, setConfirmId] = useState<string | null>(null)

  const { data: triggers, isLoading } = useQuery<Trigger[]>({
    queryKey: ['triggers', id],
    queryFn: async () => {
      const res = await triggerApi.listByProject(id)
      return res.data
    },
    enabled: !!id,
    refetchInterval: 15000,
  })

  const confirmMutation = useMutation({
    mutationFn: (triggerId: string) => triggerApi.confirm(triggerId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['triggers', id] })
      queryClient.invalidateQueries({ queryKey: ['phases', id] })
      toast.success('Trigger confirmed — phase activated')
      setConfirmId(null)
    },
    onError: () => toast.error('Failed to confirm trigger'),
  })

  const dismissMutation = useMutation({
    mutationFn: (triggerId: string) => triggerApi.dismiss(triggerId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['triggers', id] })
      toast.success('Trigger dismissed')
    },
    onError: () => toast.error('Failed to dismiss trigger'),
  })

  const thresholdMet = triggers?.filter((t) => t.status === 'THRESHOLD_MET') ?? []

  return (
    <div className="p-6 max-w-5xl space-y-5">
      {/* THRESHOLD_MET banner */}
      {thresholdMet.map((t) => (
        <div key={t.id} className="bg-yellow-50 border border-yellow-300 rounded-xl p-4 flex items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertTriangle size={20} className="text-yellow-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-yellow-800">Threshold Met: {t.name}</p>
              <p className="text-sm text-yellow-700">
                Sensor reading {t.firedValue} {{'GT':'>','GTE':'>=','LT':'<','LTE':'<=','EQ':'=='}[t.operator] ?? t.operator} threshold {t.thresholdValue ?? t.threshold}
                {t.firedAt ? ` · Since ${formatDate(t.firedAt)}` : ''}
              </p>
              {t.sensor && (
                <p className="text-xs text-yellow-600 mt-0.5">{t.sensor.name} · {t.metric}</p>
              )}
            </div>
          </div>
          <div className="flex gap-2 flex-shrink-0">
            <button
              onClick={() => dismissMutation.mutate(t.id)}
              className="flex items-center gap-1 text-sm text-slate-600 border border-slate-300 hover:bg-slate-50 px-3 py-1.5 rounded-lg"
            >
              <X size={13} /> Dismiss
            </button>
            <button
              onClick={() => setConfirmId(t.id)}
              className="flex items-center gap-1 bg-red-600 hover:bg-red-700 text-white text-sm px-4 py-1.5 rounded-lg font-medium"
            >
              ACTIVATE NOW
            </button>
          </div>
        </div>
      ))}

      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-slate-800">Triggers</h2>
        <button
          onClick={() => setShowCreate(true)}
          className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white px-3 py-2 rounded-lg text-sm font-medium"
        >
          <Plus size={15} /> Add Trigger
        </button>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50">
              <th className="text-left px-5 py-3 font-medium text-slate-600">Name</th>
              <th className="text-left px-5 py-3 font-medium text-slate-600">Sensor / Metric</th>
              <th className="text-left px-5 py-3 font-medium text-slate-600">Condition</th>
              <th className="text-left px-5 py-3 font-medium text-slate-600">Type</th>
              <th className="text-left px-5 py-3 font-medium text-slate-600">Phase</th>
              <th className="text-left px-5 py-3 font-medium text-slate-600">Status</th>
              <th className="text-left px-5 py-3 font-medium text-slate-600">Last Value</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr><td colSpan={7} className="text-center py-10 text-slate-400">Loading…</td></tr>
            ) : !triggers?.length ? (
              <tr><td colSpan={7} className="text-center py-10 text-slate-400">No triggers configured</td></tr>
            ) : (
              triggers.map((t) => (
                <tr key={t.id} className="border-b border-slate-50 hover:bg-slate-50">
                  <td className="px-5 py-3 font-medium text-slate-800">{t.name}</td>
                  <td className="px-5 py-3 text-slate-500">
                    {t.sensor?.name ?? '—'}<br />
                    <span className="text-xs text-slate-400">{t.metric}</span>
                  </td>
                  <td className="px-5 py-3 font-mono text-xs text-slate-600">
                    {{'GT':'>','GTE':'>=','LT':'<','LTE':'<=','EQ':'=='}[t.operator] ?? t.operator} {t.threshold ?? (t as any).thresholdValue}
                  </td>
                  <td className="px-5 py-3">
                    <span className={cn('text-xs px-2 py-0.5 rounded font-medium',
                      t.type === 'AUTOMATIC' ? 'bg-blue-50 text-blue-700' : 'bg-orange-50 text-orange-700'
                    )}>
                      {t.type}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-slate-500">{t.phase?.name ?? '—'}</td>
                  <td className="px-5 py-3">
                    <span className={cn(
                      'text-xs px-2 py-0.5 rounded-full font-medium',
                      statusColors[t.status] ?? 'bg-slate-100',
                      t.status === 'THRESHOLD_MET' && 'animate-pulse'
                    )}>
                      {t.status}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-slate-500">{t.firedValue ?? '—'}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {showCreate && <CreateTriggerModal projectId={id} onClose={() => setShowCreate(false)} />}

      {/* Confirm modal */}
      {confirmId && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-6 shadow-2xl">
            <h2 className="text-lg font-semibold text-slate-800 mb-2">Confirm Activation</h2>
            {(() => {
              const t = triggers?.find((tr) => tr.id === confirmId)
              return t ? (
                <div className="space-y-2 mb-5">
                  <p className="text-sm text-slate-600"><strong>Trigger:</strong> {t.name}</p>
                  <p className="text-sm text-slate-600"><strong>Reading:</strong> {t.firedValue} {{'GT':'>','GTE':'>=','LT':'<','LTE':'<=','EQ':'=='}[t.operator] ?? t.operator} {t.thresholdValue ?? t.threshold}</p>
                  <p className="text-sm text-slate-600"><strong>Phase:</strong> {t.phase?.name ?? '—'}</p>
                  {t.firedAt && <p className="text-sm text-slate-600"><strong>Since:</strong> {formatDate(t.firedAt)}</p>}
                  <p className="text-sm text-red-600 mt-3">This will activate the trigger phase and mint/enable tokens for all beneficiaries.</p>
                </div>
              ) : null
            })()}
            <div className="flex gap-3">
              <button
                onClick={() => setConfirmId(null)}
                className="flex-1 border border-slate-300 rounded-lg py-2 text-sm text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                onClick={() => confirmMutation.mutate(confirmId)}
                disabled={confirmMutation.isPending}
                className="flex-1 bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white rounded-lg py-2 text-sm font-medium"
              >
                {confirmMutation.isPending ? 'Activating…' : 'Confirm Activation'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
