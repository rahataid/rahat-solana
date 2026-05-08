'use client'

import { useQuery } from '@tanstack/react-query'
import { beneficiaryApi, logsApi } from '@/lib/api'
import { cn, formatDate, solanaExplorerUrl } from '@/lib/utils'
import { X, Wallet, ExternalLink, Package, RefreshCw } from 'lucide-react'

interface BeneficiaryDrawerProps {
  beneficiaryId: string
  onClose: () => void
}

const inkindStatusColors: Record<string, string> = {
  ASSIGNED: 'bg-blue-100 text-blue-700',
  REDEEMABLE: 'bg-amber-100 text-amber-700',
  REDEEMED: 'bg-green-100 text-green-700',
}

export function BeneficiaryDrawer({ beneficiaryId, onClose }: BeneficiaryDrawerProps) {
  const { data: beneficiary, isLoading } = useQuery({
    queryKey: ['beneficiary', beneficiaryId],
    queryFn: async () => {
      const res = await beneficiaryApi.get(beneficiaryId)
      return res.data as {
        id: string
        name: string
        govtId: string
        phone?: string
        age?: number
        address?: string
        source: string
        walletAddress?: string
        groups?: Array<{ id: string; name: string }>
        projectBeneficiaries?: Array<{
          projectId: string
          status: string
          project?: { name: string }
        }>
        inkindAssignments?: Array<{
          id: string
          status: string
          quantity: number
          assignedAt: string
          inkind?: { name: string; type: string }
        }>
      }
    },
  })

  const { data: tokenTxs } = useQuery({
    queryKey: ['token-txs', beneficiaryId],
    queryFn: async () => {
      const res = await logsApi.tokenTx({ beneficiaryId })
      return res.data as Array<{
        id: string
        txSignature?: string
        amount: number
        type: string
        createdAt: string
      }>
    },
  })

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/30 z-40"
        onClick={onClose}
      />
      {/* Drawer */}
      <div className="fixed right-0 top-0 h-full w-full max-w-lg bg-white z-50 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 flex-shrink-0">
          <h2 className="text-lg font-semibold text-slate-800">Beneficiary Profile</h2>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100"
          >
            <X size={18} />
          </button>
        </div>

        {isLoading ? (
          <div className="flex-1 flex items-center justify-center text-slate-400">Loading…</div>
        ) : !beneficiary ? (
          <div className="flex-1 flex items-center justify-center text-slate-400">Not found</div>
        ) : (
          <div className="flex-1 overflow-y-auto">
            {/* Profile */}
            <div className="px-6 py-5 border-b border-slate-100">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0">
                  <span className="text-blue-700 font-semibold text-lg">
                    {beneficiary.name.charAt(0).toUpperCase()}
                  </span>
                </div>
                <div className="flex-1">
                  <h3 className="text-lg font-semibold text-slate-800">{beneficiary.name}</h3>
                  <p className="text-sm text-slate-500 font-mono">{beneficiary.govtId}</p>
                  <div className="flex items-center gap-2 mt-1.5">
                    <span className={cn(
                      'text-xs px-2 py-0.5 rounded-full font-medium',
                      beneficiary.source === 'WALK_IN' ? 'bg-purple-100 text-purple-700' : 'bg-slate-100 text-slate-600'
                    )}>
                      {beneficiary.source}
                    </span>
                    {beneficiary.walletAddress ? (
                      <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-medium flex items-center gap-1">
                        <Wallet size={10} /> Wallet Created
                      </span>
                    ) : (
                      <span className="text-xs bg-slate-100 text-slate-400 px-2 py-0.5 rounded-full">
                        No Wallet
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-x-4 gap-y-2 mt-4 text-sm">
                {beneficiary.phone && (
                  <>
                    <span className="text-slate-500">Phone</span>
                    <span className="text-slate-800">{beneficiary.phone}</span>
                  </>
                )}
                {beneficiary.age && (
                  <>
                    <span className="text-slate-500">Age</span>
                    <span className="text-slate-800">{beneficiary.age}</span>
                  </>
                )}
                {beneficiary.address && (
                  <>
                    <span className="text-slate-500">Address</span>
                    <span className="text-slate-800">{beneficiary.address}</span>
                  </>
                )}
                {beneficiary.walletAddress && (
                  <>
                    <span className="text-slate-500">Wallet</span>
                    <a
                      href={`https://explorer.solana.com/address/${beneficiary.walletAddress}?cluster=devnet`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-600 hover:underline font-mono text-xs flex items-center gap-1 truncate"
                    >
                      {beneficiary.walletAddress.slice(0, 20)}… <ExternalLink size={10} />
                    </a>
                  </>
                )}
              </div>
            </div>

            {/* Groups */}
            {(beneficiary.groups?.length ?? 0) > 0 && (
              <div className="px-6 py-4 border-b border-slate-100">
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Groups</p>
                <div className="flex flex-wrap gap-2">
                  {beneficiary.groups!.map((g) => (
                    <span key={g.id} className="text-xs bg-blue-50 text-blue-700 border border-blue-100 px-2.5 py-1 rounded-full">
                      {g.name}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Assigned Projects */}
            {(beneficiary.projectBeneficiaries?.length ?? 0) > 0 && (
              <div className="px-6 py-4 border-b border-slate-100">
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Assigned Projects</p>
                <div className="space-y-1.5">
                  {beneficiary.projectBeneficiaries!.map((pb) => (
                    <div key={pb.projectId} className="flex items-center justify-between">
                      <span className="text-sm text-slate-700">{pb.project?.name ?? pb.projectId}</span>
                      <span className={cn(
                        'text-xs px-2 py-0.5 rounded-full font-medium',
                        pb.status === 'ACTIVE' ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-500'
                      )}>
                        {pb.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* InKind Assignments */}
            <div className="px-6 py-4 border-b border-slate-100">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">
                InKind Assignments
              </p>
              {!beneficiary.inkindAssignments?.length ? (
                <p className="text-sm text-slate-400">No inkind assignments</p>
              ) : (
                <div className="space-y-2">
                  {beneficiary.inkindAssignments.map((a) => (
                    <div key={a.id} className="flex items-center justify-between p-2.5 bg-slate-50 rounded-lg">
                      <div className="flex items-center gap-2">
                        <Package size={14} className="text-slate-400" />
                        <div>
                          <p className="text-sm text-slate-700 font-medium">{a.inkind?.name}</p>
                          <p className="text-xs text-slate-400">
                            Qty: {a.quantity} · {formatDate(a.assignedAt)}
                          </p>
                        </div>
                      </div>
                      <span className={cn(
                        'text-xs px-2 py-0.5 rounded-full font-medium',
                        inkindStatusColors[a.status] ?? 'bg-slate-100 text-slate-500'
                      )}>
                        {a.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Token Transaction History */}
            <div className="px-6 py-4">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">
                Token Transaction History
              </p>
              {!tokenTxs?.length ? (
                <p className="text-sm text-slate-400">No token transactions on-chain yet</p>
              ) : (
                <div className="space-y-2">
                  {tokenTxs.map((tx) => (
                    <div key={tx.id} className="flex items-center justify-between p-2.5 bg-slate-50 rounded-lg">
                      <div className="flex items-center gap-2">
                        <RefreshCw size={13} className="text-slate-400" />
                        <div>
                          <p className="text-xs font-medium text-slate-700">{tx.type}</p>
                          <p className="text-xs text-slate-400">{formatDate(tx.createdAt)}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-semibold text-slate-800">{tx.amount}</p>
                        {tx.txSignature && (
                          <a
                            href={solanaExplorerUrl(tx.txSignature)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-0.5 text-xs text-blue-600 hover:underline font-mono"
                          >
                            {tx.txSignature.slice(0, 10)}… <ExternalLink size={9} />
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </>
  )
}
