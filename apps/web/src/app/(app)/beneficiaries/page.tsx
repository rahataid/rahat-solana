'use client'

import { useState, useRef } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { beneficiaryApi, groupApi } from '@/lib/api'
import { cn } from '@/lib/utils'
import { Search, Upload, Download, Plus, Users, ChevronDown, ChevronUp } from 'lucide-react'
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
  groups?: Array<{ name: string }>
  projectBeneficiaries?: Array<{ projectId: string }>
}

interface Group {
  id: string
  name: string
  _count?: { beneficiaries: number }
  members?: Beneficiary[]
  expanded?: boolean
}

function ImportModal({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient()
  const fileRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)

  const mutation = useMutation({
    mutationFn: () => beneficiaryApi.importExcel(file!),
    onSuccess: (res) => {
      const { created, skipped, groupsCreated } = res.data
      queryClient.invalidateQueries({ queryKey: ['beneficiaries'] })
      queryClient.invalidateQueries({ queryKey: ['groups'] })
      toast.success(`Import done: ${created} created, ${skipped} skipped, ${groupsCreated} groups`)
      onClose()
    },
    onError: () => toast.error('Import failed'),
  })

  const downloadTemplate = async () => {
    try {
      const res = await beneficiaryApi.downloadTemplate()
      const url = URL.createObjectURL(res.data)
      const a = document.createElement('a')
      a.href = url
      a.download = 'beneficiary-template.xlsx'
      a.click()
      URL.revokeObjectURL(url)
    } catch {
      toast.error('Failed to download template')
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl w-full max-w-sm p-6 shadow-2xl">
        <h2 className="text-lg font-semibold text-slate-800 mb-2">Import Beneficiaries</h2>
        <p className="text-sm text-slate-500 mb-4">
          Upload an Excel file. Required columns: name, govtId, phone, age, address, groupName
        </p>

        <button
          onClick={downloadTemplate}
          className="flex items-center gap-1.5 text-sm text-blue-600 hover:underline mb-4"
        >
          <Download size={13} /> Download template
        </button>

        <div
          className="border-2 border-dashed border-slate-200 rounded-xl p-6 text-center cursor-pointer hover:border-blue-400 transition-colors"
          onClick={() => fileRef.current?.click()}
        >
          <Upload size={24} className="mx-auto text-slate-400 mb-2" />
          <p className="text-sm text-slate-500">
            {file ? file.name : 'Click to select .xlsx file'}
          </p>
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx"
            className="hidden"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </div>

        <div className="flex gap-3 mt-5">
          <button onClick={onClose} className="flex-1 border border-slate-300 rounded-lg py-2 text-sm text-slate-700 hover:bg-slate-50">
            Cancel
          </button>
          <button
            onClick={() => mutation.mutate()}
            disabled={!file || mutation.isPending}
            className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white rounded-lg py-2 text-sm font-medium"
          >
            {mutation.isPending ? 'Importing…' : 'Import'}
          </button>
        </div>
      </div>
    </div>
  )
}

function CreateGroupModal({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient()
  const [name, setName] = useState('')

  const mutation = useMutation({
    mutationFn: () => groupApi.create({ name }),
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
        <h2 className="text-lg font-semibold text-slate-800 mb-4">Create Group</h2>
        <label className="block text-sm font-medium text-slate-700 mb-1">Group Name *</label>
        <input
          className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Flood Zone A"
          autoFocus
        />
        <div className="flex gap-3 mt-5">
          <button onClick={onClose} className="flex-1 border border-slate-300 rounded-lg py-2 text-sm text-slate-700 hover:bg-slate-50">Cancel</button>
          <button
            onClick={() => mutation.mutate()}
            disabled={!name.trim() || mutation.isPending}
            className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white rounded-lg py-2 text-sm font-medium"
          >
            {mutation.isPending ? 'Creating…' : 'Create'}
          </button>
        </div>
      </div>
    </div>
  )
}

function GroupMemberList({
  groupId,
  onSelectBeneficiary,
}: {
  groupId: string
  onSelectBeneficiary: (id: string) => void
}) {
  const { data: group, isLoading } = useQuery({
    queryKey: ['group', groupId],
    queryFn: async () => {
      const res = await groupApi.get(groupId)
      return res.data as {
        beneficiaries?: Array<{
          id: string
          name: string
          govtId: string
          walletAddress?: string
        }>
      }
    },
  })

  if (isLoading) {
    return <div className="px-5 py-3 text-sm text-slate-400 border-t border-slate-100">Loading members…</div>
  }
  if (!group?.beneficiaries?.length) {
    return <div className="px-5 py-3 text-sm text-slate-400 border-t border-slate-100">No members in this group</div>
  }
  return (
    <div className="border-t border-slate-100 bg-slate-50">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-100">
            <th className="text-left px-5 py-2 text-xs font-medium text-slate-500">Name</th>
            <th className="text-left px-5 py-2 text-xs font-medium text-slate-500">Govt ID</th>
            <th className="text-left px-5 py-2 text-xs font-medium text-slate-500">Wallet</th>
          </tr>
        </thead>
        <tbody>
          {group.beneficiaries.map((b) => (
            <tr
              key={b.id}
              className="border-b border-slate-50 hover:bg-blue-50 cursor-pointer"
              onClick={() => onSelectBeneficiary(b.id)}
            >
              <td className="px-5 py-2 font-medium text-blue-700 hover:underline">{b.name}</td>
              <td className="px-5 py-2 text-slate-500 font-mono text-xs">{b.govtId}</td>
              <td className="px-5 py-2">
                {b.walletAddress ? (
                  <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full">Created</span>
                ) : (
                  <span className="text-xs bg-slate-100 text-slate-400 px-2 py-0.5 rounded-full">None</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function BeneficiariesPage() {
  const [tab, setTab] = useState<'ALL' | 'GROUPS'>('ALL')
  const [search, setSearch] = useState('')
  const [filterSource, setFilterSource] = useState('')
  const [filterWallet, setFilterWallet] = useState('')
  const [showImport, setShowImport] = useState(false)
  const [showCreateGroup, setShowCreateGroup] = useState(false)
  const [drawerBeneficiaryId, setDrawerBeneficiaryId] = useState<string | null>(null)
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set())

  const { data: beneficiaries, isLoading } = useQuery<Beneficiary[]>({
    queryKey: ['beneficiaries', search],
    queryFn: async () => {
      const params: Record<string, string> = {}
      if (search) params.search = search
      const res = await beneficiaryApi.list(params)
      return res.data
    },
  })

  const { data: groups, isLoading: groupsLoading } = useQuery<Group[]>({
    queryKey: ['groups'],
    queryFn: async () => {
      const res = await groupApi.list()
      return res.data
    },
  })

  const filtered = beneficiaries?.filter((b) => {
    if (filterSource && b.source !== filterSource) return false
    if (filterWallet === 'created' && !b.walletAddress) return false
    if (filterWallet === 'none' && b.walletAddress) return false
    return true
  })

  const toggleGroup = (groupId: string) => {
    setExpandedGroups((prev) => {
      const next = new Set(prev)
      if (next.has(groupId)) next.delete(groupId)
      else next.add(groupId)
      return next
    })
  }

  return (
    <div className="p-8 max-w-6xl space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Beneficiaries</h1>
          <p className="text-sm text-slate-500 mt-1">Manage beneficiaries and groups</p>
        </div>
        <button
          onClick={() => setShowImport(true)}
          className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 rounded-lg text-sm font-medium"
        >
          <Upload size={15} /> Import from Excel
        </button>
      </div>

      <div className="flex items-center gap-4 flex-wrap">
        <div className="flex gap-1 bg-slate-100 rounded-lg p-1">
          {(['ALL', 'GROUPS'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={cn(
                'px-3 py-1.5 rounded-md text-sm font-medium transition-colors',
                tab === t ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'
              )}
            >
              {t === 'ALL' ? 'All Beneficiaries' : 'Groups'}
            </button>
          ))}
        </div>
        {tab === 'ALL' && (
          <>
            <div className="relative">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                className="border border-slate-300 rounded-lg pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-64"
                placeholder="Search by name or Govt ID…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <select
              className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              value={filterSource}
              onChange={(e) => setFilterSource(e.target.value)}
            >
              <option value="">All Sources</option>
              <option value="PRE_REGISTERED">Pre-Registered</option>
              <option value="WALK_IN">Walk-In</option>
            </select>
            <select
              className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              value={filterWallet}
              onChange={(e) => setFilterWallet(e.target.value)}
            >
              <option value="">All Wallets</option>
              <option value="created">Wallet Created</option>
              <option value="none">No Wallet</option>
            </select>
          </>
        )}
        {tab === 'GROUPS' && (
          <button
            onClick={() => setShowCreateGroup(true)}
            className="flex items-center gap-1.5 border border-slate-300 text-slate-700 px-3 py-2 rounded-lg text-sm hover:bg-slate-50"
          >
            <Plus size={15} /> Create Group
          </button>
        )}
      </div>

      {tab === 'ALL' ? (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50">
                <th className="text-left px-5 py-3 font-medium text-slate-600">Name</th>
                <th className="text-left px-5 py-3 font-medium text-slate-600">Govt ID</th>
                <th className="text-left px-5 py-3 font-medium text-slate-600">Phone</th>
                <th className="text-left px-5 py-3 font-medium text-slate-600">Age</th>
                <th className="text-left px-5 py-3 font-medium text-slate-600">Group</th>
                <th className="text-left px-5 py-3 font-medium text-slate-600">Source</th>
                <th className="text-left px-5 py-3 font-medium text-slate-600">Wallet</th>
                <th className="text-left px-5 py-3 font-medium text-slate-600">Projects</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan={8} className="text-center py-10 text-slate-400">Loading…</td></tr>
              ) : !filtered?.length ? (
                <tr><td colSpan={8} className="text-center py-10 text-slate-400">No beneficiaries found</td></tr>
              ) : (
                filtered.map((b) => (
                  <tr
                    key={b.id}
                    className="border-b border-slate-50 hover:bg-blue-50 cursor-pointer"
                    onClick={() => setDrawerBeneficiaryId(b.id)}
                  >
                    <td className="px-5 py-3 font-medium text-slate-800 text-blue-700 hover:underline">{b.name}</td>
                    <td className="px-5 py-3 text-slate-500 font-mono text-xs">{b.govtId}</td>
                    <td className="px-5 py-3 text-slate-500">{b.phone ?? '—'}</td>
                    <td className="px-5 py-3 text-slate-500">{b.age ?? '—'}</td>
                    <td className="px-5 py-3 text-slate-500">
                      {b.groups?.map((g) => g.name).join(', ') || '—'}
                    </td>
                    <td className="px-5 py-3">
                      <span className={cn(
                        'text-xs px-1.5 py-0.5 rounded font-medium',
                        b.source === 'WALK_IN' ? 'bg-purple-100 text-purple-700' : 'bg-slate-100 text-slate-600'
                      )}>
                        {b.source}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      {b.walletAddress ? (
                        <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full">Created</span>
                      ) : (
                        <span className="text-xs bg-slate-100 text-slate-400 px-2 py-0.5 rounded-full">None</span>
                      )}
                    </td>
                    <td className="px-5 py-3 text-slate-500">
                      {b.projectBeneficiaries?.length ?? 0}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="space-y-3">
          {groupsLoading ? (
            <div className="text-center py-10 text-slate-400">Loading…</div>
          ) : !groups?.length ? (
            <div className="text-center py-10 text-slate-400">No groups yet. Create one above.</div>
          ) : (
            groups.map((g) => {
              const isExpanded = expandedGroups.has(g.id)
              return (
                <div key={g.id} className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                  <div
                    className="flex items-center gap-4 p-4 cursor-pointer hover:bg-slate-50"
                    onClick={() => toggleGroup(g.id)}
                  >
                    <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center flex-shrink-0">
                      <Users size={18} className="text-blue-600" />
                    </div>
                    <div className="flex-1">
                      <p className="font-medium text-slate-800">{g.name}</p>
                      <p className="text-sm text-slate-500">{g._count?.beneficiaries ?? 0} members</p>
                    </div>
                    {isExpanded ? (
                      <ChevronUp size={16} className="text-slate-400" />
                    ) : (
                      <ChevronDown size={16} className="text-slate-400" />
                    )}
                  </div>
                  {isExpanded && (
                    <GroupMemberList
                      groupId={g.id}
                      onSelectBeneficiary={setDrawerBeneficiaryId}
                    />
                  )}
                </div>
              )
            })
          )}
        </div>
      )}

      {showImport && <ImportModal onClose={() => setShowImport(false)} />}
      {showCreateGroup && <CreateGroupModal onClose={() => setShowCreateGroup(false)} />}
      {drawerBeneficiaryId && (
        <BeneficiaryDrawer
          beneficiaryId={drawerBeneficiaryId}
          onClose={() => setDrawerBeneficiaryId(null)}
        />
      )}
    </div>
  )
}
