# 05 — Solana Integration

---

## Token Design

### RAHAT Token (SPL Token)

| Property | Value |
|---|---|
| Standard | SPL Token (Fungible) |
| Decimals | 0 (whole vouchers only — 1 token = 1 inkind unit) |
| Symbol | RAHAT |
| Name | Rahat Aid Token |
| Mint authority | Project Treasury keypair (server-controlled) |
| Supply | Minted on demand per assignment, no fixed cap |
| Network | Solana Devnet (Mainnet post-launch) |

**Why a single SPL token?** Simplicity for the hackathon. One RAHAT token represents one unit of any inkind. The inkind type is tracked off-chain (DB). A vendor redemption app verifies the on-chain transfer and looks up the inkind record by off-chain ID.

**Alternative considered:** One mint per inkind type. Rejected for hackathon scope — too many accounts, complexity in vendor reconciliation.

---

## Wallet Architecture

### Beneficiary Wallets (Custodial)

Beneficiaries are typically non-crypto-literate disaster-affected individuals. They do not manage their own keys.

```
Server generates Solana keypair:
  const keypair = Keypair.generate()

Stores:
  beneficiary.walletAddress     = keypair.publicKey.toBase58()
  beneficiary.encryptedPrivateKey = AES-256-CBC.encrypt(
    keypair.secretKey,
    process.env.WALLET_ENCRYPTION_KEY   // 32-byte hex key
  )
  // Format: "<ivHex>:<encryptedHex>"
```

- The server acts as a custodian.
- Encryption: AES-256-CBC with a random 16-byte IV per key.
- In production: consider HSM or KMS for key storage.
- For hackathon: AES-256 encryption with env secret is acceptable.

### Project Treasury Wallet

A **shared** treasury keypair is loaded at startup from `TREASURY_KEYPAIR_PATH` (a JSON file containing the keypair byte array). The treasury:

1. Is funded with SOL for transaction fees.
2. Holds the mint authority for RAHAT tokens.
3. Signs all mint and redemption-enable transactions.

```typescript
// anchor.service.ts — loaded once at module init
this.treasury = Keypair.fromSecretKey(
  Uint8Array.from(JSON.parse(fs.readFileSync(process.env.TREASURY_KEYPAIR_PATH, 'utf8')))
)
```

> **Note:** For hackathon simplicity, all projects share one treasury. In production, each project would have its own keypair.

### Vendor Wallets

Vendors register with their own Solana wallet address (non-custodial — they own their keys). They use the vendor app (future scope) to receive tokens.

---

## On-Chain Program: `rahat_token` (Anchor)

There is a **single** Anchor program — `rahat_token`. It manages:
- Token minting to beneficiary ATAs (Associated Token Accounts)
- Token transfers to vendor ATAs (redemption)
- An on-chain `RahatState` PDA that stores a per-project `redemption_enabled` flag

### PDA: `rahat_state`

```
seeds = [b"rahat_state", toBytes32(projectId)]
```

`toBytes32(projectId)` converts the DB project ID string into a zero-padded 32-byte buffer.

### Instructions

#### `mint_to_beneficiary(amount: u64, inkind_id: String)`

Mints RAHAT tokens from the treasury authority into the beneficiary's ATA.

| Account | Type | Notes |
|---|---|---|
| `treasury` | Signer | Mint authority + fee payer |
| `beneficiaryWallet` | Public key | Used to derive `beneficiaryAta` |
| `mint` | SPL mint | RAHAT token mint address |
| `beneficiaryAta` | ATA (PDA, auto-derived) | Created via `init_if_needed` |
| `rahatState` | PDA | `[b"rahat_state", toBytes32(projectId)]` |
| `systemProgram` | Program | Required for account creation |
| `tokenProgram` | Program | SPL token |
| `associatedTokenProgram` | Program | ATA creation |
| `rent` | Sysvar | Required for `init_if_needed` |

> Anchor auto-derives `beneficiaryAta` from `beneficiaryWallet` — **do NOT manually pre-create the ATA** before calling this instruction.

#### `transfer_to_vendor(amount: u64)`

Transfers RAHAT tokens from the beneficiary's ATA to the vendor's ATA. Requires the beneficiary's custodial keypair (decrypted on-server) as a signer.

| Account | Type | Notes |
|---|---|---|
| `beneficiaryWallet` | Signer | Beneficiary keypair (custodial) |
| `vendorWallet` | Public key | Vendor's Solana address |
| `mint` | SPL mint | RAHAT token mint address |
| `beneficiaryAta` | ATA (auto-derived) | Source ATA |
| `vendorAta` | ATA (auto-derived) | Destination ATA, `init_if_needed` |
| `treasury` | Signer | Fee payer |
| `rahatState` | PDA | Checked for `redemption_enabled` |

#### `set_redemption_enabled(enabled: bool)`

Flips the `rahatState.redemption_enabled` flag. Called by `TriggerService.fire()` → `TokenService.enableRedemption()` when the Activation phase is triggered.

| Account | Type | Notes |
|---|---|---|
| `treasury` | Signer | Authority |
| `rahatState` | PDA | Mutated |

---

## Key Solana Operations (Server-Side TypeScript)

All Solana operations live in `apps/api/src/token/token.service.ts` and use the Anchor client via `AnchorService` (`apps/api/src/solana/anchor.service.ts`).

### 1. Create Beneficiary Wallet

```typescript
async createBeneficiaryWallet(beneficiaryId: string): Promise<string> {
  const keypair = Keypair.generate()
  const encryptedPrivateKey = this.encryptPrivateKey(keypair.secretKey)

  await this.prisma.beneficiary.update({
    where: { id: beneficiaryId },
    data: {
      walletAddress: keypair.publicKey.toBase58(),
      encryptedPrivateKey,
    },
  })

  return keypair.publicKey.toBase58()
}
```

Encryption format: `"<16-byte ivHex>:<encryptedHex>"` using AES-256-CBC.

### 2. Mint RAHAT Tokens to Beneficiary (on inkind assignment)

```typescript
async mintTokensToBeneficiary(
  beneficiaryId: string,
  inkindId: string,
  quantity: number,
  projectId: string,
): Promise<string> {
  const program = this.anchorService.rahatTokenProgram
  const treasury = this.anchorService.treasury
  const beneficiaryPubkey = new PublicKey(beneficiary.walletAddress)
  const mintAddress = this.getMintAddress()

  // Derive rahat_state PDA
  const [rahatStatePda] = PublicKey.findProgramAddressSync(
    [Buffer.from('rahat_state'), Buffer.from(toBytes32(projectId))],
    program.programId,
  )

  // Anchor auto-derives beneficiaryAta from beneficiaryWallet
  const sig = await program.methods
    .mintToBeneficiary(new anchor.BN(quantity), inkindId)
    .accounts({
      treasury: treasury.publicKey,
      beneficiaryWallet: beneficiaryPubkey,
      mint: mintAddress,
      rahatState: rahatStatePda,
    })
    .rpc()

  // Record in DB
  await prisma.tokenTransaction.create({ ... })
  return sig
}
```

> **Critical:** Do **not** call `getOrCreateAssociatedTokenAccount` before this instruction. The program uses `init_if_needed` on `beneficiaryAta` and auto-derives it from `beneficiaryWallet`. Pre-creating it will cause "Unresolved accounts" errors.

### 3. Enable Redemption (on Activation phase trigger)

```typescript
async enableRedemption(projectId: string): Promise<void> {
  const [rahatStatePda] = PublicKey.findProgramAddressSync(
    [Buffer.from('rahat_state'), Buffer.from(toBytes32(projectId))],
    program.programId,
  )

  // Enable on-chain (single bool flag, no project_id arg)
  await program.methods
    .setRedemptionEnabled(true)
    .accounts({
      treasury: treasury.publicKey,
      rahatState: rahatStatePda,
    })
    .rpc()

  // Flip all ASSIGNED → REDEEMABLE in DB
  await prisma.inKindAssignment.updateMany({
    where: { inkind: { projectId }, status: 'ASSIGNED' },
    data: { status: 'REDEEMABLE' },
  })
}
```

### 4. Transfer to Vendor (redemption)

```typescript
async transferToVendor(
  beneficiaryId: string,
  vendorWalletAddress: string,
  amount: number,
  projectId: string,
  inkindAssignmentId: string,
): Promise<string> {
  const beneficiaryKeypair = this.decryptKeypair(beneficiary.encryptedPrivateKey)

  const sig = await program.methods
    .transferToVendor(new anchor.BN(amount))
    .accounts({
      beneficiaryWallet: beneficiaryKeypair.publicKey,
      vendorWallet: vendorPubkey,
      mint: mintAddress,
      treasury: treasury.publicKey,
      rahatState: rahatStatePda,
    })
    .signers([beneficiaryKeypair, treasury])
    .rpc()

  return sig
}
```

Both `beneficiaryKeypair` (ATA authority) and `treasury` (fee payer) sign this transaction.

---

## Sensor → Trigger → On-Chain Flow (end-to-end)

```
[Cron: every 60s]
SensorPollService:
  1. Fetch latest SensorReading for each active sensor
  2. For each ARMED trigger on that sensor:
     - Evaluate: reading.value [operator] trigger.thresholdValue
     - If condition TRUE:
         if trigger.type === AUTOMATIC:
           call TriggerService.fire(trigger.id)
         else:
           update trigger.status = THRESHOLD_MET
           create Notification
           emit WebSocket event

TriggerService.fire(triggerId):
  1. Set trigger.status = FIRED, trigger.firedAt = now, trigger.firedValue = reading
  2. Call checkPhaseActivation(phaseId) — evaluates AND/OR logic
  3. If phase activates:
     a. Set phase.status = ACTIVE, phase.activatedAt = now
     b. Call TokenService.enableRedemption(projectId)
        → sets on-chain redemption_enabled = true
        → flips all ASSIGNED assignments → REDEEMABLE in DB
     c. Create AuditLog entry
     d. Emit WebSocket { event: "PHASE_ACTIVATED", projectId, phaseName }
     e. Create Notification in DB
```

---

## Network & Config

```bash
# Environment variables
SOLANA_NETWORK=devnet                          # devnet | mainnet-beta
SOLANA_RPC_URL=https://api.devnet.solana.com
RAHAT_MINT_ADDRESS=<SPL token mint pubkey>     # set after deploying Anchor program
WALLET_ENCRYPTION_KEY=<64-char hex secret>     # 32 bytes as hex
TREASURY_KEYPAIR_PATH=<path/to/keypair.json>   # Solana keypair JSON array
```

---

## Devnet Setup Steps

1. Deploy Anchor program `rahat_token` → get program ID
2. Run `initialize_mint` instruction → get RAHAT mint address
3. Airdrop SOL to treasury wallet on devnet
4. Set `RAHAT_MINT_ADDRESS` and `TREASURY_KEYPAIR_PATH` in `.env`
5. All token operations use this single mint address

---

## Security Notes

- **Private key encryption**: AES-256-CBC with random 16-byte IV per key. Key from env (`WALLET_ENCRYPTION_KEY`), never logged.
- **Treasury key**: Never sent to frontend. All signing happens server-side in `token.service.ts`.
- **On-chain authority**: Mint authority is the treasury keypair. Consider multi-sig for mainnet.
- **Replay protection**: `onChainSig` is unique in DB — duplicate sig insertion will fail at DB level.
- **Redemption gate**: `rahatState.redemption_enabled` enforced on-chain; `InKindAssignment.status = REDEEMABLE` enforced off-chain. Both must pass.
