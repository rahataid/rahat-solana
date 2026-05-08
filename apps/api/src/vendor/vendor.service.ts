import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common'
import { PrismaService } from '../prisma/prisma.service'
import { TokenService } from '../token/token.service'
import { IsString, IsOptional } from 'class-validator'

export class CreateVendorDto {
  @IsString() name: string
  @IsString() phone: string
  @IsString() address: string
  @IsString() @IsOptional() walletAddress?: string
}

export class RedeemDto {
  @IsString() beneficiaryId: string
  @IsString() inkindAssignmentId: string
  @IsString() @IsOptional() vendorId?: string
}

@Injectable()
export class VendorService {
  constructor(
    private prisma: PrismaService,
    private tokenService: TokenService,
  ) {}

  findAll() {
    return this.prisma.vendor.findMany({
      include: {
        projects: { include: { project: { select: { id: true, name: true } } } },
        _count: { select: { redemptions: true } },
      },
    })
  }

  findOne(id: string) {
    return this.prisma.vendor.findUnique({
      where: { id },
      include: {
        projects: { include: { project: true } },
        redemptions: {
          include: {
            beneficiary: { select: { id: true, name: true } },
            inkindAssignment: { include: { inkind: true } },
          },
          orderBy: { redeemedAt: 'desc' },
        },
      },
    })
  }

  create(dto: CreateVendorDto) {
    return this.prisma.vendor.create({ data: dto })
  }

  update(id: string, dto: Partial<CreateVendorDto> & { isActive?: boolean }) {
    return this.prisma.vendor.update({ where: { id }, data: dto })
  }

  async assignToProjects(vendorId: string, projectIds: string[]) {
    for (const projectId of projectIds) {
      await this.prisma.vendorProject.upsert({
        where: { vendorId_projectId: { vendorId, projectId } },
        update: {},
        create: { vendorId, projectId },
      })
    }
    return this.findOne(vendorId)
  }

  // ─── Vendor App API endpoints ─────────────────────────────────────────────

  async registerWalkIn(dto: {
    name: string
    phone: string
    age: number
    address: string
    govtId: string
    projectId: string
    vendorId: string
  }) {
    const existing = await this.prisma.beneficiary.findUnique({ where: { govtId: dto.govtId } })
    if (existing) throw new BadRequestException('Beneficiary already registered')

    // Verify vendor is assigned to this project
    const vendorProject = await this.prisma.vendorProject.findUnique({
      where: { vendorId_projectId: { vendorId: dto.vendorId, projectId: dto.projectId } },
    })
    if (!vendorProject) throw new BadRequestException('Vendor not authorized for this project')

    const { vendorId, projectId, ...beneficiaryData } = dto

    const beneficiary = await this.prisma.beneficiary.create({
      data: { ...beneficiaryData, source: 'WALK_IN' },
    })

    await this.prisma.projectBeneficiary.create({
      data: { projectId, beneficiaryId: beneficiary.id, source: 'WALK_IN' },
    })

    const walletAddress = await this.tokenService.createBeneficiaryWallet(beneficiary.id)

    const walkInInkind = await this.prisma.inKind.findFirst({
      where: { projectId, type: 'WALK_IN', status: { not: 'FULLY_REDEEMED' } },
    })

    let inkindAssignmentId: string | null = null
    if (walkInInkind) {
      const activationPhase = await this.prisma.phase.findFirst({
        where: { projectId, isTriggerPhase: true, status: 'ACTIVE' },
      })

      const assignment = await this.prisma.inKindAssignment.create({
        data: {
          inkindId: walkInInkind.id,
          beneficiaryId: beneficiary.id,
          quantity: walkInInkind.quantityPerBeneficiary,
          status: activationPhase ? 'REDEEMABLE' : 'ASSIGNED',
        },
      })
      inkindAssignmentId = assignment.id

      try {
        await this.tokenService.mintTokensToBeneficiary(
          beneficiary.id,
          walkInInkind.id,
          walkInInkind.quantityPerBeneficiary,
          projectId,
        )
      } catch (e) {
        console.error('Token mint failed:', (e as Error).message)
      }
    }

    return { beneficiaryId: beneficiary.id, walletAddress, inkindAssignmentId }
  }

  async findBeneficiaryByGovtId(govtId: string, projectId?: string) {
    const b = await this.prisma.beneficiary.findUnique({
      where: { govtId },
      include: {
        inkindAssignments: {
          where: projectId
            ? { inkind: { projectId }, status: { in: ['REDEEMABLE', 'ASSIGNED'] } }
            : { status: { in: ['REDEEMABLE', 'ASSIGNED'] } },
          include: { inkind: { select: { id: true, name: true, projectId: true } } },
        },
      },
    })
    if (!b) throw new NotFoundException('Beneficiary not found')
    return b
  }

  async redeem(vendorId: string, dto: RedeemDto) {
    const [vendor, assignment] = await Promise.all([
      this.prisma.vendor.findUnique({ where: { id: vendorId } }),
      this.prisma.inKindAssignment.findUnique({
        where: { id: dto.inkindAssignmentId },
        include: { inkind: true, beneficiary: true },
      }),
    ])

    if (!vendor) throw new NotFoundException('Vendor not found')
    if (!assignment) throw new NotFoundException('Assignment not found')
    if (assignment.status !== 'REDEEMABLE') {
      throw new BadRequestException(`Assignment status is ${assignment.status}, not REDEEMABLE`)
    }
    if (!vendor.walletAddress) {
      throw new BadRequestException('Vendor has no wallet address')
    }

    // Verify vendor authorized for this project
    const vendorProject = await this.prisma.vendorProject.findUnique({
      where: { vendorId_projectId: { vendorId, projectId: assignment.inkind.projectId } },
    })
    if (!vendorProject) throw new BadRequestException('Vendor not authorized for this project')

    // Execute on-chain transfer
    const sig = await this.tokenService.transferToVendor(
      assignment.beneficiaryId,
      vendor.walletAddress,
      assignment.quantity,
      assignment.inkind.projectId,
      assignment.id,
    )

    // Record
    await this.prisma.vendorRedemption.create({
      data: {
        vendorId,
        beneficiaryId: assignment.beneficiaryId,
        inkindAssignmentId: assignment.id,
        projectId: assignment.inkind.projectId,
        tokenAmount: assignment.quantity,
        onChainSig: sig,
      },
    })

    await this.prisma.inKindAssignment.update({
      where: { id: assignment.id },
      data: { status: 'REDEEMED', redeemedAt: new Date() },
    })

    await this.prisma.tokenTransaction.create({
      data: {
        beneficiaryId: assignment.beneficiaryId,
        vendorId,
        inkindId: assignment.inkindId,
        projectId: assignment.inkind.projectId,
        fromAddress: assignment.beneficiary.walletAddress!,
        toAddress: vendor.walletAddress!,
        amount: assignment.quantity,
        txType: 'REDEMPTION_TO_VENDOR',
        onChainSig: sig,
        confirmedAt: new Date(),
      },
    })

    return { success: true, txSig: sig, redeemedAt: new Date().toISOString() }
  }
}
