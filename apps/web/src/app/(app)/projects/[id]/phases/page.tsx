'use client'

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useParams } from 'next/navigation'
import { CheckCircle2, Circle, Clock, Zap, ChevronRight, Play, Plus, Pencil, Check, X, Layers } from 'lucide-react'
import { phaseApi, sensorApi, triggerApi } from '@/lib/api'
import { cn, formatDate } from '@/lib/utils'
import { toast } from 'sonner'

interface Phase {
  id: string
  name: string
  status: string
  order: number
  isTriggerPhase: boolean
  triggerLogic?: string
  activatedAt?: string
  activatedBy?: string
  auditLogs?: Array<{ id: string; action: string; details?: string; createdAt: string; user?: { name: string } }>
}

export default function PhasesPage() {
  const { id } = useParams<{ id: string }>()
  const queryClient = useQueryClient()
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [forceModal, setForceModal] = useState<Phase | null>(null)
  const [forceReason, setForceReason] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [showAddPhase, setShowAddPhase] = useState(false)
  const [newPhaseName, setNewPhaseName] = useState('')
  const [showSeedModal, setShowSeedModal] = useState(false)

  const { data: phases, isLoading } = useQuery<Phase[]>({
    queryKey: ['phases', id],
    queryFn: async () => {
      const res = await phaseApi.listByProject(id)
      return res.data
    },
    enabled: !!id,
  })

  const advanceMutation = useMutation({
    mutationFn: (phaseId: string) => phaseApi.advance(phaseId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['phases', id] })
      queryClient.invalidateQueries({ queryKey: ['project', id] })
      toast.success('Phase advanced')
    },
    onError: (e: unknown) => {
      const msg = (e as { response?: { data?: { message?: string } } })?.response?.data?.message
      toast.error(msg ?? 'Failed to advance phase')
    },
  })

  const forceMutation = useMutation({
    mutationFn: ({ phaseId, reason }: { phaseId: string; reason: string }) =>
      phaseApi.forceActivate(phaseId, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['phases', id] })
      queryClient.invalidateQueries({ queryKey: ['project', id] })
      toast.success('Phase force-activated')
      setForceModal(null)
      setForceReason('')
    },
    onError: () => toast.error('Failed to force-activate'),
  })

  const updateMutation = useMutation({
    mutationFn: ({ phaseId, data }: { phaseId: string; data: Record<string, unknown> }) =>
      phaseApi.update(phaseId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['phases', id] })
      toast.success('Phase updated')
      setEditingId(null)
    },
    onError: () => toast.error('Failed to update phase'),
  })

  const createMutation = useMutation({
    mutationFn: (name: string) =>
      phaseApi.create({ name, projectId: id, order: (phases?.length ?? 0) + 1 }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['phases', id] })
      toast.success('Phase added')
      setShowAddPhase(false)
      setNewPhaseName('')
    },
    onError: () => toast.error('Failed to add phase'),
  })

  const DEFAULT_PHASES = ['Preparedness', 'Early Warning', 'Response', 'Recovery']

  const seedMutation = useMutation({
    mutationFn: async (withTrigger: boolean) => {
      const existing = phases?.map((p) => p.name) ?? []
      const toCreate = DEFAULT_PHASES.filter((name) => !existing.includes(name))
      let order = (phases?.length ?? 0) + 1
      const created: Array<{ id: string; name: string }> = []
      for (const name of toCreate) {
        const res = await phaseApi.create({ name, projectId: id, order: order++ })
        created.push(res.data)
      }
      if (withTrigger && created.length > 0) {
        // Mark the "Response" phase (or first new phase) as trigger phase
        const responsePhase = created.find((p) => p.name === 'Response') ?? created[0]
        await phaseApi.update(responsePhase.id, { isTriggerPhase: true })
        // Create a sample trigger linked to the response phase if sensor exists
        const sensorsRes = await sensorApi.list()
        const sensors = sensorsRes.data as Array<{ id: string }>
        if (sensors.length > 0) {
          await triggerApi.create({
            name: 'High Water Level Alert',
            projectId: id,
            phaseId: responsePhase.id,
            sensorId: sensors[0].id,
            metric: 'water_level_meters',
            operator: 'GT',
            thresholdValue: 5,
            type: 'MANUAL',
          })
        }
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['phases', id] })
      queryClient.invalidateQueries({ queryKey: ['triggers', id] })
      toast.success('Phases seeded successfully')
      setShowSeedModal(false)
    },
    onError: () => toast.error('Failed to seed phases'),
  })

  const sorted = phases?.slice().sort((a, b) => a.order - b.order) ?? []

  const statusIcon = (status: string) => {
    if (status === 'COMPLETED') return <CheckCircle2 size={22} className="text-blue-500" />
    if (status === 'ACTIVE') return <Clock size={22} className="text-green-500 animate-pulse" />
    return <Circle size={22} className="text-slate-300" />
  }

  // Only one phase can be the trigger phase
  const handleToggleTrigger = (phase: Phase) => {
    updateMutation.mutate({
      phaseId: phase.id,
      data: { isTriggerPhase: !phase.isTriggerPhase },
    })
  }

  const handleToggleLogic = (phase: Phase) => {
    updateMutation.mutate({
      phaseId: phase.id,
      data: { triggerLogic: phase.triggerLogic === 'AND' ? 'OR' : 'AND' },
    })
  }

  return (
    <div className="p-6 max-w-4xl space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-slate-800">Phases</h2>
        <div className="flex gap-2">
          {(!phases || phases.length === 0) && (
            <button
              onClick={() => setShowSeedModal(true)}
              className="flex items-center gap-1.5 bg-purple-600 hover:bg-purple-700 text-white px-3 py-2 rounded-lg text-sm font-medium"
            >
              <Layers size={14} /> Seed Phases
            </button>
          )}
          <button
            onClick={() => setShowAddPhase(true)}
            className="flex items-center gap-1.5 border border-slate-300 text-slate-700 px-3 py-2 rounded-lg text-sm hover:bg-slate-50"
          >
            <Plus size={14} /> Add Phase
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="text-center py-12 text-slate-400">Loading…</div>
      ) : (
        <div className="space-y-3">
          {sorted.map((phase, idx) => {
            const isExpanded = expandedId === phase.id
            const isEditing = editingId === phase.id
            const canAdvance = !phase.isTriggerPhase && phase.status === 'PENDING'
            const prevPhase = sorted[idx - 1]
            const prevCompleted = !prevPhase || prevPhase.status === 'COMPLETED' || prevPhase.status === 'ACTIVE'
            // Force activate only allowed if prev phase is active or completed (enforce ordering)
            const canForce = phase.status !== 'COMPLETED' && phase.status !== 'ACTIVE' && prevCompleted

            return (
              <div key={phase.id} className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                <div className="flex items-center gap-4 p-4">
                  <div
                    className="flex-shrink-0 cursor-pointer"
                    onClick={() => setExpandedId(isExpanded ? null : phase.id)}
                  >
                    {statusIcon(phase.status)}
                  </div>
                  <div className="flex-1 min-w-0">
                    {isEditing ? (
                      <div className="flex items-center gap-2">
                        <input
                          className="border border-blue-300 rounded-lg px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 flex-1"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          autoFocus
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') updateMutation.mutate({ phaseId: phase.id, data: { name: editName } })
                            if (e.key === 'Escape') setEditingId(null)
                          }}
                        />
                        <button
                          onClick={() => updateMutation.mutate({ phaseId: phase.id, data: { name: editName } })}
                          className="text-green-600 hover:text-green-700"
                        >
                          <Check size={16} />
                        </button>
                        <button onClick={() => setEditingId(null)} className="text-slate-400 hover:text-slate-600">
                          <X size={16} />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-medium text-slate-800">{phase.name}</span>
                        <button
                          onClick={() => { setEditingId(phase.id); setEditName(phase.name) }}
                          className="text-slate-300 hover:text-slate-500"
                        >
                          <Pencil size={12} />
                        </button>
                        {phase.isTriggerPhase && (
                          <span className="flex items-center gap-1 text-xs text-orange-600 bg-orange-50 border border-orange-100 px-2 py-0.5 rounded-full">
                            <Zap size={10} /> Trigger Phase
                          </span>
                        )}
                        {phase.isTriggerPhase && (
                          <button
                            onClick={() => handleToggleLogic(phase)}
                            className={cn(
                              'text-xs px-2 py-0.5 rounded-full border font-mono',
                              phase.triggerLogic === 'AND'
                                ? 'bg-purple-50 text-purple-700 border-purple-200'
                                : 'bg-slate-50 text-slate-600 border-slate-200'
                            )}
                            title="Click to toggle AND/OR trigger logic"
                          >
                            {phase.triggerLogic ?? 'OR'}
                          </button>
                        )}
                        <span
                          className={cn(
                            'text-xs px-2 py-0.5 rounded-full',
                            phase.status === 'ACTIVE'
                              ? 'bg-green-100 text-green-700'
                              : phase.status === 'COMPLETED'
                              ? 'bg-blue-100 text-blue-700'
                              : 'bg-slate-100 text-slate-500'
                          )}
                        >
                          {phase.status}
                        </span>
                      </div>
                    )}
                    {phase.activatedAt && (
                      <p className="text-xs text-slate-400 mt-0.5">
                        Activated {formatDate(phase.activatedAt)}
                        {phase.activatedBy ? ` by ${phase.activatedBy}` : ''}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    {/* Trigger phase toggle */}
                    <button
                      onClick={() => handleToggleTrigger(phase)}
                      title={phase.isTriggerPhase ? 'Unmark as trigger phase' : 'Mark as trigger phase'}
                      className={cn(
                        'text-xs px-2 py-1 rounded-lg border transition-colors',
                        phase.isTriggerPhase
                          ? 'bg-orange-50 text-orange-600 border-orange-200 hover:bg-orange-100'
                          : 'text-slate-400 border-slate-200 hover:bg-slate-50'
                      )}
                    >
                      <Zap size={12} />
                    </button>
                    {canAdvance && prevCompleted && (
                      <button
                        onClick={() => advanceMutation.mutate(phase.id)}
                        disabled={advanceMutation.isPending}
                        className="flex items-center gap-1 bg-green-600 hover:bg-green-700 text-white text-xs px-3 py-1.5 rounded-lg font-medium"
                      >
                        <Play size={11} /> Advance
                      </button>
                    )}
                    {canForce && (
                      <button
                        onClick={() => setForceModal(phase)}
                        className="text-xs text-red-600 border border-red-200 hover:bg-red-50 px-3 py-1.5 rounded-lg"
                      >
                        Force Activate
                      </button>
                    )}
                    <ChevronRight
                      size={16}
                      className={cn('text-slate-400 transition-transform cursor-pointer', isExpanded && 'rotate-90')}
                      onClick={() => setExpandedId(isExpanded ? null : phase.id)}
                    />
                  </div>
                </div>

                {/* Expanded history */}
                {isExpanded && phase.auditLogs?.length ? (
                  <div className="border-t border-slate-100 bg-slate-50 px-5 py-3">
                    <p className="text-xs font-medium text-slate-500 mb-2">Activation History</p>
                    <ul className="space-y-1">
                      {phase.auditLogs.map((log) => (
                        <li key={log.id} className="text-xs text-slate-500">
                          <span className="font-medium text-slate-700">{log.action}</span>
                          {log.details ? ` — ${log.details}` : ''}
                          {' · '}
                          {log.user?.name ?? 'system'} · {formatDate(log.createdAt)}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : isExpanded ? (
                  <div className="border-t border-slate-100 bg-slate-50 px-5 py-3">
                    <p className="text-xs text-slate-400">No activation history</p>
                  </div>
                ) : null}
              </div>
            )
          })}
        </div>
      )}

      {/* Add Phase inline */}
      {showAddPhase && (
        <div className="bg-white rounded-xl border border-blue-200 p-4 flex items-center gap-3">
          <input
            className="flex-1 border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="Phase name…"
            value={newPhaseName}
            onChange={(e) => setNewPhaseName(e.target.value)}
            autoFocus
            onKeyDown={(e) => {
              if (e.key === 'Enter' && newPhaseName.trim()) createMutation.mutate(newPhaseName.trim())
              if (e.key === 'Escape') { setShowAddPhase(false); setNewPhaseName('') }
            }}
          />
          <button
            onClick={() => createMutation.mutate(newPhaseName.trim())}
            disabled={!newPhaseName.trim() || createMutation.isPending}
            className="bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white px-4 py-2 rounded-lg text-sm font-medium"
          >
            {createMutation.isPending ? 'Adding…' : 'Add'}
          </button>
          <button
            onClick={() => { setShowAddPhase(false); setNewPhaseName('') }}
            className="text-slate-400 hover:text-slate-600"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* Force activate modal */}
      {forceModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-6 shadow-2xl">
            <h2 className="text-lg font-semibold text-slate-800 mb-2">Force Activate Phase</h2>
            <p className="text-sm text-slate-500 mb-4">
              Forcing activation of <strong>{forceModal.name}</strong>. This is an emergency override.
              Please provide a reason.
            </p>
            <textarea
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500 resize-none"
              rows={3}
              placeholder="Reason for force activation…"
              value={forceReason}
              onChange={(e) => setForceReason(e.target.value)}
            />
            <div className="flex gap-3 mt-4">
              <button
                onClick={() => { setForceModal(null); setForceReason('') }}
                className="flex-1 border border-slate-300 rounded-lg py-2 text-sm text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                onClick={() => forceMutation.mutate({ phaseId: forceModal.id, reason: forceReason })}
                disabled={!forceReason || forceMutation.isPending}
                className="flex-1 bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white rounded-lg py-2 text-sm font-medium"
              >
                {forceMutation.isPending ? 'Activating…' : 'Force Activate'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Seed phases modal */}
      {showSeedModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-6 shadow-2xl">
            <h2 className="text-lg font-semibold text-slate-800 mb-2">Seed Default Phases</h2>
            <p className="text-sm text-slate-500 mb-4">
              This will create the following phases for this project:
            </p>
            <ul className="space-y-1 mb-4">
              {DEFAULT_PHASES.map((name, i) => (
                <li key={name} className="flex items-center gap-2 text-sm text-slate-700">
                  <span className="w-5 h-5 rounded-full bg-slate-100 text-slate-500 text-xs flex items-center justify-center font-medium">{i + 1}</span>
                  {name}
                  {name === 'Response' && (
                    <span className="text-xs bg-orange-50 text-orange-600 border border-orange-100 px-1.5 py-0.5 rounded-full flex items-center gap-1">
                      <Zap size={9} /> Trigger Phase
                    </span>
                  )}
                </li>
              ))}
            </ul>
            <div className="flex gap-3 mt-5">
              <button
                onClick={() => setShowSeedModal(false)}
                className="flex-1 border border-slate-300 rounded-lg py-2 text-sm text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                onClick={() => seedMutation.mutate(false)}
                disabled={seedMutation.isPending}
                className="flex-1 border border-purple-300 text-purple-700 hover:bg-purple-50 rounded-lg py-2 text-sm font-medium"
              >
                {seedMutation.isPending ? 'Seeding…' : 'Seed Phases'}
              </button>
              <button
                onClick={() => seedMutation.mutate(true)}
                disabled={seedMutation.isPending}
                className="flex-1 bg-purple-600 hover:bg-purple-700 disabled:opacity-60 text-white rounded-lg py-2 text-sm font-medium"
              >
                {seedMutation.isPending ? 'Seeding…' : '+ Trigger'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
