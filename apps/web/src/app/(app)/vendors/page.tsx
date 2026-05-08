'use client'

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { vendorApi, projectsApi } from '@/lib/api'
import { cn } from '@/lib/utils'
import { Plus, Store } from 'lucide-react'
import { toast } from 'sonner'
import Link from 'next/link'

interface Vendor {
  id: string
  name: string
  phone?: string
  address?: string
  walletAddress?: string
  isActive: boolean
  vendorProjects?: Array<{ project: { name: string } }>
}

interface Project { id: string; name: string }

function CreateVendorModal({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient()
  const [form, setForm] = useState({ name: '', phone: '', address: '', walletAddress: '' })

  const mutation = useMutation({
    mutationFn: (data: typeof form) => vendorApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vendors'] })
      toast.success('Vendor added')
      onClose()
    },
    onError: () => toast.error('Failed to add vendor'),
  })

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-2xl">
        <h2 className="text-lg font-semibold text-slate-800 mb-5">Add Vendor</h2>
        <div className="space-y-3">
          {[
            { key: 'name', label: 'Name', required: true },
            { key: 'phone', label: 'Phone', required: false },
            { key: 'address', label: 'Address', required: false },
            { key: 'walletAddress', label: 'Solana Wallet Address', required: false },
          ].map(({ key, label, required }) => (
            <div key={key}>
              <label className="block text-sm font-medium text-slate-700 mb-1">{label} {required && '*'}</label>
              <input
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                value={(form as Record<string, string>)[key]}
                onChange={(e) => setForm({ ...form, [key]: e.target.value })}
              />
            </div>
          ))}
        </div>
        <div className="flex gap-3 mt-5">
          <button onClick={onClose} className="flex-1 border border-slate-300 rounded-lg py-2 text-sm text-slate-700 hover:bg-slate-50">Cancel</button>
          <button
            onClick={() => mutation.mutate(form)}
            disabled={!form.name || mutation.isPending}
            className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white rounded-lg py-2 text-sm font-medium"
          >
            {mutation.isPending ? 'Adding…' : 'Add Vendor'}
          </button>
        </div>
      </div>
    </div>
  )
}

function AssignProjectsModal({ vendor, onClose }: { vendor: Vendor; onClose: () => void }) {
  const queryClient = useQueryClient()
  const existingProjects = vendor.vendorProjects?.map((vp) => vp.project.name) ?? []
  const [selected, setSelected] = useState<string[]>([])

  const { data: projects } = useQuery<Project[]>({
    queryKey: ['projects'],
    queryFn: async () => {
      const res = await projectsApi.list()
      return res.data
    },
  })

  const mutation = useMutation({
    mutationFn: () => vendorApi.assignToProjects(vendor.id, selected),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vendors'] })
      toast.success('Projects assigned')
      onClose()
    },
    onError: () => toast.error('Failed to assign projects'),
  })

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl w-full max-w-sm p-6 shadow-2xl">
        <h2 className="text-lg font-semibold text-slate-800 mb-1">Assign Projects</h2>
        <p className="text-sm text-slate-500 mb-4">{vendor.name}</p>
        <div className="space-y-2 max-h-64 overflow-y-auto">
          {projects?.map((p) => (
            <label key={p.id} className="flex items-center gap-3 p-2 hover:bg-slate-50 rounded-lg cursor-pointer">
              <input
                type="checkbox"
                checked={selected.includes(p.id)}
                onChange={(e) =>
                  setSelected(e.target.checked ? [...selected, p.id] : selected.filter((s) => s !== p.id))
                }
                className="rounded"
              />
              <span className="text-sm text-slate-700">{p.name}</span>
            </label>
          ))}
        </div>
        <div className="flex gap-3 mt-5">
          <button onClick={onClose} className="flex-1 border border-slate-300 rounded-lg py-2 text-sm text-slate-700 hover:bg-slate-50">Cancel</button>
          <button
            onClick={() => mutation.mutate()}
            disabled={!selected.length || mutation.isPending}
            className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white rounded-lg py-2 text-sm font-medium"
          >
            {mutation.isPending ? 'Assigning…' : 'Assign'}
          </button>
        </div>
      </div>
    </div>
  )
}

export default function VendorsPage() {
  const [showCreate, setShowCreate] = useState(false)
  const [assigningVendor, setAssigningVendor] = useState<Vendor | null>(null)

  const { data: vendors, isLoading } = useQuery<Vendor[]>({
    queryKey: ['vendors'],
    queryFn: async () => {
      const res = await vendorApi.list()
      return res.data
    },
  })

  return (
    <div className="p-8 max-w-6xl space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Vendors</h1>
          <p className="text-sm text-slate-500 mt-1">Manage vendor accounts and project assignments</p>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 rounded-lg text-sm font-medium"
        >
          <Plus size={15} /> Add Vendor
        </button>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50">
              <th className="text-left px-5 py-3 font-medium text-slate-600">Name</th>
              <th className="text-left px-5 py-3 font-medium text-slate-600">Phone</th>
              <th className="text-left px-5 py-3 font-medium text-slate-600">Address</th>
              <th className="text-left px-5 py-3 font-medium text-slate-600">Wallet Address</th>
              <th className="text-left px-5 py-3 font-medium text-slate-600">Status</th>
              <th className="text-left px-5 py-3 font-medium text-slate-600">Assigned Projects</th>
              <th className="px-5 py-3" />
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr><td colSpan={7} className="text-center py-10 text-slate-400">Loading…</td></tr>
            ) : !vendors?.length ? (
              <tr><td colSpan={7} className="text-center py-10 text-slate-400">No vendors yet</td></tr>
            ) : (
              vendors.map((v) => (
                <tr key={v.id} className="border-b border-slate-50 hover:bg-slate-50">
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-2">
                      <Store size={14} className="text-slate-400" />
                      <Link
                        href={`/vendors/${v.id}`}
                        className="font-medium text-blue-700 hover:underline"
                      >
                        {v.name}
                      </Link>
                    </div>
                  </td>
                  <td className="px-5 py-3 text-slate-500">{v.phone ?? '—'}</td>
                  <td className="px-5 py-3 text-slate-500">{v.address ?? '—'}</td>
                  <td className="px-5 py-3 text-slate-500 font-mono text-xs">
                    {v.walletAddress ? `${v.walletAddress.slice(0, 16)}…` : '—'}
                  </td>
                  <td className="px-5 py-3">
                    <span className={cn('text-xs px-2 py-0.5 rounded-full font-medium',
                      v.isActive ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-400'
                    )}>
                      {v.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-slate-500 text-xs">
                    {v.vendorProjects?.map((vp) => vp.project.name).join(', ') || '—'}
                  </td>
                  <td className="px-5 py-3">
                    <button
                      onClick={() => setAssigningVendor(v)}
                      className="text-xs text-blue-600 hover:underline"
                    >
                      Assign Projects
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {showCreate && <CreateVendorModal onClose={() => setShowCreate(false)} />}
      {assigningVendor && (
        <AssignProjectsModal vendor={assigningVendor} onClose={() => setAssigningVendor(null)} />
      )}
    </div>
  )
}
