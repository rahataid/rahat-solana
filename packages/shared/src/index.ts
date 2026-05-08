// Re-export all Prisma enums and types
export * from '@rahat/db'

// ─── API Response wrappers ────────────────────────────────────────────────────
export interface ApiResponse<T> {
  data: T
  message?: string
}

export interface PaginatedResponse<T> {
  data: T[]
  total: number
  page: number
  limit: number
}

// ─── Auth ─────────────────────────────────────────────────────────────────────
export interface LoginDto {
  email: string
  password: string
}

export interface AuthResponse {
  accessToken: string
  user: {
    id: string
    name: string
    email: string
    role: string
  }
}

// ─── WebSocket Events ─────────────────────────────────────────────────────────
export type WsEventName =
  | 'TRIGGER_THRESHOLD_MET'
  | 'PHASE_ACTIVATED'
  | 'INKIND_ASSIGNED'
  | 'WALLET_CREATED'
  | 'IMPORT_COMPLETE'

export interface WsEvent<T = unknown> {
  event: WsEventName
  data: T
}

export interface TriggerThresholdMetEvent {
  triggerId: string
  projectId: string
  triggerName: string
  sensorValue: number
  threshold: number
}

export interface PhaseActivatedEvent {
  projectId: string
  phaseId: string
  phaseName: string
  triggeredBy: string
}

export interface ImportCompleteEvent {
  created: number
  skipped: number
  groups: number
}

// ─── Excel import row ─────────────────────────────────────────────────────────
export interface BeneficiaryImportRow {
  name: string
  address: string
  phone: string
  age: number
  govtId: string
  groupName: string
}

export interface ImportResult {
  created: number
  skipped: number
  errors: { row: number; reason: string }[]
  groupsCreated: number
}

// ─── Vendor redemption ────────────────────────────────────────────────────────
export interface RedeemDto {
  beneficiaryId: string
  inkindAssignmentId: string
}

export interface RedemptionResult {
  success: boolean
  txSig: string
  redeemedAt: string
}
