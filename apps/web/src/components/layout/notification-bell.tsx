'use client'

import { useState, useEffect, useRef } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Bell } from 'lucide-react'
import { notificationApi } from '@/lib/api'
import { formatDate } from '@/lib/utils'
import { cn } from '@/lib/utils'
import { useRouter } from 'next/navigation'
import { io, Socket } from 'socket.io-client'

const typeStyles: Record<string, string> = {
  TRIGGER_THRESHOLD_MET: 'bg-yellow-100 text-yellow-800 border-yellow-200',
  PHASE_ACTIVATED: 'bg-red-100 text-red-800 border-red-200',
  IMPORT_COMPLETE: 'bg-green-100 text-green-800 border-green-200',
  INKIND_ASSIGNED: 'bg-blue-100 text-blue-800 border-blue-200',
  WALLET_CREATED: 'bg-purple-100 text-purple-800 border-purple-200',
}

interface Notification {
  id: string
  type: string
  title: string
  message: string
  isRead: boolean
  projectId?: string
  createdAt: string
}

export function NotificationBell() {
  const [open, setOpen] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)
  const router = useRouter()
  const queryClient = useQueryClient()

  const { data } = useQuery<Notification[]>({
    queryKey: ['notifications'],
    queryFn: async () => {
      const res = await notificationApi.list()
      return res.data
    },
    refetchInterval: 30000,
  })

  const markAllMutation = useMutation({
    mutationFn: () => notificationApi.markAllRead(),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  })

  const markOneMutation = useMutation({
    mutationFn: (id: string) => notificationApi.markRead(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  })

  // WebSocket real-time notifications
  useEffect(() => {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000'
    const socket: Socket = io(`${apiUrl}/events`, { transports: ['websocket'] })

    socket.on('connect', () => console.log('WS connected'))

    const wsEvents = [
      'TRIGGER_THRESHOLD_MET',
      'PHASE_ACTIVATED',
      'INKIND_ASSIGNED',
      'WALLET_CREATED',
      'IMPORT_COMPLETE',
    ]
    wsEvents.forEach((ev) => {
      socket.on(ev, () => {
        queryClient.invalidateQueries({ queryKey: ['notifications'] })
      })
    })

    return () => { socket.disconnect() }
  }, [queryClient])

  // Click outside to close
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const notifications = data ?? []
  const unread = notifications.filter((n) => !n.isRead).length

  const handleClick = (n: Notification) => {
    if (!n.isRead) markOneMutation.mutate(n.id)
    if (n.projectId) router.push(`/projects/${n.projectId}`)
    setOpen(false)
  }

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={() => setOpen(!open)}
        className="relative p-2 text-slate-500 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors"
      >
        <Bell size={20} />
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] bg-red-500 text-white text-xs rounded-full flex items-center justify-center px-1">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 w-96 bg-white rounded-xl shadow-xl border border-slate-200 z-50 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
            <h3 className="font-semibold text-sm text-slate-800">Notifications</h3>
            {unread > 0 && (
              <button
                onClick={() => markAllMutation.mutate()}
                className="text-xs text-blue-600 hover:underline"
              >
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto">
            {notifications.length === 0 ? (
              <p className="text-sm text-slate-500 text-center py-8">No notifications</p>
            ) : (
              notifications.slice(0, 20).map((n) => (
                <button
                  key={n.id}
                  onClick={() => handleClick(n)}
                  className={cn(
                    'w-full text-left px-4 py-3 border-b border-slate-50 hover:bg-slate-50 transition-colors',
                    !n.isRead && 'bg-blue-50'
                  )}
                >
                  <div className="flex items-start gap-2">
                    <span
                      className={cn(
                        'text-xs px-1.5 py-0.5 rounded border font-medium flex-shrink-0',
                        typeStyles[n.type] ?? 'bg-slate-100 text-slate-700 border-slate-200'
                      )}
                    >
                      {n.type.replace(/_/g, ' ')}
                    </span>
                    {!n.isRead && (
                      <span className="w-1.5 h-1.5 rounded-full bg-blue-500 flex-shrink-0 mt-1.5" />
                    )}
                  </div>
                  <p className="text-sm font-medium text-slate-800 mt-1">{n.title}</p>
                  <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">{n.message}</p>
                  <p className="text-xs text-slate-400 mt-1">{formatDate(n.createdAt)}</p>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  )
}
