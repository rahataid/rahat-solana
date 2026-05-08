'use client'

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useParams } from 'next/navigation'
import { projectsApi, groupApi, beneficiaryApi } from '@/lib/api'
import { cn } from '@/lib/utils'
import { Plus, Wallet, Search, UserPlus, Users, ChevronDown, ChevronRight, UserCheck } from 'lucide-react'
import { toast } from 'sonner'
import { BeneficiaryDrawer } from '@/components/beneficiary-drawer'

interface Beneficiary {
  id: string
  name: string
  govtId: string
  phone?: string
  age?: number
  source: string
  walletAddress?: string
  group?: { id: string; name: string }
  inkindAssignments?: Array<{ status: string; inkind?: { name: string } }>
}

interface GroupWithMembers {
  id: string
  name: string
  description?: string
  beneficiaries: Array<{
    id: string
    name: string
    phone?: string
    walletAddress?: string
    govtId: string
  }>
  _count?: { beneficiaries: number }
}

const walletChip = (addr?: string) =>
  addr ? (
    <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-medium">
      Created
    </span>
  ) : (
    <span className="text-xs bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full">
      Not created
    </span>
  )

function WalkInModal({ projectId, onClose }: { projectId: string; onClose: () => void }) {
  const queryClient = useQueryClient()
  const [form, setForm] = useState({ name: '', phone: '', age: '', govtId: '', address: '' })

  const mutation = useMutation({
    mutationFn: (data: typeof form) =>
      beneficiaryApi.walkIn({ ...data, age: Number(data.age), projectId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project-beneficiaries', projectId] })
      toast.success('Walk-in registered')
      onClose()
    },
    onError: () => toast.error('Failed to register walk-in'),
  })

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-2xl">
        <h2 className="text-lg font-semibold text-slate-800 mb-5">Register Walk-in</h2>
        <div className="space-y-3">
          {[
            { key: 'name', label: 'Full Name', required: true },
            { key: 'govtId', label: 'Govt ID', required: true },
            { key: 'phone', label: 'Phone', required: false },
            { key: 'age', label: 'Age', required: false, type: 'number' },
            { key: 'address', label: 'Address', required: false },
          ].map(({ key, label, required, type }) => (
            <div key={key}>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                {label} {required && '*'}
              </label>
              <input
                type={type ?? 'text'}
                value={(form as Record<string, string>)[key]}
                onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          ))}
        </div>
        <div className="flex gap-3 mt-5">
          <button onClick={onClose} className="flex-1 border border-slate-300 rounded-lg py-2 text-sm text-slate-700 hover:bg-slate-50">
            Cancel
          </button>
          <button
            onClick={() => mutation.mutate(form)}
            disabled={!form.name || !form.govtId || mutation.isPending}
            className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white rounded-lg py-2 text-sm font-medium"
          >
            {mutation.isPending ? 'Registering…' : 'Register'}
          </button>
        </div>
      </div>
    </div>
  )
}

function CreateGroupModal({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient()
  const [form, setForm] = useState({ name: '', description: '' })

  const mutation = useMutation({
    mutationFn: () => groupApi.create(form),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['groups'] })
      toast.success('Group created')
      onClose()
    },
    onError: () => toast.error('Failed to create group'),
  })

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl w-full max-w-sm p-6 shadow-2xl">
        <h2 className="text-lg font-semibold text-slate-800 mb-5">Create Group</h2>
        <div className="space-y-3">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Name *</label>
            <input
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Group A"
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
        </div>
        <div className="flex gap-3 mt-5">
          <button onClick={onClose} className="flex-1 border border-slate-300 rounded-lg py-2 text-sm text-slate-700 hover:bg-slate-50">
            Cancel
          </button>
          <button
            onClick={() => mutation.mutate()}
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

function AssignGroupModal({ projectId, onClose }: { projectId: string; onClose: () => void }) {
  const queryClient = useQueryClient()
  const [selected, setSelected] = useState<string[]>([])

  const { data: groups } = useQuery<GroupWithMembers[]>({
    queryKey: ['groups'],
    queryFn: async () => {
      const res = await groupApi.list()
      return res.data
    },
  })

  const mutation = useMutation({
    mutationFn: () => projectsApi.assignGroups(projectId, selected),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project-beneficiaries', projectId] })
      queryClient.invalidateQueries({ queryKey: ['project', projectId] })
      queryClient.invalidateQueries({ queryKey: ['project-groups', projectId] })
      toast.success('Groups assigned — wallets being created in background')
      onClose()
    },
    onError: () => toast.error('Failed to assign groups'),
  })

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl w-full max-w-sm p-6 shadow-2xl">
        <h2 className="text-lg font-semibold text-slate-800 mb-4">Assign Groups to Project</h2>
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
                {g.name} ({g._count?.beneficiaries ?? 0} members)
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
            {mutation.isPending ? 'Assigning…' : `Assign ${selected.length} groups`}
          </button>
        </div>
      </div>
    </div>
  )
}

function AddBeneficiaryToGroupModal({
  groupId,
  projectId,
  onClose,
}: {
  groupId: string
  projectId: string
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState('')

  const { data: beneficiaries } = useQuery<Beneficiary[]>({
    queryKey: ['project-beneficiaries', projectId],
    queryFn: async () => {
      const res = await projectsApi.getBeneficiaries(projectId)
      return res.data
    },
  })

  const mutation = useMutation({
    mutationFn: () => groupApi.addBeneficiary(groupId, selected),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project-groups', projectId] })
      toast.success('Beneficiary added to group')
      onClose()
    },
    onError: (e: any) => toast.error(e?.response?.data?.message ?? 'Failed to add beneficiary'),
  })

  const filtered = beneficiaries?.filter(
    (b) =>
      b.name.toLowerCase().includes(search.toLowerCase()) ||
      b.govtId.toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl w-full max-w-sm p-6 shadow-2xl">
        <h2 className="text-lg font-semibold text-slate-800 mb-4">Add Beneficiary to Group</h2>
        <input
          className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 mb-3"
          placeholder="Search by name or ID…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="space-y-1 max-h-56 overflow-y-auto">
          {!filtered?.length && (
            <p className="text-sm text-slate-400 text-center py-4">No beneficiaries found</p>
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
                {b.group && (
                  <span className="text-xs text-orange-500 ml-2">({b.group.name})</span>
                )}
              </div>
            </label>
          ))}
        </div>
        <div className="flex gap-3 mt-5">
          <button onClick={onClose} className="flex-1 border border-slate-300 rounded-lg py-2 text-sm text-slate-700 hover:bg-slate-50">Cancel</button>
          <button
            onClick={() => mutation.mutate()}
            disabled={!selected || mutation.isPending}
            className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white rounded-lg py-2 text-sm font-medium"
          >
            {mutation.isPending ? 'Adding…' : 'Add to Group'}
          </button>
        </div>
      </div>
    </div>
  )
}

function GroupCard({
  group,
  projectId,
}: {
  group: GroupWithMembers
  projectId: string
}) {
  const [expanded, setExpanded] = useState(false)
  const [showAddModal, setShowAddModal] = useState(false)

  return (
    <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
      <div
        className="flex items-center justify-between px-5 py-4 cursor-pointer hover:bg-slate-50"
        onClick={() => setExpanded((v) => !v)}
      >
        <div className="flex items-center gap-3">
          {expanded ? <ChevronDown size={16} className="text-slate-400" /> : <ChevronRight size={16} className="text-slate-400" />}
          <div>
            <span className="font-semibold text-slate-800">{group.name}</span>
            {group.description && (
              <span className="text-xs text-slate-400 ml-2">{group.description}</span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm text-slate-500">{group._count?.beneficiaries ?? group.beneficiaries.length} members</span>
          <button
            onClick={(e) => { e.stopPropagation(); setShowAddModal(true) }}
            className="flex items-center gap-1.5 text-xs text-blue-600 border border-blue-200 hover:bg-blue-50 px-2.5 py-1 rounded-lg"
          >
            <UserCheck size={13} /> Add Beneficiary
          </button>
        </div>
      </div>

      {expanded && (
        <div className="border-t border-slate-100">
          {group.beneficiaries.length === 0 ? (
            <p className="text-sm text-slate-400 text-center py-6">No beneficiaries in this group</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50">
                  <th className="text-left px-5 py-2.5 font-medium text-slate-500 text-xs">Name</th>
                  <th className="text-left px-5 py-2.5 font-medium text-slate-500 text-xs">Govt ID</th>
                  <th className="text-left px-5 py-2.5 font-medium text-slate-500 text-xs">Phone</th>
                  <th className="text-left px-5 py-2.5 font-medium text-slate-500 text-xs">Wallet</th>
                </tr>
              </thead>
              <tbody>
                {group.beneficiaries.map((b) => (
                  <tr key={b.id} className="border-t border-slate-50 hover:bg-blue-50">
                    <td className="px-5 py-2.5 text-slate-700 font-medium">{b.name}</td>
                    <td className="px-5 py-2.5 text-slate-400 font-mono text-xs">{b.govtId}</td>
                    <td className="px-5 py-2.5 text-slate-500">{b.phone ?? '—'}</td>
                    <td className="px-5 py-2.5">{walletChip(b.walletAddress)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {showAddModal && (
        <AddBeneficiaryToGroupModal
          groupId={group.id}
          projectId={projectId}
          onClose={() => setShowAddModal(false)}
        />
      )}
    </div>
  )
}

export default function ProjectBeneficiariesPage() {
  const { id } = useParams<{ id: string }>()
  const [tab, setTab] = useState<'ALL' | 'GROUPS' | 'WALK_INS'>('ALL')
  const [search, setSearch] = useState('')
  const [showWalkIn, setShowWalkIn] = useState(false)
  const [showAssignGroup, setShowAssignGroup] = useState(false)
  const [showCreateGroup, setShowCreateGroup] = useState(false)
  const [drawerBeneficiaryId, setDrawerBeneficiaryId] = useState<string | null>(null)
  const queryClient = useQueryClient()

  const { data: beneficiaries, isLoading } = useQuery<Beneficiary[]>({
    queryKey: ['project-beneficiaries', id, tab],
    queryFn: async () => {
      const params: Record<string, string> = {}
      if (tab === 'WALK_INS') params.source = 'WALK_IN'
      const res = await projectsApi.getBeneficiaries(id, params)
      return res.data
    },
    enabled: !!id && tab !== 'GROUPS',
  })

  const { data: projectGroups, isLoading: groupsLoading } = useQuery<GroupWithMembers[]>({
    queryKey: ['project-groups', id],
    queryFn: async () => {
      const res = await projectsApi.getGroups(id)
      return res.data
    },
    enabled: !!id && tab === 'GROUPS',
  })

  const createWalletMutation = useMutation({
    mutationFn: (beneficiaryId: string) => beneficiaryApi.createWallet(beneficiaryId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project-beneficiaries'] })
      toast.success('Wallet created')
    },
    onError: () => toast.error('Failed to create wallet'),
  })

  const filtered = beneficiaries?.filter(
    (b) =>
      b.name.toLowerCase().includes(search.toLowerCase()) ||
      b.govtId.toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div className="p-6 max-w-6xl space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-slate-800">Beneficiaries</h2>
        <div className="flex gap-2">
          <button
            onClick={() => setShowCreateGroup(true)}
            className="flex items-center gap-1.5 border border-slate-300 text-slate-700 px-3 py-2 rounded-lg text-sm hover:bg-slate-50"
          >
            <Users size={15} /> Create Group
          </button>
          <button
            onClick={() => setShowAssignGroup(true)}
            className="flex items-center gap-1.5 border border-slate-300 text-slate-700 px-3 py-2 rounded-lg text-sm hover:bg-slate-50"
          >
            <Plus size={15} /> Assign Group
          </button>
          <button
            onClick={() => setShowWalkIn(true)}
            className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white px-3 py-2 rounded-lg text-sm font-medium"
          >
            <UserPlus size={15} /> Register Walk-in
          </button>
        </div>
      </div>

      <div className="flex items-center gap-4">
        <div className="flex gap-1 bg-slate-100 rounded-lg p-1">
          {(['ALL', 'GROUPS', 'WALK_INS'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={cn(
                'px-3 py-1.5 rounded-md text-sm font-medium transition-colors',
                tab === t ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'
              )}
            >
              {t.replace('_', '-')}
            </button>
          ))}
        </div>
        {tab !== 'GROUPS' && (
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              className="border border-slate-300 rounded-lg pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-56"
              placeholder="Search by name or ID…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        )}
      </div>

      {tab === 'GROUPS' ? (
        <div className="space-y-3">
          {groupsLoading ? (
            <div className="text-center py-10 text-slate-400">Loading groups…</div>
          ) : !projectGroups?.length ? (
            <div className="text-center py-10 text-slate-400">
              No groups assigned to this project. Click <strong>Assign Group</strong> to add groups.
            </div>
          ) : (
            projectGroups.map((group) => (
              <GroupCard key={group.id} group={group} projectId={id} />
            ))
          )}
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50">
                <th className="text-left px-5 py-3 font-medium text-slate-600">Name</th>
                <th className="text-left px-5 py-3 font-medium text-slate-600">Govt ID</th>
                <th className="text-left px-5 py-3 font-medium text-slate-600">Phone</th>
                <th className="text-left px-5 py-3 font-medium text-slate-600">Source</th>
                <th className="text-left px-5 py-3 font-medium text-slate-600">Wallet</th>
                <th className="text-left px-5 py-3 font-medium text-slate-600">InKind</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="text-center py-10 text-slate-400">Loading…</td>
                </tr>
              ) : !filtered?.length ? (
                <tr>
                  <td colSpan={7} className="text-center py-10 text-slate-400">No beneficiaries found</td>
                </tr>
              ) : (
                filtered.map((b) => (
                  <tr
                    key={b.id}
                    className="border-b border-slate-50 hover:bg-blue-50 cursor-pointer"
                    onClick={() => setDrawerBeneficiaryId(b.id)}
                  >
                    <td className="px-5 py-3 font-medium text-blue-700 hover:underline">{b.name}</td>
                    <td className="px-5 py-3 text-slate-500 font-mono text-xs">{b.govtId}</td>
                    <td className="px-5 py-3 text-slate-500">{b.phone ?? '—'}</td>
                    <td className="px-5 py-3">
                      <span className={cn(
                        'text-xs px-1.5 py-0.5 rounded font-medium',
                        b.source === 'WALK_IN' ? 'bg-purple-100 text-purple-700' : 'bg-slate-100 text-slate-600'
                      )}>
                        {b.source}
                      </span>
                    </td>
                    <td className="px-5 py-3">{walletChip(b.walletAddress)}</td>
                    <td className="px-5 py-3 text-slate-500 text-xs">
                      {b.inkindAssignments?.length
                        ? b.inkindAssignments.map((a) => a.inkind?.name).join(', ')
                        : '—'}
                    </td>
                    <td className="px-5 py-3">
                      {!b.walletAddress && (
                        <button
                          onClick={(e) => { e.stopPropagation(); createWalletMutation.mutate(b.id) }}
                          disabled={createWalletMutation.isPending}
                          className="flex items-center gap-1 text-xs text-blue-600 hover:underline"
                        >
                          <Wallet size={12} /> Create wallet
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {showWalkIn && <WalkInModal projectId={id} onClose={() => setShowWalkIn(false)} />}
      {showCreateGroup && <CreateGroupModal onClose={() => setShowCreateGroup(false)} />}
      {showAssignGroup && <AssignGroupModal projectId={id} onClose={() => setShowAssignGroup(false)} />}
      {drawerBeneficiaryId && (
        <BeneficiaryDrawer
          beneficiaryId={drawerBeneficiaryId}
          onClose={() => setDrawerBeneficiaryId(null)}
        />
      )}
    </div>
  )
}
