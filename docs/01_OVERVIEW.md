# 01 — Overview

## Problem Statement

Floods and heatwaves disproportionately affect vulnerable populations who lack resources to prepare or evacuate. Aid typically arrives too late — after homes are flooded, crops are destroyed, and lives are lost. Existing humanitarian voucher systems are slow, paper-based, and reactive.

## Solution

Rahat is an anticipatory-action platform. It:

1. Pre-registers at-risk communities before a disaster strikes.
2. Pre-assigns digital vouchers (RAHAT tokens on Solana) to their wallets.
3. Defines sensor-based thresholds (e.g., river water level) as triggers.
4. Automatically (or with one manual confirmation) activates disbursement the moment a threshold is crossed.
5. Beneficiaries walk to a vendor *before* roads flood* and redeem their tokens for food, medicine, or supplies.

*This is the core value prop: beneficiaries receive purchasing power hours or days before peak disaster impact.*

---

## Key Concepts

| Term | Definition |
|---|---|
| **Beneficiary** | A person registered in the system as eligible for aid. Has a name, address, phone, age, government ID, and a Solana wallet. |
| **Group** | A named collection of beneficiaries, typically representing a village or community. Used for bulk inkind assignment. |
| **Project** | A disaster-preparedness program tied to a specific geographic sensor (e.g., "Koshi River Flood 2025"). Type can be FLOOD, HEATWAVE, or custom. |
| **Sensor / Data Source** | A physical or API-backed data feed linked to a project. Provides real-time readings (water level, temperature index). Dummy data for MVP. |
| **Phase** | A lifecycle stage within a project (e.g., Readiness → Preparedness → Activation). Phases are ordered and admin-named. |
| **Trigger** | A condition attached to the Activation phase. When met, it fires the phase transition and initiates disbursement. Can be manual or automatic. |
| **InKind** | A voucher item that gets distributed. Has a name, description, quantity, and type (PRE_DEFINED or WALK_IN). |
| **PRE_DEFINED InKind** | Assigned to a registered group. All group members receive the token. |
| **WALK_IN InKind** | For unregistered individuals who self-present at a registration point. They are registered on-the-spot and can claim a walk-in inkind. |
| **RAHAT Token** | A custom SPL token on Solana. One unit represents one inkind voucher. Held in a beneficiary's wallet until redeemed at a vendor. |
| **Vendor** | A shop or service provider authorized to accept RAHAT tokens in exchange for goods. (Vendor app is out of scope for this hackathon.) |
| **Redemption** | The act of a beneficiary presenting their wallet to a vendor who receives the token. Only possible after the Activation phase is triggered. |

---

## User Roles

| Role | Description |
|---|---|
| **Super Admin** | Full system access. Creates projects, manages users. |
| **Project Manager** | Manages a specific project — beneficiaries, phases, inkinds. |
| **Field Worker** | Registers walk-in beneficiaries. Read-only project view. |
| **Vendor** | Out of scope for admin app. Redeems tokens from beneficiaries. |

---

## High-Level Flow (plain English)

```
1. Field workers survey an area → collect beneficiary data in Excel
2. Admin imports Excel → groups and beneficiaries appear in the dashboard
3. Admin creates a Project (e.g., "Rapti River Flood") → links it to a sensor
4. Admin assigns beneficiary groups to the project
5. System creates Solana wallets for beneficiaries who don't have one
6. Admin creates InKind items → assigns PRE_DEFINED inkinds to groups
   → each assignment mints/transfers RAHAT tokens to beneficiary wallets on-chain
7. Admin configures Phases: Readiness → Preparedness → Activation
8. Admin sets a Trigger on the Activation phase:
   e.g., "Water level > 8.5m on Rapti Gauge Station"
9a. [AUTOMATIC] Sensor data crosses threshold → system fires trigger automatically
    → Activation phase goes live → RAHAT tokens become redeemable
9b. [MANUAL] Sensor threshold crossed → admin receives notification
    → Admin reviews and clicks "Activate" → tokens become redeemable
10. Beneficiaries walk to vendors → vendor app redeems tokens (future scope)
11. Walk-in beneficiaries register on-site → assigned to project → claim walk-in inkind
```
