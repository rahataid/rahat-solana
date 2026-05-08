import { Injectable, Logger } from '@nestjs/common'
import { PrismaService } from '../prisma/prisma.service'
import { AnchorService } from '../solana/anchor.service'
import {
  Connection,
  Keypair,
  PublicKey,
  clusterApiUrl,
} from '@solana/web3.js'
import {
  getOrCreateAssociatedTokenAccount,
} from '@solana/spl-token'
import * as anchor from '@coral-xyz/anchor'
import * as crypto from 'crypto'

// ─── Helpers ────────────────────────────────────────────────────────────────

/** Convert a string project/inkind ID to a fixed 32-byte array for on-chain seeds. */
function toBytes32(id: string): number[] {
  const buf = Buffer.alloc(32, 0)
  buf.write(id, 0, 'utf8')
  return [...buf]
}

@Injectable()
export class TokenService {
  private readonly logger = new Logger(TokenService.name)
  private connection: Connection

  constructor(
    private prisma: PrismaService,
    private anchorService: AnchorService,
  ) {
    const network = (process.env.SOLANA_NETWORK as any) || 'devnet'
    const rpcUrl = process.env.SOLANA_RPC_URL || clusterApiUrl(network)
    this.connection = new Connection(rpcUrl, 'confirmed')
  }

  // ─── Encryption Helpers ────────────────────────────────────────────────────

  private get encryptionKey(): Buffer {
    const key = process.env.WALLET_ENCRYPTION_KEY || '0'.repeat(64)
    return Buffer.from(key, 'hex')
  }

  encryptPrivateKey(secretKey: Uint8Array): string {
    const iv = crypto.randomBytes(16)
    const cipher = crypto.createCipheriv('aes-256-cbc', this.encryptionKey, iv)
    const encrypted = Buffer.concat([cipher.update(Buffer.from(secretKey)), cipher.final()])
    return iv.toString('hex') + ':' + encrypted.toString('hex')
  }

  decryptPrivateKey(encrypted: string): Uint8Array {
    const [ivHex, dataHex] = encrypted.split(':')
    const iv = Buffer.from(ivHex, 'hex')
    const data = Buffer.from(dataHex, 'hex')
    const decipher = crypto.createDecipheriv('aes-256-cbc', this.encryptionKey, iv)
    const decrypted = Buffer.concat([decipher.update(data), decipher.final()])
    return new Uint8Array(decrypted)
  }

  decryptKeypair(encrypted: string): Keypair {
    return Keypair.fromSecretKey(this.decryptPrivateKey(encrypted))
  }

  // ─── Wallet Creation ──────────────────────────────────────────────────────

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

    this.logger.log(`Wallet created for beneficiary ${beneficiaryId}: ${keypair.publicKey.toBase58()}`)
    return keypair.publicKey.toBase58()
  }

  async createProjectTreasury(projectId: string): Promise<string> {
    // For devnet, we use the shared treasury keypair from TREASURY_KEYPAIR_PATH
    // In production, each project would have its own keypair.
    const treasury = this.anchorService.treasury
    const address = treasury.publicKey.toBase58()

    await this.prisma.project.update({
      where: { id: projectId },
      data: { treasuryAddress: address },
    })

    this.logger.log(`Project ${projectId} treasury: ${address}`)
    await this.initializeOnChain(projectId)
    return address
  }

  async initializeOnChain(projectId: string): Promise<void> {
    this.logger.log(`[initializeOnChain] START projectId=${projectId}`)
    const treasury = this.anchorService.treasury
    const mintAddress = this.getMintAddress()
    const program = this.anchorService.rahatTokenProgram
    const projectIdBytes = toBytes32(projectId)

    const [rahatStatePda] = PublicKey.findProgramAddressSync(
      [Buffer.from('rahat_state'), Buffer.from(projectIdBytes)],
      program.programId,
    )
    this.logger.log(`[initializeOnChain] rahatStatePda=${rahatStatePda.toBase58()} treasury=${treasury.publicKey.toBase58()} mint=${mintAddress.toBase58()}`)

    const existing = await this.anchorService.provider.connection.getAccountInfo(rahatStatePda)
    if (existing) {
      this.logger.log(`[initializeOnChain] rahat_state already exists for project=${projectId}, skipping`)
      return
    }

    try {
      const sig = await (program.methods as any)
        .initializeMint(projectIdBytes)
        .accounts({
          treasury: treasury.publicKey,
          mint: mintAddress,
          rahatState: rahatStatePda,
        })
        .rpc()
      this.logger.log(`[initializeOnChain] SUCCESS sig=${sig} rahat_state created for project=${projectId}`)
    } catch (e) {
      const msg = (e as Error).message
      if (msg.includes('already in use') || msg.includes('0x0')) {
        this.logger.log(`[initializeOnChain] Already initialized (race condition) — OK`)
      } else {
        this.logger.error(`[initializeOnChain] FAILED for project=${projectId}: ${msg}`)
        throw e
      }
    }
  }

  // ─── RAHAT Mint ───────────────────────────────────────────────────────────

  getMintAddress(): PublicKey {
    const envMint = process.env.RAHAT_MINT_ADDRESS
    if (!envMint) throw new Error('RAHAT_MINT_ADDRESS not set in env')
    return new PublicKey(envMint)
  }

  // ─── Token Operations ─────────────────────────────────────────────────────

  /**
   * Calls the Anchor `mint_to_beneficiary` instruction on rahat_token.
   * The program uses init_if_needed on the beneficiary ATA — no need to
   * pre-create it.  We only need to supply `beneficiaryWallet` so that
   * Anchor can auto-derive `beneficiaryAta` from its PDA seeds.
   */
  async mintTokensToBeneficiary(
    beneficiaryId: string,
    inkindId: string,
    quantity: number,
    projectId: string,
  ): Promise<string> {
    this.logger.log(`[mintTokensToBeneficiary] START beneficiaryId=${beneficiaryId} inkindId=${inkindId} quantity=${quantity} projectId=${projectId}`)
    const beneficiary = await this.prisma.beneficiary.findUnique({ where: { id: beneficiaryId } })
    if (!beneficiary?.walletAddress) throw new Error('Beneficiary has no wallet')

    const mintAddress = this.getMintAddress()
    const treasury = this.anchorService.treasury
    const beneficiaryPubkey = new PublicKey(beneficiary.walletAddress)
    const program = this.anchorService.rahatTokenProgram

    this.logger.log(`[mintTokensToBeneficiary] treasury=${treasury.publicKey.toBase58()} mint=${mintAddress.toBase58()} beneficiaryWallet=${beneficiary.walletAddress}`)

    const [rahatStatePda] = PublicKey.findProgramAddressSync(
      [Buffer.from('rahat_state'), Buffer.from(toBytes32(projectId))],
      program.programId,
    )
    this.logger.log(`[mintTokensToBeneficiary] rahatStatePda=${rahatStatePda.toBase58()} programId=${program.programId.toBase58()}`)

    this.logger.log(`[mintTokensToBeneficiary] Calling Anchor mint_to_beneficiary amount=${quantity} inkindId=${inkindId}`)
    let sig: string
    try {
      sig = await (program.methods as any)
        .mintToBeneficiary(
          new anchor.BN(quantity),
          inkindId,
        )
        .accounts({
          treasury: treasury.publicKey,
          beneficiaryWallet: beneficiaryPubkey,
          mint: mintAddress,
          rahatState: rahatStatePda,
        })
        .rpc()
    } catch (e) {
      const err = e as any
      this.logger.error(`[mintTokensToBeneficiary] Anchor RPC FAILED: ${err.message}`)
      if (err.logs?.length) {
        this.logger.error(`[mintTokensToBeneficiary] Anchor program logs:\n${(err.logs as string[]).join('\n')}`)
      }
      throw e
    }

    this.logger.log(`[mintTokensToBeneficiary] SUCCESS sig=${sig}`)

    await this.prisma.tokenTransaction.create({
      data: {
        beneficiaryId,
        inkindId,
        projectId,
        fromAddress: treasury.publicKey.toBase58(),
        toAddress: beneficiary.walletAddress,
        amount: quantity,
        txType: 'TRANSFER_TO_BENEFICIARY',
        onChainSig: sig,
        confirmedAt: new Date(),
      },
    })

    this.logger.log(`[mintTokensToBeneficiary] TokenTransaction saved for beneficiaryId=${beneficiaryId} sig=${sig}`)
    return sig
  }

  /**
   * Calls the Anchor `transfer_to_vendor` instruction.
   * The beneficiary's custodial keypair is the authority on their ATA.
   */
  async transferToVendor(
    beneficiaryId: string,
    vendorWalletAddress: string,
    amount: number,
    projectId: string,
    inkindAssignmentId: string,
  ): Promise<string> {
    this.logger.log(`[transferToVendor] START beneficiaryId=${beneficiaryId} vendorWallet=${vendorWalletAddress} amount=${amount} projectId=${projectId} assignmentId=${inkindAssignmentId}`)
    const beneficiary = await this.prisma.beneficiary.findUnique({ where: { id: beneficiaryId } })
    if (!beneficiary?.walletAddress || !beneficiary.encryptedPrivateKey) {
      throw new Error('Beneficiary wallet not found')
    }

    const beneficiaryKeypair = this.decryptKeypair(beneficiary.encryptedPrivateKey)
    const treasury = this.anchorService.treasury
    const mintAddress = this.getMintAddress()
    const vendorPubkey = new PublicKey(vendorWalletAddress)
    const program = this.anchorService.rahatTokenProgram

    this.logger.log(`[transferToVendor] beneficiaryWallet=${beneficiary.walletAddress} treasury=${treasury.publicKey.toBase58()} mint=${mintAddress.toBase58()}`)

    const [rahatStatePda] = PublicKey.findProgramAddressSync(
      [Buffer.from('rahat_state'), Buffer.from(toBytes32(projectId))],
      program.programId,
    )
    this.logger.log(`[transferToVendor] rahatStatePda=${rahatStatePda.toBase58()} programId=${program.programId.toBase58()}`)

    this.logger.log(`[transferToVendor] Calling Anchor transfer_to_vendor amount=${amount}`)
    const sig = await (program.methods as any)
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

    this.logger.log(`[transferToVendor] SUCCESS sig=${sig} from=${beneficiary.walletAddress} to=${vendorWalletAddress}`)
    return sig
  }

  /**
   * Calls the Anchor `set_redemption_enabled` instruction, then updates DB.
   */
  async enableRedemption(projectId: string): Promise<void> {
    this.logger.log(`[enableRedemption] START projectId=${projectId}`)
    const treasury = this.anchorService.treasury
    const program = this.anchorService.rahatTokenProgram

    const [rahatStatePda] = PublicKey.findProgramAddressSync(
      [Buffer.from('rahat_state'), Buffer.from(toBytes32(projectId))],
      program.programId,
    )
    this.logger.log(`[enableRedemption] rahatStatePda=${rahatStatePda.toBase58()} treasury=${treasury.publicKey.toBase58()}`)

    this.logger.log(`[enableRedemption] Calling Anchor set_redemption_enabled(true)`)
    await (program.methods as any)
      .setRedemptionEnabled(true)
      .accounts({
        treasury: treasury.publicKey,
        rahatState: rahatStatePda,
      })
      .rpc()

    this.logger.log(`[enableRedemption] On-chain call SUCCESS, updating DB assignments to REDEEMABLE`)
    await this.prisma.inKindAssignment.updateMany({
      where: { inkind: { projectId }, status: 'ASSIGNED' },
      data: { status: 'REDEEMABLE' },
    })

    this.logger.log(`[enableRedemption] DONE for project ${projectId}`)
  }

  async disburseAll(projectId: string): Promise<void> {
    const assignments = await this.prisma.inKindAssignment.findMany({
      where: { inkind: { projectId }, status: 'ASSIGNED', onChainTxSig: null },
      include: { beneficiary: true, inkind: true },
    })

    for (const assignment of assignments) {
      try {
        if (!assignment.beneficiary.walletAddress) {
          await this.createBeneficiaryWallet(assignment.beneficiaryId)
        }
        const sig = await this.mintTokensToBeneficiary(
          assignment.beneficiaryId,
          assignment.inkindId,
          assignment.quantity,
          projectId,
        )
        await this.prisma.inKindAssignment.update({
          where: { id: assignment.id },
          data: { onChainTxSig: sig },
        })
      } catch (e) {
        this.logger.error(`Failed to disburse to ${assignment.beneficiaryId}: ${(e as Error).message}`)
      }
    }
  }

  async getTokenBalance(walletAddress: string, projectId: string): Promise<number> {
    try {
      const mintAddress = this.getMintAddress()
      const walletPubkey = new PublicKey(walletAddress)
      const treasury = this.anchorService.treasury

      const ata = await getOrCreateAssociatedTokenAccount(
        this.connection, treasury, mintAddress, walletPubkey,
      )
      const balance = await this.connection.getTokenAccountBalance(ata.address)
      return Number(balance.value.amount)
    } catch {
      return 0
    }
  }
}
