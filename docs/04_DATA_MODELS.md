# 04 — Data Models

All models are PostgreSQL tables managed by Prisma ORM.

---

## Beneficiary

```prisma
model Beneficiary {
  id                  String    @id @default(cuid())
  name                String
  address             String
  phone               String
  age                 Int
  govtId              String    @unique
  source              BeneficiarySource  @default(EXCEL_IMPORT)

  // Solana
  walletAddress       String?   @unique
  encryptedPrivateKey String?   // AES-256 encrypted, custodial

  // Relations
  groupId             String?
  group               Group?    @relation(fields: [groupId], references: [id])
  projectAssignments  ProjectBeneficiary[]
  inkindAssignments   InKindAssignment[]
  tokenTransactions   TokenTransaction[]

  createdAt           DateTime  @default(now())
  updatedAt           DateTime  @updatedAt
}

enum BeneficiarySource {
  EXCEL_IMPORT
  WALK_IN
  MANUAL
}
```

---

## Group

```prisma
model Group {
  id            String        @id @default(cuid())
  name          String        @unique
  description   String?
  beneficiaries Beneficiary[]
  projects      ProjectGroup[]
  createdAt     DateTime      @default(now())
}
```

---

## Project

```prisma
model Project {
  id            String         @id @default(cuid())
  name          String
  type          ProjectType
  description   String?
  status        ProjectStatus  @default(DRAFT)
  coverageArea  String?

  // Solana treasury (server-side keypair that mints/sends tokens)
  treasuryAddress          String?
  encryptedTreasuryPrivKey String?

  // Relations
  sensorId      String?
  sensor        Sensor?        @relation(fields: [sensorId], references: [id])
  groups        ProjectGroup[]
  beneficiaries ProjectBeneficiary[]
  phases        Phase[]
  triggers      Trigger[]
  inkinds       InKind[]

  createdAt     DateTime       @default(now())
  updatedAt     DateTime       @updatedAt
}

enum ProjectType {
  FLOOD
  HEATWAVE
  CUSTOM
}

enum ProjectStatus {
  DRAFT
  ACTIVE
  COMPLETED
  ARCHIVED
}
```

---

## ProjectGroup (join table)

```prisma
model ProjectGroup {
  projectId   String
  groupId     String
  assignedAt  DateTime  @default(now())
  assignedBy  String    // userId

  project     Project   @relation(fields: [projectId], references: [id])
  group       Group     @relation(fields: [groupId], references: [id])

  @@id([projectId, groupId])
}
```

---

## ProjectBeneficiary (join table — for walk-ins and direct assignments)

```prisma
model ProjectBeneficiary {
  projectId       String
  beneficiaryId   String
  assignedAt      DateTime  @default(now())
  source          BeneficiarySource

  project         Project       @relation(fields: [projectId], references: [id])
  beneficiary     Beneficiary   @relation(fields: [beneficiaryId], references: [id])

  @@id([projectId, beneficiaryId])
}
```

---

## Sensor

```prisma
model Sensor {
  id          String    @id @default(cuid())
  name        String
  location    String
  type        SensorType
  description String?
  isActive    Boolean   @default(true)

  projects    Project[]
  readings    SensorReading[]
}

enum SensorType {
  RIVER_GAUGE
  HEAT_INDEX
  RAINFALL
  CUSTOM
}
```

---

## SensorReading (dummy data seeded here)

```prisma
model SensorReading {
  id        String    @id @default(cuid())
  sensorId  String
  metric    String    // e.g., "water_level_meters", "heat_index_celsius"
  value     Float
  unit      String
  recordedAt DateTime

  sensor    Sensor    @relation(fields: [sensorId], references: [id])
}
```

---

## Phase

```prisma
model Phase {
  id             String       @id @default(cuid())
  projectId      String
  name           String       // "Readiness", "Preparedness", "Activation"
  order          Int          // 1, 2, 3...
  status         PhaseStatus  @default(PENDING)
  isTriggerPhase Boolean      @default(false) // only one per project
  triggerLogic   TriggerLogic @default(OR)    // OR = any trigger fires; AND = all must fire
  activatedAt    DateTime?
  activatedBy    String?      // userId or "auto"

  project        Project      @relation(fields: [projectId], references: [id])
  triggers       Trigger[]
  auditLogs      AuditLog[]

  @@unique([projectId, order])
}

enum PhaseStatus {
  PENDING
  ACTIVE
  COMPLETED
}

enum TriggerLogic {
  OR   // phase activates when ANY one trigger fires
  AND  // phase activates only when ALL triggers have fired
}
```

---

## Trigger

```prisma
model Trigger {
  id            String        @id @default(cuid())
  projectId     String
  phaseId       String
  name          String
  sensorId      String
  metric        String        // e.g., "water_level_meters"
  operator      TriggerOp     // GT, GTE, LT, LTE, EQ
  thresholdValue Float
  type          TriggerType   // AUTOMATIC | MANUAL
  status        TriggerStatus @default(ARMED)
  firedAt       DateTime?
  firedValue    Float?        // sensor value at time of firing

  project       Project       @relation(fields: [projectId], references: [id])
  phase         Phase         @relation(fields: [phaseId], references: [id])
  sensor        Sensor        @relation(fields: [sensorId], references: [id])
  notifications Notification[]
}

enum TriggerOp {
  GT   // >
  GTE  // >=
  LT   // <
  LTE  // <=
  EQ   // ==
}

enum TriggerType {
  AUTOMATIC
  MANUAL
}

enum TriggerStatus {
  ARMED          // watching, threshold not met
  THRESHOLD_MET  // met but awaiting manual confirmation
  FIRED          // activated the phase
  DISMISSED      // admin dismissed (false alarm)
  DISARMED       // manually disarmed by admin
}
```

---

## InKind

```prisma
model InKind {
  id            String      @id @default(cuid())
  projectId     String
  name          String
  description   String?
  type          InKindType
  quantityPerBeneficiary Int  @default(1)
  totalStock    Int
  status        InKindStatus @default(DRAFT)

  project       Project     @relation(fields: [projectId], references: [id])
  assignments   InKindAssignment[]
}

enum InKindType {
  PRE_DEFINED
  WALK_IN
}

enum InKindStatus {
  DRAFT
  ASSIGNED
  DISBURSED
  PARTIALLY_REDEEMED
  FULLY_REDEEMED
}
```

---

## InKindAssignment

```prisma
model InKindAssignment {
  id              String             @id @default(cuid())
  inkindId        String
  beneficiaryId   String
  groupId         String?            // populated for PRE_DEFINED group assignments
  quantity        Int
  status          AssignmentStatus   @default(ASSIGNED)
  redeemedAt      DateTime?
  onChainTxSig    String?            // tx signature of token transfer

  inkind          InKind             @relation(fields: [inkindId], references: [id])
  beneficiary     Beneficiary        @relation(fields: [beneficiaryId], references: [id])
}

enum AssignmentStatus {
  ASSIGNED     // tokens in wallet, not yet redeemable
  REDEEMABLE   // phase activated, can go to vendor
  REDEEMED     // token transferred to vendor
  EXPIRED
}
```

---

## TokenTransaction

```prisma
model TokenTransaction {
  id              String    @id @default(cuid())
  beneficiaryId   String?
  vendorId        String?
  inkindId        String?
  projectId       String
  fromAddress     String
  toAddress       String
  amount          Int       // in RAHAT token units (1 unit = 1 inkind)
  txType          TxType
  onChainSig      String    @unique
  confirmedAt     DateTime?
  createdAt       DateTime  @default(now())

  beneficiary     Beneficiary?  @relation(fields: [beneficiaryId], references: [id])
}

enum TxType {
  MINT
  TRANSFER_TO_BENEFICIARY
  REDEMPTION_TO_VENDOR
}
```

---

## Vendor

```prisma
model Vendor {
  id            String    @id @default(cuid())
  name          String
  phone         String
  address       String
  walletAddress String?   @unique  // non-custodial — vendor provides their own
  isActive      Boolean   @default(true)
  projects      VendorProject[]
  redemptions   VendorRedemption[]
  createdAt     DateTime  @default(now())
}

model VendorProject {
  vendorId    String
  projectId   String
  vendor      Vendor    @relation(fields: [vendorId], references: [id])
  project     Project   @relation(fields: [projectId], references: [id])
  @@id([vendorId, projectId])
}
```

---

## VendorRedemption

Tracks every redemption event initiated from the vendor app. A redemption transfers RAHAT tokens from the beneficiary's wallet to the vendor's wallet.

```prisma
model VendorRedemption {
  id                   String    @id @default(cuid())
  vendorId             String
  beneficiaryId        String
  inkindAssignmentId   String    @unique  // one redemption per assignment
  projectId            String
  tokenAmount          Int
  onChainSig           String    @unique
  redeemedAt           DateTime  @default(now())

  vendor               Vendor         @relation(fields: [vendorId], references: [id])
  beneficiary          Beneficiary    @relation(fields: [beneficiaryId], references: [id])
  inkindAssignment     InKindAssignment @relation(fields: [inkindAssignmentId], references: [id])
}
```

**Vendor app API endpoints (same backend, different auth role):**

```
POST /vendor/auth/login              → returns JWT with role: VENDOR
POST /vendor/beneficiaries/walk-in   → register walk-in + create wallet + assign walk-in inkind
GET  /vendor/beneficiaries/:govtId   → look up beneficiary by govt ID (for PRE_DEFINED)
GET  /vendor/beneficiaries/:id/inkinds → list redeemable assignments for a beneficiary
POST /vendor/redeem                  → execute redemption (transfer token, mark REDEEMED)
```

**Redemption API payload:**
```typescript
POST /vendor/redeem
{
  beneficiaryId: string,
  inkindAssignmentId: string,
  vendorId: string,        // extracted from JWT
}
// Server verifies:
// 1. assignment.status === REDEEMABLE
// 2. vendor is authorized for this project
// 3. transfers tokens on-chain
// 4. creates VendorRedemption record
// 5. updates InKindAssignment.status → REDEEMED
```

---

## User (Auth + RBAC)

```prisma
model User {
  id            String    @id @default(cuid())
  name          String
  email         String    @unique
  passwordHash  String
  role          UserRole  @default(FIELD_WORKER)
  isActive      Boolean   @default(true)
  createdAt     DateTime  @default(now())

  // Project-specific role overrides
  projectRoles  UserProjectRole[]
}

enum UserRole {
  SUPER_ADMIN
  PROJECT_MANAGER
  FIELD_WORKER
}

model UserProjectRole {
  userId      String
  projectId   String
  role        UserRole
  user        User      @relation(fields: [userId], references: [id])
  @@id([userId, projectId])
}
```

---

## Notification

```prisma
model Notification {
  id          String             @id @default(cuid())
  type        NotificationType
  title       String
  message     String
  projectId   String?
  triggerId   String?
  isRead      Boolean            @default(false)
  createdAt   DateTime           @default(now())

  trigger     Trigger?           @relation(fields: [triggerId], references: [id])
}

enum NotificationType {
  TRIGGER_THRESHOLD_MET
  PHASE_ACTIVATED
  INKIND_ASSIGNED
  WALLET_CREATED
  IMPORT_COMPLETE
}
```

---

## AuditLog

```prisma
model AuditLog {
  id          String    @id @default(cuid())
  userId      String?   // null for system actions
  action      String    // "PHASE_ACTIVATED", "INKIND_ASSIGNED", etc.
  entityType  String    // "Phase", "InKind", "Trigger"
  entityId    String
  metadata    Json?     // extra context (old/new values, sensor reading, etc.)
  createdAt   DateTime  @default(now())
}
```
