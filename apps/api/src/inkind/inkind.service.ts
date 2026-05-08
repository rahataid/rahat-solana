import { Injectable, NotFoundException, BadRequestException, Logger } from '@nestjs/common'
import { PrismaService } from '../prisma/prisma.service'
import { TokenService } from '../token/token.service'
import { AnchorService } from '../solana/anchor.service'
import { NotificationService } from '../notification/notification.service'
import { WsGateway } from '../notification/ws.gateway'
import { InKindType, InKindStatus } from '@rahat/db'
import { IsString, IsInt, IsOptional, IsEnum, Min } from 'class-validator'
import { Type } from 'class-transformer'
import { PublicKey } from '@solana/web3.js'
import * as anchor from '@coral-xyz/anchor'

// ─── Helpers ─────────────────────────────────────────────────────────────────

function toBytes32(id: string): number[] {
  const buf = Buffer.alloc(32, 0)
  buf.write(id, 0, 'utf8')
  return [...buf]
}

function toBytes64(str: string): number[] {
  const buf = Buffer.alloc(64, 0)
  buf.write(str, 0, 'utf8')
  return [...buf]
}

export class CreateInKindDto {
  @IsString() projectId: string
  @IsString() name: string
  @IsString() @IsOptional() description?: string
  @IsEnum(InKindType) type: InKindType
  @IsInt() @Min(1) @Type(() => Number) quantityPerBeneficiary: number
  @IsInt() @Min(1) @Type(() => Number) totalStock: number
}

export class AssignInKindToGroupDto {
  groupIds: string[]
}

@Injectable()
export class InKindService {
  private readonly logger = new Logger(InKindService.name)

  constructor(
    private prisma: PrismaService,
    private tokenService: TokenService,
    private anchorService: AnchorService,
    private notificationService: NotificationService,
    private wsGateway: WsGateway,
  ) {}

  async findByProject(projectId: string) {
    this.logger.log(`[findByProject] projectId=${projectId}`)
    const inkinds = await this.prisma.inKind.findMany({
      where: { projectId },
      include: {
        assignments: {
          select: {
            id: true,
            status: true,
            quantity: true,
            onChainTxSig: true,
            beneficiary: { select: { id: true, name: true } },
          },
        },
        _count: { select: { assignments: true } },
      },
      orderBy: { id: 'asc' },
    })

    // Compute stock stats per inkind
    return inkinds.map((ik) => {
      const assignedStock = ik.assignments
        .filter((a) => a.status !== 'EXPIRED')
        .reduce((sum, a) => sum + a.quantity, 0)
      const redeemedCount = ik.assignments.filter((a) => a.status === 'REDEEMED').length
      const remainingStock = Math.max(0, ik.totalStock - assignedStock)
      this.logger.log(
        `[findByProject] inkind=${ik.name} totalStock=${ik.totalStock} assignedStock=${assignedStock} remaining=${remainingStock} redeemed=${redeemedCount}`,
      )
      return { ...ik, assignedStock, remainingStock, redeemedCount }
    })
  }

  async findOne(id: string) {
    this.logger.log(`[findOne] inkindId=${id}`)
    const inkind = await this.prisma.inKind.findUnique({
      where: { id },
      include: {
        assignments: {
          include: { beneficiary: { select: { id: true, name: true, walletAddress: true } } },
        },
      },
    })
    if (!inkind) throw new NotFoundException('InKind not found')
    return inkind
  }

  create(dto: CreateInKindDto) {
    this.logger.log(`[create] projectId=${dto.projectId} name=${dto.name} type=${dto.type} totalStock=${dto.totalStock}`)
    return this.prisma.inKind.create({ data: dto })
  }

  update(id: string, dto: Partial<CreateInKindDto> & { status?: InKindStatus }) {
    this.logger.log(`[update] inkindId=${id} data=${JSON.stringify(dto)}`)
    return this.prisma.inKind.update({ where: { id }, data: dto })
  }

  async assignToGroups(inkindId: string, groupIds: string[]) {
    this.logger.log(`[assignToGroups] inkindId=${inkindId} groupIds=${groupIds.join(',')}`)
    const inkind = await this.prisma.inKind.findUnique({ where: { id: inkindId } })
    if (!inkind) throw new NotFoundException('InKind not found')

    // ── Stock locking check ───────────────────────────────────────────────────
    // Count how many tokens are already locked (all non-expired assignments)
    const lockedAgg = await this.prisma.inKindAssignment.aggregate({
      where: { inkindId, status: { not: 'EXPIRED' } },
      _sum: { quantity: true },
    })
    const lockedStock = lockedAgg._sum.quantity ?? 0

    // Count how many beneficiaries we are about to assign
    const targetBeneficiaryIds = new Set<string>()
    for (const groupId of groupIds) {
      const members = await this.prisma.beneficiary.findMany({
        where: { groupId },
        select: { id: true },
      })
      members.forEach((m) => targetBeneficiaryIds.add(m.id))
    }

    // Exclude those already assigned
    const alreadyAssigned = await this.prisma.inKindAssignment.findMany({
      where: { inkindId, beneficiaryId: { in: [...targetBeneficiaryIds] }, status: { not: 'EXPIRED' } },
      select: { beneficiaryId: true },
    })
    const alreadyAssignedIds = new Set(alreadyAssigned.map((a) => a.beneficiaryId))
    const newCount = [...targetBeneficiaryIds].filter((id) => !alreadyAssignedIds.has(id)).length
    const newTokensNeeded = newCount * inkind.quantityPerBeneficiary
    const remainingStock = inkind.totalStock - lockedStock

    this.logger.log(
      `[assignToGroups] inkind=${inkind.name} totalStock=${inkind.totalStock} lockedStock=${lockedStock} ` +
      `remainingStock=${remainingStock} newBeneficiaries=${newCount} tokensNeeded=${newTokensNeeded}`,
    )

    if (newTokensNeeded > remainingStock) {
      throw new BadRequestException(
        `Insufficient stock: need ${newTokensNeeded} tokens for ${newCount} beneficiaries, ` +
        `but only ${remainingStock} remaining (${lockedStock} locked, ${inkind.totalStock} total).`,
      )
    }

    let totalAssigned = 0
    const errors: string[] = []

    for (const groupId of groupIds) {
      this.logger.log(`[assignToGroups] Processing group=${groupId}`)
      const beneficiaries = await this.prisma.beneficiary.findMany({ where: { groupId } })
      this.logger.log(`[assignToGroups] Group ${groupId} has ${beneficiaries.length} beneficiaries`)

      for (const b of beneficiaries) {
        try {
          // Ensure wallet
          if (!b.walletAddress) {
            this.logger.log(`[assignToGroups] Creating wallet for beneficiary=${b.id} name=${b.name}`)
            await this.tokenService.createBeneficiaryWallet(b.id)
          }

          // Skip already assigned
          const existing = await this.prisma.inKindAssignment.findFirst({
            where: { inkindId, beneficiaryId: b.id },
          })
          if (existing) {
            this.logger.log(`[assignToGroups] Skipping ${b.name} — already assigned`)
            continue
          }

          const assignment = await this.prisma.inKindAssignment.create({
            data: {
              inkindId,
              beneficiaryId: b.id,
              groupId,
              quantity: inkind.quantityPerBeneficiary,
              status: 'ASSIGNED',
            },
          })

          this.logger.log(`[assignToGroups] Assignment created id=${assignment.id} for beneficiary=${b.name}`)

          // Mint tokens on-chain
          this.logger.log(`[assignToGroups] Minting ${inkind.quantityPerBeneficiary} RAHAT to ${b.walletAddress} for inkind=${inkind.name}`)
          const sig = await this.tokenService.mintTokensToBeneficiary(
            b.id,
            inkindId,
            inkind.quantityPerBeneficiary,
            inkind.projectId,
          )
          this.logger.log(`[assignToGroups] Mint success txSig=${sig} beneficiary=${b.name}`)

          await this.prisma.inKindAssignment.update({
            where: { id: assignment.id },
            data: { onChainTxSig: sig },
          })

          // Record on inkind_registry (non-fatal)
          await this._recordInKindOnChain(inkind.projectId, inkindId, groupId, inkind.name, beneficiaries.length, inkind.quantityPerBeneficiary * beneficiaries.length)

          totalAssigned++
        } catch (e) {
          const err = e as any
          const msg = `Beneficiary ${b.id} (${b.name}): ${err.message}`
          this.logger.error(`[assignToGroups] MINT FAILED — ${msg}`)
          if (err.logs?.length) {
            this.logger.error(`[assignToGroups] Anchor logs:\n${(err.logs as string[]).join('\n')}`)
          }
          if (err.cause) {
            this.logger.error(`[assignToGroups] Caused by: ${JSON.stringify(err.cause)}`)
          }
          errors.push(msg)
        }
      }
    }

    // Update inkind status
    await this.prisma.inKind.update({
      where: { id: inkindId },
      data: { status: 'ASSIGNED' },
    })

    this.logger.log(`[assignToGroups] Done. totalAssigned=${totalAssigned} errors=${errors.length}`)

    await this.notificationService.create({
      type: 'INKIND_ASSIGNED',
      title: `InKind assigned: ${inkind.name}`,
      message: `${totalAssigned} tokens assigned to ${groupIds.length} group(s)`,
      projectId: inkind.projectId,
    })
    this.wsGateway.broadcast('INKIND_ASSIGNED', {
      projectId: inkind.projectId,
      inkindId,
      count: totalAssigned,
    })

    return { totalAssigned, errors }
  }

  async assignToIndividual(inkindId: string, beneficiaryId: string) {
    this.logger.log(`[assignToIndividual] inkindId=${inkindId} beneficiaryId=${beneficiaryId}`)
    const [inkind, beneficiary] = await Promise.all([
      this.prisma.inKind.findUnique({ where: { id: inkindId } }),
      this.prisma.beneficiary.findUnique({ where: { id: beneficiaryId } }),
    ])
    if (!inkind || !beneficiary) throw new NotFoundException()

    // Stock check
    const lockedAgg = await this.prisma.inKindAssignment.aggregate({
      where: { inkindId, status: { not: 'EXPIRED' } },
      _sum: { quantity: true },
    })
    const lockedStock = lockedAgg._sum.quantity ?? 0
    const remainingStock = inkind.totalStock - lockedStock
    this.logger.log(`[assignToIndividual] totalStock=${inkind.totalStock} locked=${lockedStock} remaining=${remainingStock} needed=${inkind.quantityPerBeneficiary}`)

    if (inkind.quantityPerBeneficiary > remainingStock) {
      throw new BadRequestException(
        `Insufficient stock: need ${inkind.quantityPerBeneficiary} tokens but only ${remainingStock} remaining.`,
      )
    }

    if (!beneficiary.walletAddress) {
      this.logger.log(`[assignToIndividual] Creating wallet for beneficiary=${beneficiaryId}`)
      await this.tokenService.createBeneficiaryWallet(beneficiaryId)
    }

    const assignment = await this.prisma.inKindAssignment.create({
      data: {
        inkindId,
        beneficiaryId,
        quantity: inkind.quantityPerBeneficiary,
        status: 'ASSIGNED',
      },
    })

    this.logger.log(`[assignToIndividual] Minting ${inkind.quantityPerBeneficiary} RAHAT to beneficiary=${beneficiary.name}`)
    let sig: string
    try {
      sig = await this.tokenService.mintTokensToBeneficiary(
        beneficiaryId,
        inkindId,
        inkind.quantityPerBeneficiary,
        inkind.projectId,
      )
      this.logger.log(`[assignToIndividual] Mint SUCCESS txSig=${sig}`)
    } catch (e) {
      const err = e as any
      this.logger.error(`[assignToIndividual] Mint FAILED: ${err.message}`)
      if (err.logs?.length) {
        this.logger.error(`[assignToIndividual] Anchor logs:\n${(err.logs as string[]).join('\n')}`)
      }
      if (err.cause) {
        this.logger.error(`[assignToIndividual] Caused by: ${JSON.stringify(err.cause)}`)
      }
      throw e
    }

    return this.prisma.inKindAssignment.update({
      where: { id: assignment.id },
      data: { onChainTxSig: sig },
    })
  }

  async getAssignmentLog(projectId: string) {
    this.logger.log(`[getAssignmentLog] projectId=${projectId}`)
    const assignments = await this.prisma.inKindAssignment.findMany({
      where: { inkind: { projectId } },
      include: {
        inkind: { select: { id: true, name: true, type: true } },
        beneficiary: { select: { id: true, name: true, govtId: true, walletAddress: true } },
      },
      orderBy: { id: 'desc' },
      take: 500,
    })

    // Compute summary stats for the log
    const total = assignments.length
    const redeemed = assignments.filter((a) => a.status === 'REDEEMED').length
    const assigned = assignments.filter((a) => a.status === 'ASSIGNED').length
    const redeemable = assignments.filter((a) => a.status === 'REDEEMABLE').length
    const withTx = assignments.filter((a) => a.onChainTxSig).length

    this.logger.log(
      `[getAssignmentLog] total=${total} assigned=${assigned} redeemable=${redeemable} redeemed=${redeemed} withTx=${withTx}`,
    )

    return assignments
  }

  private async _recordInKindOnChain(
    projectId: string,
    inkindId: string,
    groupId: string,
    inkindName: string,
    beneficiaryCount: number,
    totalTokens: number,
  ): Promise<void> {
    try {
      const treasury = this.anchorService.treasury
      const program = this.anchorService.inkindRegistryProgram

      const projectIdBytes = toBytes32(projectId)
      const inkindIdBytes = toBytes32(inkindId)
      const groupIdBytes = toBytes32(groupId)

      const [inkindRecordPda] = PublicKey.findProgramAddressSync(
        [
          Buffer.from('inkind'),
          Buffer.from(projectIdBytes),
          Buffer.from(inkindIdBytes),
          Buffer.from(groupIdBytes),
        ],
        program.programId,
      )

      this.logger.log(
        `[_recordInKindOnChain] Recording on-chain: project=${projectId} inkind=${inkindId} group=${groupId} count=${beneficiaryCount} tokens=${totalTokens}`,
      )

      await (program.methods as any)
        .assign(
          projectIdBytes,
          inkindIdBytes,
          groupIdBytes,
          toBytes64(inkindName),
          beneficiaryCount,
          new anchor.BN(totalTokens),
        )
        .accounts({
          treasury: treasury.publicKey,
          inkindRecord: inkindRecordPda,
          systemProgram: anchor.web3.SystemProgram.programId,
        })
        .rpc()

      this.logger.log(`[_recordInKindOnChain] On-chain record saved for inkind=${inkindId} group=${groupId}`)
    } catch (e) {
      // Non-fatal: log but don't fail the assignment
      this.logger.warn(`[_recordInKindOnChain] Non-fatal failure: ${(e as Error).message}`)
    }
  }
}
