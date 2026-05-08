'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useParams } from 'next/navigation'
import { logsApi } from '@/lib/api'
import { formatDate, solanaExplorerUrl, cn } from '@/lib/utils'
import { ExternalLink } from 'lucide-react'

type LogTab = 'AUDIT' | 'TOKEN_TX' | 'REDEMPTIONS'

interface AuditLog {
  id: string
  action: string
  entityType: string
  entityId?: string
  details?: string
  createdAt: string
  user?: { name: string }
}

interface TokenTx {
  id: string
  amount: number
  txSignature?: string
  type: string
  createdAt: string
  beneficiary?: { name: string }
  inkind?: { name: string }
}

interface Redemption {
  id: string
  amount: number
  txSignature?: string
  redeemedAt: string
  beneficiary?: { name: string }
  vendor?: { name: string }
}

const actionColors: Record<string, string> = {
  PHASE_ACTIVATED: 'bg-green-100 text-green-700',
  TRIGGER_FIRED: 'bg-red-100 text-red-700',
  INKIND_ASSIGNED: 'bg-blue-100 text-blue-700',
  BENEFICIARY_ADDED: 'bg-purple-100 text-purple-700',
  WALLET_CREATED: 'bg-cyan-100 text-cyan-700',
  FORCE_ACTIVATED: 'bg-orange-100 text-orange-700',
}

export default function ActivitiesPage() {
  const { id } = useParams<{ id: string }>()
  const [tab, setTab] = useState<LogTab>('AUDIT')

  const { data: auditLogs, isLoading: auditLoading } = useQuery<AuditLog[]>({
    queryKey: ['audit-logs-full', id],
    queryFn: async () => {
      const res = await logsApi.audit({ projectId: id })
      return res.data
    },
    enabled: tab === 'AUDIT' && !!id,
  })

  const { data: tokenTxs, isLoading: txLoading } = useQuery<TokenTx[]>({
    queryKey: ['token-txs', id],
    queryFn: async () => {
      const res = await logsApi.tokenTx({ projectId: id })
      return res.data
    },
    enabled: tab === 'TOKEN_TX' && !!id,
  })

  const { data: redemptions, isLoading: redemptionLoading } = useQuery<Redemption[]>({
    queryKey: ['redemptions', id],
    queryFn: async () => {
      const res = await logsApi.redemptions({ projectId: id })
      return res.data
    },
    enabled: tab === 'REDEMPTIONS' && !!id,
  })

  return (
    <div className="p-6 max-w-5xl space-y-5">
      <h2 className="text-lg font-semibold text-slate-800">Activities</h2>

      <div className="flex gap-1 bg-slate-100 rounded-lg p-1 w-fit">
        {(['AUDIT', 'TOKEN_TX', 'REDEMPTIONS'] as LogTab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={cn(
              'px-3 py-1.5 rounded-md text-sm font-medium transition-colors',
              tab === t ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'
            )}
          >
            {t === 'AUDIT' ? 'Audit Log' : t === 'TOKEN_TX' ? 'Token Transactions' : 'Redemptions'}
          </button>
        ))}
      </div>

      {tab === 'AUDIT' && (
        <div className="space-y-2">
          {auditLoading ? (
            <div className="text-center py-10 text-slate-400">Loading…</div>
          ) : !auditLogs?.length ? (
            <div className="text-center py-10 text-slate-400">No audit logs</div>
          ) : (
            auditLogs.map((log) => (
              <div key={log.id} className="bg-white rounded-xl border border-slate-200 p-4 flex items-start gap-3">
                <span className={cn(
                  'text-xs px-2 py-0.5 rounded font-medium flex-shrink-0',
                  actionColors[log.action] ?? 'bg-slate-100 text-slate-500'
                )}>
                  {log.action}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-slate-700">
                    <span className="font-medium">{log.entityType}</span>
                    {log.details ? ` · ${log.details}` : ''}
                  </p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {log.user?.name ?? 'system'} · {formatDate(log.createdAt)}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'TOKEN_TX' && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50">
                <th className="text-left px-5 py-3 font-medium text-slate-600">Beneficiary</th>
                <th className="text-left px-5 py-3 font-medium text-slate-600">InKind</th>
                <th className="text-left px-5 py-3 font-medium text-slate-600">Amount</th>
                <th className="text-left px-5 py-3 font-medium text-slate-600">Type</th>
                <th className="text-left px-5 py-3 font-medium text-slate-600">Date</th>
                <th className="text-left px-5 py-3 font-medium text-slate-600">Tx</th>
              </tr>
            </thead>
            <tbody>
              {txLoading ? (
                <tr><td colSpan={6} className="text-center py-10 text-slate-400">Loading…</td></tr>
              ) : !tokenTxs?.length ? (
                <tr><td colSpan={6} className="text-center py-10 text-slate-400">No transactions</td></tr>
              ) : (
                tokenTxs.map((tx) => (
                  <tr key={tx.id} className="border-b border-slate-50 hover:bg-slate-50">
                    <td className="px-5 py-3 text-slate-700">{tx.beneficiary?.name ?? '—'}</td>
                    <td className="px-5 py-3 text-slate-500">{tx.inkind?.name ?? '—'}</td>
                    <td className="px-5 py-3 font-medium text-slate-800">{tx.amount}</td>
                    <td className="px-5 py-3">
                      <span className="text-xs bg-blue-50 text-blue-700 px-1.5 py-0.5 rounded">{tx.type}</span>
                    </td>
                    <td className="px-5 py-3 text-slate-400">{formatDate(tx.createdAt)}</td>
                    <td className="px-5 py-3">
                      {tx.txSignature ? (
                        <a
                          href={solanaExplorerUrl(tx.txSignature)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1 text-blue-600 hover:underline font-mono text-xs"
                        >
                          {tx.txSignature.slice(0, 10)}… <ExternalLink size={10} />
                        </a>
                      ) : '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'REDEMPTIONS' && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50">
                <th className="text-left px-5 py-3 font-medium text-slate-600">Beneficiary</th>
                <th className="text-left px-5 py-3 font-medium text-slate-600">Vendor</th>
                <th className="text-left px-5 py-3 font-medium text-slate-600">Amount</th>
                <th className="text-left px-5 py-3 font-medium text-slate-600">Redeemed At</th>
                <th className="text-left px-5 py-3 font-medium text-slate-600">Tx</th>
              </tr>
            </thead>
            <tbody>
              {redemptionLoading ? (
                <tr><td colSpan={5} className="text-center py-10 text-slate-400">Loading…</td></tr>
              ) : !redemptions?.length ? (
                <tr><td colSpan={5} className="text-center py-10 text-slate-400">No redemptions</td></tr>
              ) : (
                redemptions.map((r) => (
                  <tr key={r.id} className="border-b border-slate-50 hover:bg-slate-50">
                    <td className="px-5 py-3 text-slate-700">{r.beneficiary?.name ?? '—'}</td>
                    <td className="px-5 py-3 text-slate-500">{r.vendor?.name ?? '—'}</td>
                    <td className="px-5 py-3 font-medium text-slate-800">{r.amount}</td>
                    <td className="px-5 py-3 text-slate-400">{formatDate(r.redeemedAt)}</td>
                    <td className="px-5 py-3">
                      {r.txSignature ? (
                        <a
                          href={solanaExplorerUrl(r.txSignature)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1 text-blue-600 hover:underline font-mono text-xs"
                        >
                          {r.txSignature.slice(0, 10)}… <ExternalLink size={10} />
                        </a>
                      ) : '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
