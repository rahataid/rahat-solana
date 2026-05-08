# 03 — App Flow (User Journeys)

---

## Flow 1: Beneficiary Onboarding via Excel

```
Actor: Admin / Project Manager

1. Navigate to Beneficiaries → Import
2. Download Excel template (columns: name, address, phone, age, govtId, groupName)
3. Field workers fill the sheet with surveyed beneficiary data
4. Admin uploads the filled sheet
5. System parses rows:
   a. Creates/finds Group by groupName
   b. Creates Beneficiary record
   c. If duplicate govtId → flag as warning, skip
6. Dashboard shows import summary:
   - X beneficiaries created
   - Y groups created/updated
   - Z rows skipped (with reasons)
7. Beneficiaries appear in Beneficiary Management list
8. Groups appear in Group list with member counts
```

---

## Flow 2: Project Creation & Beneficiary Assignment

```
Actor: Admin

1. Navigate to Projects → New Project
2. Fill project form:
   - Name (e.g., "Rapti River Flood 2025")
   - Type: FLOOD | HEATWAVE | CUSTOM
   - Description
   - Sensor/Data Source: select from available sensors
     (e.g., "Rapti Gauge Station — Deukhuri")
   - Coverage area (text or polygon — MVP: text)
3. Project is created in DRAFT status
4. Navigate to Project → Beneficiaries tab
5. Click "Assign Groups" → multi-select from available groups
6. System links groups to project
7. System checks each beneficiary in linked groups:
   - If walletAddress is null → create Solana keypair
   - Store: publicKey in beneficiary.walletAddress
   - Store: encrypted privateKey in beneficiary.encryptedPrivateKey
8. Beneficiary list in project dashboard shows wallet status
   - Green tick: wallet exists
   - Loading spinner: wallet being created (async job)
```

---

## Flow 3: InKind Creation & Assignment (PRE_DEFINED)

```
Actor: Admin / Project Manager

1. Navigate to Project → InKind Management → Add InKind
2. Fill form:
   - Name (e.g., "Emergency Food Parcel")
   - Description
   - Quantity per beneficiary (e.g., 1)
   - Type: PRE_DEFINED
   - Total stock: (auto-calculated from group sizes or manual override)
3. InKind item created in DRAFT state
4. Click "Assign to Group" → select one or more groups
5. System:
   a. For each beneficiary in selected groups:
      - Create InKindAssignment record { beneficiaryId, inkindId, quantity, status: ASSIGNED }
      - Mint/transfer [quantity] RAHAT tokens to beneficiary.walletAddress ON-CHAIN
      - Record transaction signature in token_transactions
   b. InKind status → ASSIGNED
6. Assignment log appears under Logs → InKind Assignments
7. Each beneficiary's token balance is now funded (but NOT yet redeemable until Activation)
```

---

## Flow 4: Walk-In Beneficiary Registration

```
Actor: Field Worker (via Admin App)

1. Navigate to Project → Beneficiaries → Add Walk-In
2. Fill form:
   - Name, phone, age, address, govtId
   - (wallet created automatically on save)
3. System:
   a. Creates Beneficiary record with source: WALK_IN
   b. Links directly to project (no group required)
   c. Creates Solana wallet
4. Walk-In InKind assignment:
   a. Go to Project → InKind → Walk-In InKinds
   b. Click "Assign" next to beneficiary
   c. System mints RAHAT tokens to their wallet
5. Walk-in beneficiaries appear separately in project beneficiary list
   with a WALK_IN badge
```

---

## Flow 5: Phase Configuration

```
Actor: Admin

1. Navigate to Project → Phases → Manage Phases
2. Default phases created automatically on project creation:
   - Phase 1: Readiness    (order: 1)
   - Phase 2: Preparedness (order: 2)
   - Phase 3: Activation   (order: 3, isTriggerPhase: true)
3. Admin can rename phases or add new ones (order is preserved)
4. Only ONE phase can be marked as the "trigger phase"
   - This is the phase whose activation unlocks redemption
5. Admin manually advances phases up to the trigger phase:
   - Click "Activate Phase" → Phase 1 → ACTIVE, Phase 2 → PENDING
   - Each phase activation is logged with timestamp + actor
6. Trigger phase is ONLY activated by trigger (not manual phase advance button)
   EXCEPTION: Admin can force-activate for emergencies (with confirmation dialog)
```

---

## Flow 6: Trigger Configuration

```
Actor: Admin

1. Navigate to Project → Triggers → Add Trigger
2. Fill trigger form:
   - Name (e.g., "Rapti Flood Warning Level")
   - Sensor: select linked sensor (e.g., "Rapti Gauge Station")
   - Metric: select metric (e.g., "water_level_meters")
   - Operator: > | >= | < | <= | ==
   - Threshold value: 8.5
   - Type: AUTOMATIC | MANUAL
   - Linked to Phase: [Activation Phase]
3. Trigger saved in ARMED state (active and watching)
4. Multiple triggers can be created per project
   - All triggers for a phase: ANY trigger firing activates the phase (OR logic)
   - Admin can configure AND logic per phase (advanced)
5. Trigger states: ARMED → THRESHOLD_MET → FIRED | DISMISSED
```

---

## Flow 7: Trigger Fires → Disbursement

```
[AUTOMATIC path]

Background job polls sensor every 60 seconds
    ↓
Rapti water level reading: 8.7m > threshold 8.5m
    ↓
TriggerService.fire(triggerId)
    ↓
Phase "Activation" → status: ACTIVE, triggeredAt: now
    ↓
TokenService.enableRedemption(projectId)
    ↓
WebSocket broadcasts to all connected admin sessions:
    { event: "PHASE_ACTIVATED", projectId, phaseName: "Activation", triggeredBy: "auto" }
    ↓
Navbar notification bell shows:
    "⚠ Activation phase triggered: Rapti River Flood 2025"

[MANUAL path]

Background job detects threshold crossed
    ↓
Stores notification: { type: TRIGGER_THRESHOLD_MET, projectId, triggerId }
    ↓
WebSocket broadcasts:
    { event: "TRIGGER_THRESHOLD_MET", message: "Rapti water level exceeded 8.5m" }
    ↓
Admin sees notification: "Threshold met on Rapti — Click to activate"
    ↓
Admin navigates to Project → Triggers
    ↓
Sees trigger with status: THRESHOLD_MET, big "ACTIVATE NOW" button
    ↓
Admin clicks → confirmation modal → confirms → TriggerService.fire(triggerId)
    ↓
[Same as automatic path from here]
```

---

## Flow 8: Redemption Readiness Check (Admin View)

```
Admin can check redemption status per beneficiary at any time:
    ↓
Project → Beneficiaries → click beneficiary
    ↓
Shows:
  - Wallet address + current token balance
  - Inkind assignments
  - Redemption status: ASSIGNED | REDEEMABLE | REDEEMED
  - On-chain tx history with Solana Explorer links
```

---

## Flow 9: Vendor App — Walk-In Registration (Vendor App, same backend)

```
Actor: Vendor (using the vendor app — separate frontend, same NestJS backend)

Pre-condition: Vendor is logged in via vendor JWT (role: VENDOR).
               Vendor is linked to at least one project.

1. Vendor opens "Register Walk-In" screen
2. Fills: name, phone, age, address, govtId
3. POST /vendor/beneficiaries/walk-in
   Body: { name, phone, age, address, govtId, projectId }
4. Backend:
   a. Creates Beneficiary { source: WALK_IN }
   b. Creates Solana keypair → stores walletAddress + encryptedPrivateKey
   c. Creates ProjectBeneficiary link
   d. Finds the WALK_IN InKind for the project (if configured)
   e. Creates InKindAssignment { status: ASSIGNED }
   f. Mints RAHAT tokens to beneficiary.walletAddress on-chain
   g. Returns: { beneficiaryId, walletAddress, inkindAssignmentId }
5. Vendor app shows confirmation:
   "Walk-in registered. Token assigned."
6. Beneficiary can now proceed to redemption (step 10 below)
```

---

## Flow 10: Vendor App — PRE_DEFINED Beneficiary Redemption (Vendor App, same backend)

```
Actor: Vendor

Pre-condition: Activation phase has been triggered (tokens are REDEEMABLE).

1. Vendor opens "Redeem" screen
2. Searches beneficiary by govtId or name
   GET /vendor/beneficiaries/:govtId
   Returns: { beneficiaryId, name, inkindAssignments: [{ id, inkindName, status }] }
3. Vendor verifies identity (physical ID check — off-system)
4. Vendor sees redeemable assignments listed
5. Vendor taps "Redeem" on an assignment
   POST /vendor/redeem
   Body: { beneficiaryId, inkindAssignmentId }
6. Backend:
   a. Validates assignment.status === REDEEMABLE
   b. Validates vendor is authorized for this project
   c. Decrypts beneficiary private key
   d. Builds Solana transaction:
      transfer(amount, fromATA: beneficiary, toATA: vendor)
   e. Signs with beneficiary keypair (custodial)
   f. Sends transaction → gets signature
   g. Creates VendorRedemption record
   h. Updates InKindAssignment.status → REDEEMED
   i. Updates TokenTransaction record
   j. Returns: { success: true, txSig, redeemedAt }
7. Vendor app shows:
   "Redemption complete. Tx: [explorer link]"
8. Admin dashboard reflects updated redemption stats in real-time
```

---

## Flow 11: Vendor App — Walk-In Immediate Redemption (combined register + redeem)

```
For walk-in beneficiaries, registration and redemption happen in the same vendor visit.
After Flow 9 completes:

1. Assignment is created with status ASSIGNED
2. BUT: if Activation phase is already ACTIVE at time of registration,
   the assignment status is immediately set to REDEEMABLE (skips ASSIGNED)
3. Vendor taps "Redeem Now" right after registration
4. Same as Flow 10 step 5 onwards
5. Token goes directly: mint → beneficiary ATA → vendor ATA (two txs, or batched)

Alternatively: for walk-ins during active phase,
Backend can mint directly to vendor ATA in one step (skip beneficiary wallet entirely).
This is a future optimization — for hackathon, two-step is fine.
```

---

## Log Access Flows

```
Admin → Logs (global) or Project → Activities

Available log views:

1. Inkind Assignment Log
   - Who assigned, which inkind, which group, when, tx signature

2. Token Transaction Log
   - From address, to address, amount, inkind, project, timestamp, tx sig

3. Phase Activation Log
   - Phase name, project, activated by (user or auto), timestamp

4. Trigger Event Log
   - Trigger name, sensor reading at time of fire, threshold, type, timestamp

5. Beneficiary Log
   - Created by, source (EXCEL_IMPORT | WALK_IN | MANUAL), timestamp

6. Vendor Log (placeholder for future)
   - Vendor ID, beneficiary, tokens received, timestamp
```
