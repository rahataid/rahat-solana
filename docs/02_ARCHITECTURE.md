# 02 — Architecture

## Tech Stack

| Layer | Technology | Reason |
|---|---|---|
| **Frontend** | Next.js 14 (App Router) + TypeScript | SSR, file-based routing, great DX |
| **UI** | Tailwind CSS + shadcn/ui | Fast, accessible component library |
| **State / Server State** | React Query (TanStack Query) | API caching, optimistic updates |
| **Backend** | Node.js + NestJS | Modular, decorator-based, easy RBAC |
| **Database** | PostgreSQL + Prisma ORM | Relational integrity, great schema migrations |
| **Auth** | JWT + RBAC (NestJS Guards) | Role-based access per module |
| **Blockchain** | Solana (Devnet → Mainnet) | Fast finality, low fees |
| **Smart Contracts** | Anchor framework (Rust) | Safe Solana program development |
| **SPL Token** | @solana/spl-token | RAHAT token ATA creation (balance queries) |
| **Wallet (server)** | @solana/web3.js keypair | Custodial wallet generation for beneficiaries |
| **File Upload** | Multer + xlsx (SheetJS) | Excel import for beneficiary onboarding |
| **Real-time** | WebSocket (NestJS Gateway) | Trigger notifications, phase updates |
| **Sensor Data** | Dummy REST API / seeded DB | Mock river level / heat index readings |

---

## System Components

```
+------------------------------------------------------------------+
|                        RAHAT ADMIN APP                           |
|                      (Next.js Frontend)                          |
|                                                                  |
|  Dashboard | Projects | Beneficiaries | Vendors | Users          |
+------------------------------+-----------------------------------+
                               | REST + WebSocket
+------------------------------v-----------------------------------+
|                       RAHAT API SERVER                           |
|                         (NestJS)                                 |
|                                                                  |
|  Modules:                                                        |
|  +-- Auth (JWT, RBAC Guards)                                     |
|  +-- Beneficiary (CRUD, Excel import, wallet creation)           |
|  +-- Group (CRUD, bulk ops)                                      |
|  +-- Project (CRUD, sensor linkage)                              |
|  +-- Phase (lifecycle management)                                |
|  +-- Trigger (condition evaluation, manual/auto)                 |
|  +-- InKind (CRUD, PRE_DEFINED / WALK_IN assignment)             |
|  +-- Token (Anchor program calls: mint, transfer, redemption)    |
|  +-- Vendor (CRUD, logs)                                         |
|  +-- Sensor (polling, dummy data)                                |
|  +-- Notification (WebSocket events)                             |
|  +-- Logs (audit trail, redemption logs)                         |
+-------+------------------------------------------+--------------+
        |                                          |
+-------v--------+                    +-----------v----------------+
|  PostgreSQL DB |                    |      SOLANA (Devnet)       |
|  (via Prisma)  |                    |                            |
|                |                    |  Programs (Anchor):        |
|  - beneficiary |                    |  +-- rahat_token           |
|  - group       |                    |  |   mint_to_beneficiary   |
|  - project     |                    |  |   transfer_to_vendor    |
|  - phase       |                    |  |   set_redemption_enabled|
|  - trigger     |                    |  +-- inkind_registry       |
|  - inkind      |                    |      assign (provenance)   |
|  - token_tx    |                    |                            |
|  - vendor      |                    |  Accounts:                 |
|  - user        |                    |  - RAHAT mint account      |
|  - audit_log   |                    |  - Per-beneficiary ATAs    |
+----------------+                    |  - RahatState PDA          |
                                      +----------------------------+
                                                   ^
                                    +--------------+--------------+
                                    |   SENSOR DATA LAYER         |
                                    |   (Dummy / Mock)            |
                                    |                             |
                                    |  - SensorReadingJob         |
                                    |    (cron, polls DB          |
                                    |     seeded readings)        |
                                    |  - TriggerEvaluator         |
                                    |    (compares reading        |
                                    |     vs threshold)           |
                                    +-----------------------------+
```

---

## Folder Structure (Monorepo)

```
rahat-solana/
├── apps/
│   ├── web/                    # Next.js admin frontend
│   │   ├── app/                # App Router pages
│   │   │   ├── (auth)/
│   │   │   ├── dashboard/
│   │   │   ├── projects/
│   │   │   │   └── [id]/
│   │   │   │       ├── beneficiaries/
│   │   │   │       ├── inkind/
│   │   │   │       ├── phases/
│   │   │   │       ├── triggers/
│   │   │   │       ├── forecast/
│   │   │   │       └── activities/
│   │   │   ├── beneficiaries/
│   │   │   ├── vendors/
│   │   │   └── users/
│   │   └── components/
│   │       ├── ui/             # shadcn components
│   │       ├── project/
│   │       ├── beneficiary/
│   │       ├── inkind/
│   │       ├── phase/
│   │       └── notifications/
│   │
│   └── api/                    # NestJS backend
│       └── src/
│           ├── auth/
│           ├── beneficiary/
│           ├── group/
│           ├── project/
│           ├── phase/
│           ├── trigger/
│           ├── inkind/
│           ├── token/
│           ├── vendor/
│           ├── sensor/
│           ├── notification/
│           └── logs/
│
├── packages/
│   ├── solana/                 # Anchor programs (Rust)
│   │   └── programs/
│   │       ├── rahat_token/    # Primary: mint, transfer, redemption flag
│   │       └── inkind_registry/# Optional: on-chain assignment provenance
│   ├── db/                     # Prisma schema + migrations
│   └── shared/                 # Shared TypeScript types
│
└── docs/                       # This documentation
```

---

## Data Flow: Trigger → Disbursement

```
SensorPollJob (every 60s)
    |
    v
Read latest sensor reading from DB
    |
    v
For each ACTIVE trigger in state=ARMED:
    Compare reading vs threshold
    |
    +- [threshold NOT met] -> continue polling
    |
    +- [threshold MET]
           |
           +- trigger.type === AUTOMATIC
           |       |
           |       v
           |   Fire TriggerService.fire(triggerId)
           |       -> check phase AND/OR logic
           |       -> if phase activates:
           |          -> set phase = ACTIVATED
           |          -> call TokenService.enableRedemption(projectId)
           |          -> emit WebSocket event "PHASE_ACTIVATED"
           |
           +- trigger.type === MANUAL
                   |
                   v
               Emit WebSocket "TRIGGER_THRESHOLD_MET"
               -> Notification stored in DB
               -> Admin sees bell notification in navbar
               -> Admin clicks "Activate Now"
               -> TriggerService.fire(triggerId) [same as above]


TokenService.enableRedemption(projectId):
    +-- Call Anchor set_redemption_enabled(true) on rahat_token program
    |       -> sets RahatState.redemption_enabled = true on-chain
    +-- Flip all ASSIGNED InKindAssignments -> REDEEMABLE in DB


InKind assignment (on "Assign to Group"):
    +-- For each beneficiary in selected groups:
    |       +-- If no wallet -> createBeneficiaryWallet()
    |       +-- Create InKindAssignment record (status: ASSIGNED)
    |       +-- Call Anchor mint_to_beneficiary(amount, inkind_id)
    |           -> Anchor auto-creates beneficiaryAta via init_if_needed
    |           -> Mints N RAHAT tokens to beneficiary wallet
    +-- Record tx signature in token_transactions + inkind_assignments
    +-- Attempt to record on inkind_registry PDA (non-fatal if fails)
```

---

## Security Considerations

- All admin routes behind JWT auth guard.
- RBAC guards per module (e.g., only Super Admin can delete projects).
- Beneficiary private keys stored AES-256-CBC encrypted in DB — custodial model.
- Sensor data API endpoints are internal only (no public exposure).
- Rate limiting on Excel import endpoint.
- All on-chain transactions signed by server-side treasury keypair (never exposed to frontend).
- `inkindRegistryProgram.assign()` failure is non-fatal — wrapped in try/catch — so a missing inkind_registry deployment won't block token minting.
