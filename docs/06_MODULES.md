# 06 — Admin App Modules

The Rahat Admin App is a single Next.js application. Navigation has two levels:
- **Global** (top-level sidebar): Dashboard, Projects, Beneficiaries, Vendors, Users
- **Project-level** (inner sidebar when inside a project): Dashboard, Beneficiaries, Forecast, Activities, Triggers, Phases, InKind

---

## Global Modules

### 1. Dashboard (Global)

**Route:** `/dashboard`

Widgets:
- Total projects (by status: Draft / Active / Completed)
- Total beneficiaries registered
- Total tokens disbursed (sum across all projects)
- Recently triggered phases (last 5, with project name + time)
- Active triggers currently in THRESHOLD_MET state (requires action)
- Chart: token disbursements over time (last 30 days)

**Notification Navbar Bell:**
- Unread count badge
- Dropdown list of recent notifications:
  - TRIGGER_THRESHOLD_MET → yellow warning
  - PHASE_ACTIVATED → red urgent
  - IMPORT_COMPLETE → green info
- Click notification → navigate to relevant project/trigger
- Mark all read button
- Real-time via WebSocket (new notifications append instantly)

---

### 2. Projects

**Route:** `/projects`

List view:
- Table: Name, Type, Status, Sensor, Beneficiary count, Phase status, Actions
- Filter by: Type, Status
- Search by name
- "New Project" button → opens creation form

Create/Edit project form:
- Name, Type (dropdown: FLOOD | HEATWAVE | CUSTOM), Description
- Select sensor from dropdown (shows sensor name + location + last reading)
- Coverage area (text field for MVP)
- On save: creates project + default phases (Readiness → Preparedness → Activation)

---

### 3. Beneficiary Management (Global)

**Route:** `/beneficiaries`

Two tabs: **All Beneficiaries** | **Groups**

**All Beneficiaries tab:**
- Table: Name, GovtID, Phone, Age, Group, Wallet status, Projects count, Source
- Wallet status: Created (green) | Not created (gray) | Creating... (spinner)
- Filter: by group, by source, by wallet status
- Search by name or govtId
- "Import from Excel" button → upload modal with template download link
- Individual row → open beneficiary detail drawer:
  - Profile info
  - Assigned projects
  - InKind assignments + redemption status
  - Token transaction history with Solana Explorer links

**Groups tab:**
- Table: Group name, Member count, Projects assigned, Created at
- Click group → expand to show member list
- "Create Group" button (manual)
- Groups created automatically during Excel import

---

### 4. Vendor Management

**Route:** `/vendors`

Table: Name, Phone, Address, Wallet Address, Active status, Assigned Projects, Actions

- "Add Vendor" form: Name, Phone, Address, Wallet address (they provide their own)
- Assign vendor to projects
- Vendor detail page:
  - Profile
  - Assigned projects
  - Token received log (placeholder — populated when vendor redemption is built)
  - Total tokens received

---

### 5. User Management (RBAC)

**Route:** `/users`

Table: Name, Email, Role, Status, Last login, Actions

Roles:
- SUPER_ADMIN — all access
- PROJECT_MANAGER — assigned projects only
- FIELD_WORKER — read + walk-in registration

Actions: Invite user (sends email), Edit role, Deactivate

Project-level role overrides:
- USER can be assigned as PM for specific projects even if their global role is FIELD_WORKER

---

## Project-Level Modules

Accessed at `/projects/[id]/...`

### Project Header (persistent)
- Project name, type badge, status badge
- Current active phase indicator
- Sensor latest reading (e.g., "Rapti: 7.2m — Normal")
- Quick stats: Beneficiaries, Tokens disbursed, Triggers active

---

### P1. Project Dashboard

**Route:** `/projects/[id]`

- Phase timeline (visual stepper: Readiness → Preparedness → Activation)
  - Each phase: name, status (PENDING/ACTIVE/COMPLETED), activated at, activated by
- Trigger status panel: list of triggers with current status + last sensor reading
- InKind summary: how many assigned, total tokens, redemption progress bar
- Recent activity feed (last 10 audit log entries)
- Sensor data mini-chart (last 24h readings for linked sensor)

---

### P2. Project Beneficiaries

**Route:** `/projects/[id]/beneficiaries`

Tabs: **Groups** | **Walk-ins** | **All**

**Groups tab:**
- List of assigned groups with member count + inkind assignment status
- "Assign Group" button → select from global groups
- Per-group: expand to see members + wallet status + token status

**Walk-ins tab:**
- Register new walk-in form (inline or modal): name, phone, age, address, govtId
- List of walk-in beneficiaries in this project
- Per-beneficiary: wallet status, inkind status

**All tab:**
- Combined flat list with source badge (GROUP | WALK_IN)
- Bulk actions: assign inkind, create wallets for selected

---

### P3. Forecast Data

**Route:** `/projects/[id]/forecast`

Shows sensor data for the linked sensor:
- Current reading with visual gauge (e.g., river level meter)
- Historical chart: last 7 days of readings (line chart)
- Forecast section: placeholder for future ML/weather API integration
  - For MVP: shows next 24h dummy readings with trend indicator
- Trigger thresholds overlaid on the chart as horizontal lines
  - Color coded: ARMED (orange), FIRED (red), DISARMED (gray)
- Data source label + last updated timestamp
- Export as CSV button

---

### P4. Activities (Audit Log)

**Route:** `/projects/[id]/activities`

Timeline view + Table view toggle

Filterable log of all events within this project:
- Phase activations
- Trigger fires / threshold crossings
- InKind assignments
- Beneficiary adds/imports
- Wallet creations
- Token transactions (with Explorer links)
- User logins (project-relevant actions)

Each log entry: timestamp, actor (user name or "system"), action, entity, details panel on click

---

### P5. Triggers

**Route:** `/projects/[id]/triggers`

List of triggers for this project:
- Table: Name, Sensor, Metric, Operator, Threshold, Type, Status, Last reading, Actions
- Status badges: ARMED (blue), THRESHOLD_MET (yellow pulse), FIRED (red), DISMISSED (gray)

**For THRESHOLD_MET triggers:**
- Prominent banner at top of page
- "ACTIVATE NOW" button (large, red) → confirmation dialog
  - Shows: trigger name, sensor reading, threshold, time since threshold crossed
  - Confirm → fires trigger
- "Dismiss" button → marks as dismissed, adds to audit log

**Add Trigger form:**
- Name
- Sensor: auto-filled from project sensor (can be overridden per trigger)
- Metric: dropdown from sensor type (water_level_meters, heat_index_celsius, etc.)
- Operator: > | >= | < | <= | ==
- Threshold value: number input
- Type: AUTOMATIC | MANUAL (radio)
- Linked phase: dropdown (only isTriggerPhase phases shown as primary, others for custom flows)

---

### P6. Phases

**Route:** `/projects/[id]/phases`

Visual stepper + editable list

- Shows all phases in order
- Current active phase highlighted
- Per phase:
  - Edit name
  - Mark as isTriggerPhase (radio — only one allowed)
  - Manual advance to next phase (for non-trigger phases only)
  - Activation history (who activated, when)
- "Add Phase" button: inserts new phase at end of order
  - Phases before trigger phase: manually advanceable
  - Trigger phase and after: only activatable via trigger

---

### P7. InKind Management

**Route:** `/projects/[id]/inkind`

Tabs: **PRE_DEFINED** | **WALK_IN** | **Assignment Log**

**PRE_DEFINED tab:**
- List of pre-defined inkinds for this project
- Table: Name, Quantity/beneficiary, Total assigned, Total redeemed, Status
- "Add InKind" button → form: Name, Description, Quantity per beneficiary, Total stock
- Per inkind: "Assign to Group" button → group multi-select modal
  - On confirm: triggers bulk token minting job
  - Shows progress indicator (minting can take time for large groups)
- Inkind detail: shows which groups assigned + per-beneficiary token status

**WALK_IN tab:**
- List of walk-in inkinds
- "Add Walk-In InKind" button (similar form, no group assignment)
- Per walk-in inkind: "Assign to Beneficiary" button → individual assignment

**Assignment Log tab:**
- Table: InKind name, Beneficiary/Group, Assigned by, Assigned at, Quantity, Tx signature
- Filter by inkind, by group, by date
- Click tx signature → opens Solana Explorer

---

## Shared UI Components

| Component | Used In |
|---|---|
| `<PhaseTimeline>` | Project dashboard, Phases module |
| `<SensorGauge>` | Forecast, Project header |
| `<TriggerStatusBadge>` | Triggers list, Notifications |
| `<TokenTxLink>` | InKind log, Beneficiary detail, Activities |
| `<BeneficiaryDrawer>` | Beneficiary tables |
| `<NotificationDropdown>` | Navbar (global) |
| `<ExcelImportModal>` | Beneficiary management |
| `<WalletStatusChip>` | Beneficiary tables |
