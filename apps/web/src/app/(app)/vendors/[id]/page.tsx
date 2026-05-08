'use client'

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useParams, useRouter } from 'next/navigation'
import { vendorApi, projectsApi } from '@/lib/api'
import { cn, formatDate } from '@/lib/utils'
import { ArrowLeft, Store, ExternalLink, Plus } from 'lucide-react'
import { toast } from 'sonner'

interface Vendor {
  id: string
  name: string
  phone?: string
  address?: string
  walletAddress?: string
  isActive: boolean
  createdAt: string
  vendorProjects?: Array<{ project: { id: string; name: string } }>
}

interface Project { id: string; name: string }

function AssignProjectsModal({ vendor, onClose }: { vendor: Vendor; onClose: () => void }) {
  const queryClient = useQueryClient()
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
      queryClient.invalidateQueries({ queryKey: ['vendor', vendor.id] })
      queryClient.invalidateQueries({ queryKey: ['vendors'] })
      toast.success('Projects assigned')
      onClose()
    },
    onError: () => toast.error('Failed to assign projects'),
  })

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl w-full max-w-sm p-6 shadow-2xl">
        <h2 className="text-lg font-semibold text-slate-800 mb-4">Assign Projects</h2>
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

export default function VendorDetailPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const queryClient = useQueryClient()
  const [showAssign, setShowAssign] = useState(false)

  const { data: vendor, isLoading } = useQuery<Vendor>({
    queryKey: ['vendor', id],
    queryFn: async () => {
      const res = await vendorApi.get(id)
      return res.data
    },
    enabled: !!id,
  })

  const deactivateMutation = useMutation({
    mutationFn: () => vendorApi.update(id, { isActive: !vendor?.isActive }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['vendor', id] })
      queryClient.invalidateQueries({ queryKey: ['vendors'] })
      toast.success(vendor?.isActive ? 'Vendor deactivated' : 'Vendor reactivated')
    },
    onError: () => toast.error('Failed to update vendor'),
  })

  if (isLoading) {
    return (
      <div className="p-8 flex items-center justify-center text-slate-400">Loading…</div>
    )
  }

  if (!vendor) {
    return (
      <div className="p-8 text-center text-slate-400">Vendor not found</div>
    )
  }

  return (
    <div className="p-8 max-w-3xl space-y-6">
      {/* Back */}
      <button
        onClick={() => router.back()}
        className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-700"
      >
        <ArrowLeft size={15} /> Back to Vendors
      </button>

      {/* Header */}
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 bg-blue-100 rounded-xl flex items-center justify-center flex-shrink-0">
            <Store size={24} className="text-blue-600" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-800">{vendor.name}</h1>
            <div className="flex items-center gap-2 mt-1">
              <span className={cn(
                'text-xs px-2 py-0.5 rounded-full font-medium',
                vendor.isActive ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-400'
              )}>
                {vendor.isActive ? 'Active' : 'Inactive'}
              </span>
              <span className="text-xs text-slate-400">Member since {formatDate(vendor.createdAt)}</span>
            </div>
          </div>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setShowAssign(true)}
            className="flex items-center gap-1.5 border border-slate-300 text-slate-700 px-3 py-2 rounded-lg text-sm hover:bg-slate-50"
          >
            <Plus size={14} /> Assign Projects
          </button>
          <button
            onClick={() => deactivateMutation.mutate()}
            disabled={deactivateMutation.isPending}
            className={cn(
              'px-3 py-2 rounded-lg text-sm font-medium',
              vendor.isActive
                ? 'text-red-600 border border-red-200 hover:bg-red-50'
                : 'text-green-600 border border-green-200 hover:bg-green-50'
            )}
          >
            {vendor.isActive ? 'Deactivate' : 'Reactivate'}
          </button>
        </div>
      </div>

      {/* Profile Details */}
      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <h2 className="text-sm font-semibold text-slate-600 uppercase tracking-wide mb-4">Profile</h2>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
          <dt className="text-slate-500">Phone</dt>
          <dd className="text-slate-800">{vendor.phone ?? '—'}</dd>
          <dt className="text-slate-500">Address</dt>
          <dd className="text-slate-800">{vendor.address ?? '—'}</dd>
          <dt className="text-slate-500">Wallet Address</dt>
          <dd>
            {vendor.walletAddress ? (
              <a
                href={`https://explorer.solana.com/address/${vendor.walletAddress}?cluster=devnet`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 text-blue-600 hover:underline font-mono text-xs"
              >
                {vendor.walletAddress.slice(0, 24)}… <ExternalLink size={10} />
              </a>
            ) : (
              <span className="text-slate-400">Not provided</span>
            )}
          </dd>
        </dl>
      </div>

      {/* Assigned Projects */}
      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <h2 className="text-sm font-semibold text-slate-600 uppercase tracking-wide mb-4">
          Assigned Projects ({vendor.vendorProjects?.length ?? 0})
        </h2>
        {!vendor.vendorProjects?.length ? (
          <p className="text-sm text-slate-400">No projects assigned yet.</p>
        ) : (
          <div className="space-y-2">
            {vendor.vendorProjects.map((vp) => (
              <div
                key={vp.project.id}
                className="flex items-center justify-between p-3 bg-slate-50 rounded-lg"
              >
                <span className="text-sm font-medium text-slate-700">{vp.project.name}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Token Received Log (placeholder) */}
      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <h2 className="text-sm font-semibold text-slate-600 uppercase tracking-wide mb-3">
          Token Received Log
        </h2>
        <p className="text-sm text-slate-400">
          Token redemption history will appear here once Solana integration is live.
        </p>
      </div>

      {showAssign && vendor && (
        <AssignProjectsModal vendor={vendor} onClose={() => setShowAssign(false)} />
      )}
    </div>
  )
}
