'use client'

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useParams } from 'next/navigation'
import { inkindApi, groupApi, logsApi, projectsApi } from '@/lib/api'
import { cn, formatDate, solanaExplorerUrl } from '@/lib/utils'
import { Plus, ExternalLink } from 'lucide-react'
import { toast } from 'sonner'

interface InKind {
  id: string
  name: string
  description?: string
  type: string
  quantityPerBeneficiary: number
  totalStock: number
  assignedStock?: number
  remainingStock?: number
  redeemedCount?: number
  status: string
  assignments?: Array<{ id: string; status: string; beneficiary?: { name: string } }>
}

interface Group {
  id: string
  name: string
  _count?: { beneficiaries: number }
}

const statusColors: Record<string, string> = {
  DRAFT: 'bg-slate-100 text-slate-500',
  ASSIGNED: 'bg-blue-100 text-blue-700',
  ACTIVE: 'bg-green-100 text-green-700',
  COMPLETED: 'bg-purple-100 text-purple-700',
}

function CreateInKindModal({
  projectId,
  type,
  onClose,
}: {
  projectId: string
  type: 'PRE_DEFINED' | 'WALK_IN'
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const [form, setForm] = useState({
    name: '',
    description: '',
    quantityPerBeneficiary: '1',
    totalStock: '100',
  })

  const mutation = useMutation({
    mutationFn: (data: typeof form) =>
      inkindApi.create({
        ...data,
        type,
        projectId,
        quantityPerBeneficiary: Number(data.quantityPerBeneficiary),
        totalStock: Number(data.totalStock),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inkinds', projectId] })
      toast.success('InKind created')
      onClose()
    },
    onError: () => toast.error('Failed to create inkind'),
  })

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-2xl">
        <h2 className="text-lg font-semibold text-slate-800 mb-5">
          New {type === 'PRE_DEFINED' ? 'Pre-Defined' : 'Walk-In'} InKind
        </h2>
        <div className="space-y-3">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Name *</label>
            <input
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Food Voucher"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Description</label>
            <textarea
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Qty / Beneficiary</label>
              <input
                type="number"
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                value={form.quantityPerBeneficiary}
                onChange={(e) => setForm({ ...form, quantityPerBeneficiary: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Total Stock</label>
              <input
                type="number"
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                value={form.totalStock}
                onChange={(e) => setForm({ ...form, totalStock: e.target.value })}
              />
            </div>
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
            {mutation.isPending ? 'Creating…' : 'Create'}
          </button>
        </div>
      </div>
    </div>
  )
}

function AssignGroupsModal({
  inkindId,
  projectId,
  onClose,
}: {
  inkindId: string
  projectId: string
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const [selected, setSelected] = useState<string[]>([])

  const { data: groups } = useQuery<Group[]>({
    queryKey: ['groups'],
    queryFn: async () => {
      const res = await groupApi.list()
      return res.data
    },
  })

  const mutation = useMutation({
    mutationFn: () => inkindApi.assignToGroups(inkindId, selected),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inkinds', projectId] })
      toast.success('Tokens minting in background…')
      onClose()
    },
    onError: () => toast.error('Failed to assign groups'),
  })

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl w-full max-w-sm p-6 shadow-2xl">
        <h2 className="text-lg font-semibold text-slate-800 mb-4">Assign to Groups</h2>
        <div className="space-y-2 max-h-64 overflow-y-auto">
          {groups?.map((g) => (
            <label key={g.id} className="flex items-center gap-3 p-2 hover:bg-slate-50 rounded-lg cursor-pointer">
              <input
                type="checkbox"
                checked={selected.includes(g.id)}
                onChange={(e) =>
                  setSelected(
                    e.target.checked ? [...selected, g.id] : selected.filter((s) => s !== g.id)
                  )
                }
                className="rounded"
              />
              <span className="text-sm text-slate-700">
                {g.name} ({g._count?.beneficiaries ?? 0})
              </span>
            </label>
          ))}
        </div>
        <div className="flex gap-3 mt-5">
          <button onClick={onClose} className="flex-1 border border-slate-300 rounded-lg py-2 text-sm text-slate-700 hover:bg-slate-50">
            Cancel
          </button>
          <button
            onClick={() => mutation.mutate()}
            disabled={!selected.length || mutation.isPending}
            className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white rounded-lg py-2 text-sm font-medium"
          >
            {mutation.isPending ? 'Assigning…' : 'Assign & Mint'}
          </button>
        </div>
      </div>
    </div>
  )
}

function AssignIndividualModal({
  inkindId,
  projectId,
  onClose,
}: {
  inkindId: string
  projectId: string
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<string>('')

  const { data: beneficiaries } = useQuery({
    queryKey: ['project-beneficiaries', projectId, 'WALK_INS'],
    queryFn: async () => {
      const res = await projectsApi.getBeneficiaries(projectId, { source: 'WALK_IN' })
      return res.data as Array<{ id: string; name: string; govtId: string }>
    },
  })

  const mutation = useMutation({
    mutationFn: () => inkindApi.assignToIndividual(inkindId, selected),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inkinds', projectId] })
      toast.success('InKind assigned to beneficiary')
      onClose()
    },
    onError: () => toast.error('Failed to assign'),
  })

  const filtered = beneficiaries?.filter(
    (b) =>
      b.name.toLowerCase().includes(search.toLowerCase()) ||
      b.govtId.toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl w-full max-w-sm p-6 shadow-2xl">
        <h2 className="text-lg font-semibold text-slate-800 mb-4">Assign to Beneficiary</h2>
        <input
          className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 mb-3"
          placeholder="Search walk-in beneficiaries…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="space-y-1 max-h-56 overflow-y-auto">
          {filtered?.length === 0 && (
            <p className="text-sm text-slate-400 text-center py-4">No walk-in beneficiaries found</p>
          )}
          {filtered?.map((b) => (
            <label key={b.id} className="flex items-center gap-3 p-2 hover:bg-slate-50 rounded-lg cursor-pointer">
              <input
                type="radio"
                name="beneficiary"
                value={b.id}
                checked={selected === b.id}
                onChange={() => setSelected(b.id)}
              />
              <div>
                <span className="text-sm font-medium text-slate-700">{b.name}</span>
                <span className="text-xs text-slate-400 ml-2 font-mono">{b.govtId}</span>
              </div>
            </label>
          ))}
        </div>
        <div className="flex gap-3 mt-5">
          <button onClick={onClose} className="flex-1 border border-slate-300 rounded-lg py-2 text-sm text-slate-700 hover:bg-slate-50">Cancel</button>
          <button
            onClick={() => mutation.mutate()}
            disabled={!selected || mutation.isPending}
            className="flex-1 bg-purple-600 hover:bg-purple-700 disabled:opacity-60 text-white rounded-lg py-2 text-sm font-medium"
          >
            {mutation.isPending ? 'Assigning…' : 'Assign'}
          </button>
        </div>
      </div>
    </div>
  )
}

export default function InKindPage() {
  const { id } = useParams<{ id: string }>()
  const [tab, setTab] = useState<'PRE_DEFINED' | 'WALK_IN' | 'LOG'>('PRE_DEFINED')
  const [showCreate, setShowCreate] = useState(false)
  const [assigningId, setAssigningId] = useState<string | null>(null)
  const [assigningIndividualId, setAssigningIndividualId] = useState<string | null>(null)

  const { data: inkinds, isLoading } = useQuery<InKind[]>({
    queryKey: ['inkinds', id],
    queryFn: async () => {
      const res = await inkindApi.listByProject(id)
      return res.data
    },
    enabled: !!id,
  })

  const { data: assignmentLog } = useQuery({
    queryKey: ['inkind-log', id],
    queryFn: async () => {
      const res = await inkindApi.getAssignmentLog(id)
      return res.data as Array<{
        id: string
        status: string
        onChainTxSig?: string
        quantity: number
        redeemedAt?: string
        inkind?: { id: string; name: string; type: string }
        beneficiary?: { id: string; name: string; govtId: string; walletAddress?: string }
      }>
    },
    enabled: tab === 'LOG' && !!id,
  })

  const filtered = inkinds?.filter((ik) => ik.type === tab) ?? []

  return (
    <div className="p-6 max-w-6xl space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-slate-800">InKind Management</h2>
        {tab !== 'LOG' && (
          <button
            onClick={() => setShowCreate(true)}
            className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white px-3 py-2 rounded-lg text-sm font-medium"
          >
            <Plus size={15} /> Add InKind
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-slate-100 rounded-lg p-1 w-fit">
        {(['PRE_DEFINED', 'WALK_IN', 'LOG'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={cn(
              'px-3 py-1.5 rounded-md text-sm font-medium transition-colors',
              tab === t ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'
            )}
          >
            {t === 'LOG' ? 'Assignment Log' : t.replace('_', '-')}
          </button>
        ))}
      </div>

      {tab === 'LOG' ? (
        <div className="space-y-4">
          {assignmentLog && assignmentLog.length > 0 && (() => {
            const total = assignmentLog.length
            const redeemed = assignmentLog.filter((a) => a.status === 'REDEEMED').length
            const redeemable = assignmentLog.filter((a) => a.status === 'REDEEMABLE').length
            const assigned = assignmentLog.filter((a) => a.status === 'ASSIGNED').length
            const withTx = assignmentLog.filter((a) => a.onChainTxSig).length
            return (
              <div className="grid grid-cols-5 gap-3">
                {[
                  { label: 'Total Assignments', value: total, color: 'bg-slate-50 border-slate-200' },
                  { label: 'Assigned', value: assigned, color: 'bg-blue-50 border-blue-200' },
                  { label: 'Redeemable', value: redeemable, color: 'bg-yellow-50 border-yellow-200' },
                  { label: 'Redeemed', value: redeemed, color: 'bg-green-50 border-green-200' },
                  { label: 'With Tx Hash', value: withTx, color: 'bg-purple-50 border-purple-200' },
                ].map((stat) => (
                  <div key={stat.label} className={`rounded-xl border p-4 ${stat.color}`}>
                    <div className="text-2xl font-bold text-slate-800">{stat.value}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{stat.label}</div>
                  </div>
                ))}
              </div>
            )
          })()}

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50">
                  <th className="text-left px-5 py-3 font-medium text-slate-600">InKind</th>
                  <th className="text-left px-5 py-3 font-medium text-slate-600">Beneficiary</th>
                  <th className="text-left px-5 py-3 font-medium text-slate-600">Qty</th>
                  <th className="text-left px-5 py-3 font-medium text-slate-600">Status</th>
                  <th className="text-left px-5 py-3 font-medium text-slate-600">Redeemed At</th>
                  <th className="text-left px-5 py-3 font-medium text-slate-600">Tx Signature</th>
                </tr>
              </thead>
              <tbody>
                {!assignmentLog?.length ? (
                  <tr>
                    <td colSpan={6} className="text-center py-10 text-slate-400">No assignments yet</td>
                  </tr>
                ) : (
                  assignmentLog.map((a) => (
                    <tr key={a.id} className="border-b border-slate-50 hover:bg-slate-50">
                      <td className="px-5 py-3 text-slate-700">{a.inkind?.name ?? '—'}</td>
                      <td className="px-5 py-3">
                        <div className="text-slate-700">{a.beneficiary?.name ?? '—'}</div>
                        {a.beneficiary?.govtId && (
                          <div className="text-xs text-slate-400 font-mono">{a.beneficiary.govtId}</div>
                        )}
                      </td>
                      <td className="px-5 py-3 text-slate-600">{a.quantity}</td>
                      <td className="px-5 py-3">
                        <span className={cn(
                          'text-xs px-1.5 py-0.5 rounded font-medium',
                          a.status === 'REDEEMED' ? 'bg-green-100 text-green-700'
                          : a.status === 'REDEEMABLE' ? 'bg-yellow-100 text-yellow-700'
                          : 'bg-blue-100 text-blue-700'
                        )}>
                          {a.status}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-slate-400 text-xs">{a.redeemedAt ? formatDate(a.redeemedAt) : '—'}</td>
                      <td className="px-5 py-3">
                        {a.onChainTxSig ? (
                          <a
                            href={solanaExplorerUrl(a.onChainTxSig)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-1 text-blue-600 hover:underline font-mono text-xs"
                          >
                            {a.onChainTxSig.slice(0, 12)}… <ExternalLink size={10} />
                          </a>
                        ) : (
                          <span className="text-slate-300 text-xs">pending</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {isLoading ? (
            <div className="text-center py-10 text-slate-400">Loading…</div>
          ) : !filtered.length ? (
            <div className="text-center py-10 text-slate-400">No inkinds configured</div>
          ) : (
            filtered.map((ik) => {
              const total = ik.assignments?.length ?? 0
              const redeemed = ik.assignments?.filter((a) => a.status === 'REDEEMED').length ?? 0
              const pct = total ? Math.round((redeemed / total) * 100) : 0
              return (
                <div key={ik.id} className="bg-white rounded-xl border border-slate-200 p-5">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-semibold text-slate-800">{ik.name}</h3>
                        <span className={cn('text-xs px-2 py-0.5 rounded-full font-medium', statusColors[ik.status] ?? 'bg-slate-100')}>
                          {ik.status}
                        </span>
                      </div>
                      {ik.description && (
                        <p className="text-sm text-slate-500 mt-0.5">{ik.description}</p>
                      )}
                      <div className="flex items-center gap-4 mt-2">
                        <span className="text-xs text-slate-500">
                          <span className="font-medium text-slate-700">{ik.totalStock}</span> total stock
                        </span>
                        <span className="text-xs text-blue-600">
                          <span className="font-medium">{ik.assignedStock ?? 0}</span> assigned
                        </span>
                        <span className="text-xs text-green-600">
                          <span className="font-medium">{ik.remainingStock ?? ik.totalStock}</span> remaining
                        </span>
                        {(ik.redeemedCount ?? 0) > 0 && (
                          <span className="text-xs text-purple-600">
                            <span className="font-medium">{ik.redeemedCount}</span> redeemed
                          </span>
                        )}
                        <span className="text-xs text-slate-400">· {ik.quantityPerBeneficiary} tokens/beneficiary</span>
                      </div>
                    </div>
                    <div className="flex gap-2">
                       {tab === 'PRE_DEFINED' && (
                        <button
                          onClick={() => setAssigningId(ik.id)}
                          className="text-sm text-blue-600 border border-blue-200 hover:bg-blue-50 px-3 py-1.5 rounded-lg"
                        >
                          Assign to Groups
                        </button>
                      )}
                      {tab === 'WALK_IN' && (
                        <button
                          onClick={() => setAssigningIndividualId(ik.id)}
                          className="text-sm text-purple-600 border border-purple-200 hover:bg-purple-50 px-3 py-1.5 rounded-lg"
                        >
                          Assign to Beneficiary
                        </button>
                      )}
                    </div>
                  </div>
                  {total > 0 && (
                    <div className="mt-4">
                      <div className="flex justify-between text-xs text-slate-500 mb-1">
                        <span>Redemption progress</span>
                        <span>{redeemed}/{total} ({pct}%)</span>
                      </div>
                      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div className="h-full bg-green-500 rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  )}
                </div>
              )
            })
          )}
        </div>
      )}

      {showCreate && (
        <CreateInKindModal
          projectId={id}
          type={tab as 'PRE_DEFINED' | 'WALK_IN'}
          onClose={() => setShowCreate(false)}
        />
      )}
      {assigningId && (
        <AssignGroupsModal
          inkindId={assigningId}
          projectId={id}
          onClose={() => setAssigningId(null)}
        />
      )}
      {assigningIndividualId && (
        <AssignIndividualModal
          inkindId={assigningIndividualId}
          projectId={id}
          onClose={() => setAssigningIndividualId(null)}
        />
      )}
    </div>
  )
}
