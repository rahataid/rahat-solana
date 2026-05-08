import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatDate(date: string | Date) {
  return new Date(date).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function truncate(str: string, n = 20) {
  return str.length > n ? str.slice(0, n) + '...' : str
}

export function solanaExplorerUrl(sig: string, network = 'devnet') {
  return `https://explorer.solana.com/tx/${sig}?cluster=${network}`
}
