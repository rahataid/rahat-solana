# 07 — Phase Lifecycle & Trigger System

---

## Phase Lifecycle

Every project starts with three default phases created automatically:

```
Phase 1: Readiness     (order: 1, isTriggerPhase: false)
Phase 2: Preparedness  (order: 2, isTriggerPhase: false)
Phase 3: Activation    (order: 3, isTriggerPhase: true)
```

Phases can be renamed. New phases can be added. The only rule: exactly one phase must be `isTriggerPhase: true`. That phase becomes the activation gate for disbursement.

### Phase State Machine

```
                    [Admin clicks "Advance"]
PENDING ──────────────────────────────────────────► ACTIVE
  │                                                    │
  │  (for non-trigger phases only)                     │
  │                                                    │  [Admin advances to next]
  │                                                    ▼
  │                                               COMPLETED
  │
  │  (for trigger phase)
  │
  └─── PENDING ─── [trigger fires] ──► ACTIVE
                                          │
                                          ▼
                                     tokens become
                                     REDEEMABLE
```

### Rules

1. Phases must be activated in order (can't skip from Phase 1 → Phase 3).
2. Non-trigger phases: admin manually advances via button.
3. Trigger phase: ONLY activated by a fired trigger (automatic or manual confirmation).
4. Exception: Super Admin can force-activate trigger phase (emergency override, requires explicit confirmation + reason logged).
5. Once ACTIVE, a phase cannot be rolled back (only forward to COMPLETED).
6. All phase transitions are written to AuditLog.

---

## Trigger System

### Trigger State Machine

```
                  [created]
                     │
                     ▼
                   ARMED  ◄──────── [re-arm after dismiss]
                     │
       ┌─────────────┴─────────────┐
       │                           │
  [AUTOMATIC]                 [MANUAL]
  threshold met               threshold met
       │                           │
       ▼                           ▼
     FIRED                  THRESHOLD_MET
       │                      │         │
       │               [admin        [admin
       │               confirms]      dismisses]
       │                  │               │
       │                FIRED         DISMISSED
       │
       ▼
   Phase ACTIVATED
   Tokens REDEEMABLE
```

### Trigger Evaluation Logic

The `SensorPollService` runs as a NestJS cron job every 60 seconds:

```typescript
@Cron(CronExpression.EVERY_MINUTE)
async evaluateTriggers() {
  const armedTriggers = await prisma.trigger.findMany({
    where: { status: { in: ['ARMED', 'THRESHOLD_MET'] } },
    include: { sensor: true, phase: true },
  })

  for (const trigger of armedTriggers) {
    const latestReading = await prisma.sensorReading.findFirst({
      where: { sensorId: trigger.sensorId, metric: trigger.metric },
      orderBy: { recordedAt: 'desc' },
    })

    if (!latestReading) continue

    const conditionMet = evaluate(
      latestReading.value,
      trigger.operator,
      trigger.thresholdValue,
    )

    if (conditionMet && trigger.status === 'ARMED') {
      if (trigger.type === 'AUTOMATIC') {
        await this.triggerService.fire(trigger.id, latestReading.value, 'auto')
      } else {
        await this.triggerService.setThresholdMet(trigger.id, latestReading.value)
        await this.notificationService.create({
          type: 'TRIGGER_THRESHOLD_MET',
          triggerId: trigger.id,
          projectId: trigger.projectId,
          title: `Threshold crossed: ${trigger.name}`,
          message: `${trigger.metric} reached ${latestReading.value} (threshold: ${trigger.thresholdValue})`,
        })
        this.wsGateway.broadcast('TRIGGER_THRESHOLD_MET', { triggerId: trigger.id })
      }
    }
  }
}

function evaluate(value: number, op: TriggerOp, threshold: number): boolean {
  switch (op) {
    case 'GT':  return value > threshold
    case 'GTE': return value >= threshold
    case 'LT':  return value < threshold
    case 'LTE': return value <= threshold
    case 'EQ':  return value === threshold
  }
}
```

### Multiple Triggers per Project — AND / OR Logic

A project can have multiple triggers (e.g., different sensor metrics, different thresholds for different escalation levels). Each trigger independently has its own type (AUTOMATIC or MANUAL). The **phase** controls how multiple triggers combine to activate it.

**Phase.triggerLogic is set per-phase by the admin when configuring phases.**

---

#### OR logic (default) — ANY trigger fires → phase activates

```
Project: Rapti River Flood 2025  (triggerLogic: OR)
Trigger A: water_level_meters >= 8.5  [AUTOMATIC]
Trigger B: rainfall_mm >= 150         [MANUAL]

→ Trigger A threshold crossed → fires immediately → Phase ACTIVATED
→ OR: Trigger B threshold crossed → admin notified → admin confirms → Phase ACTIVATED
```

---

#### AND logic — ALL triggers must fire → phase activates

```
Project: Koshi River Flood 2025  (triggerLogic: AND)
Trigger A: water_level_meters >= 9.0  [AUTOMATIC]
Trigger B: rainfall_mm >= 200         [AUTOMATIC]

→ Trigger A threshold crossed → fires → status: FIRED
   (phase NOT yet activated — waiting for all)
→ Trigger B threshold crossed → fires → status: FIRED
   (now ALL triggers fired → Phase ACTIVATED)
```

For AND + MANUAL combination:
```
Trigger A: water_level_meters >= 8.5  [AUTOMATIC]  → fires automatically
Trigger B: official_warning_issued    [MANUAL]     → admin confirms when govt issues warning

→ Both must be FIRED for phase to activate
→ A fires automatically; B waits for admin confirmation
```

---

#### Evaluation logic update for AND/OR

```typescript
async function checkPhaseActivation(phaseId: string) {
  const phase = await prisma.phase.findUnique({
    where: { id: phaseId },
    include: { triggers: true },
  })

  if (!phase.isTriggerPhase || phase.status !== 'PENDING') return

  const triggers = phase.triggers
  if (triggers.length === 0) return

  const firedCount = triggers.filter(t => t.status === 'FIRED').length

  const shouldActivate =
    phase.triggerLogic === 'OR'
      ? firedCount >= 1
      : firedCount === triggers.length  // AND: all must fire

  if (shouldActivate) {
    await phaseService.activate(phaseId, 'auto')
    await tokenService.enableRedemption(phase.projectId)
  }
}

// Called after every TriggerService.fire()
```

---

#### Phase-level disbursement chain example (fully manual)

```
Phase 1: Readiness     → admin manually advances
Phase 2: Preparedness  → admin manually advances
Phase 3: Activation    → triggerLogic: OR
  Trigger A: water_level_meters >= 8.5 [MANUAL]
  → admin receives notification, must click "Activate Now"
```

#### Mixed example (automatic early warning, manual activation)

```
Phase 1: Readiness     → admin manually advances
Phase 2: Preparedness  → isTriggerPhase: false, but has trigger:
  Trigger A: water_level_meters >= 7.0 [AUTOMATIC]
  → auto-advances preparedness phase (not disbursement yet)
Phase 3: Activation    → isTriggerPhase: true, triggerLogic: AND
  Trigger B: water_level_meters >= 8.5 [AUTOMATIC]
  Trigger C: rainfall_mm >= 150        [MANUAL]
  → both must fire for disbursement
```

---

## Dummy Sensor Data Strategy (MVP)

Since real sensor APIs are not integrated for the hackathon, sensor readings are pre-seeded in the database with a realistic time series.

### Seeding approach:

```typescript
// prisma/seed.ts

const raptiBankReadings = generateTimeSeries({
  sensorId: 'rapti-gauge-001',
  metric: 'water_level_meters',
  baseValue: 5.0,        // normal level
  peakValue: 9.2,        // flood peak
  peakAt: new Date('2025-08-15T14:00:00Z'),  // simulated flood event
  daysBeforePeak: 3,
  daysAfterPeak: 2,
  intervalMinutes: 60,
})
```

The `SensorPollService` reads the latest `SensorReading` entry with `recordedAt <= now()`, so you can "simulate" a flood by advancing the demo clock or inserting a high reading row.

### Forecast Data (Dummy)

The forecast page shows "future" readings by looking at seeded readings beyond `now()`. This simulates a weather forecast model predicting the river will rise.

---

## Notification System

### WebSocket Events (server → client)

| Event name | Payload | When |
|---|---|---|
| `TRIGGER_THRESHOLD_MET` | `{ triggerId, projectId, sensorValue, threshold }` | Manual trigger threshold crossed |
| `PHASE_ACTIVATED` | `{ projectId, phaseId, phaseName, triggeredBy }` | Any phase activated |
| `INKIND_ASSIGNED` | `{ projectId, inkindId, groupId, count }` | Bulk assignment complete |
| `WALLET_CREATED` | `{ beneficiaryId, walletAddress }` | Wallet creation done |
| `IMPORT_COMPLETE` | `{ created, skipped, groups }` | Excel import finished |

### Notification Persistence

All events also write a `Notification` row to DB so missed events (user not connected) are shown on next login.

The navbar bell:
- Queries `GET /notifications?isRead=false` on load
- WebSocket appends new items in real-time
- Click notification → mark as read + navigate
- "Mark all read" → `PATCH /notifications/read-all`
