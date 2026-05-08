# Rahat — Anticipatory Action Voucher Assistance (Solana)

Rahat is a humanitarian aid disbursement platform built on Solana. It enables disaster-preparedness organizations to pre-register affected beneficiaries, define automated flood/heatwave triggers, and disburse voucher tokens (RAHAT tokens) the moment a disaster threshold is crossed — before the disaster fully hits.

---

## Why "Anticipatory Action"

Traditional aid arrives *after* a disaster. Rahat flips the model: sensors detect early warning signals (rising river levels, heat index spikes), trigger smart disbursement automatically, and beneficiaries have token vouchers in their wallets before the worst impact arrives.

---

## Quick Navigation

| Document | Description |
|---|---|
| [docs/01_OVERVIEW.md](docs/01_OVERVIEW.md) | Problem statement, concept, glossary |
| [docs/02_ARCHITECTURE.md](docs/02_ARCHITECTURE.md) | Tech stack, system diagram, component map |
| [docs/03_APP_FLOW.md](docs/03_APP_FLOW.md) | End-to-end user journeys |
| [docs/04_DATA_MODELS.md](docs/04_DATA_MODELS.md) | Entity schemas and relationships |
| [docs/05_SOLANA_INTEGRATION.md](docs/05_SOLANA_INTEGRATION.md) | Token design, wallet creation, on-chain flows |
| [docs/06_MODULES.md](docs/06_MODULES.md) | Feature breakdown per admin module |
| [docs/07_PHASES_AND_TRIGGERS.md](docs/07_PHASES_AND_TRIGGERS.md) | Phase lifecycle and trigger system |

---

## Scope for This Hackathon

**In scope:** Admin app (Rahat Dashboard) — beneficiary onboarding, project management, inkind management, phase/trigger configuration, token disbursement, logs.

**Out of scope:** Vendor redemption app, beneficiary mobile app.

---

## Decisions Made

| Question | Decision |
|---|---|
| Wallet custody | Server-held custodial wallets for beneficiaries (AES-256 encrypted keypairs in DB) |
| Token model | Single shared RAHAT SPL token for all inkind types (type tracked off-chain) |
| Trigger AND/OR logic | Admin-configurable per phase (`phase.triggerLogic: OR \| AND`) |
| Trigger type | Per-trigger: AUTOMATIC (fires instantly) or MANUAL (notifies admin to confirm) |
| Walk-in registration | Done via vendor app (separate frontend, same NestJS backend) |
| Org model | **Single-org** — one deployment per NGO. Simpler for hackathon; multi-tenant is post-hackathon roadmap |
| Vendor redemption | Backend API built and documented; vendor frontend is out of scope for admin app |

## Open for Implementation

- Sensor data format: seeded time-series in DB polled by a NestJS cron job (see `docs/07`)
- Anchor program: `rahat_token` — handles mint, vendor transfer, and redemption enable flag (see `docs/05`)
- Treasury keypair: shared single keypair loaded from `TREASURY_KEYPAIR_PATH`; per-project keypairs are post-hackathon roadmap
