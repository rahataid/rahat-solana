import { Injectable, NotFoundException, BadRequestException, Logger } from '@nestjs/common'
import { PrismaService } from '../prisma/prisma.service'
import { TokenService } from '../token/token.service'
import { NotificationService } from '../notification/notification.service'
import { WsGateway } from '../notification/ws.gateway'
import { BeneficiarySource } from '@rahat/db'
import * as XLSX from 'xlsx'
import { IsString, IsInt, IsOptional, IsEnum, Min } from 'class-validator'
import { Type } from 'class-transformer'

export class CreateBeneficiaryDto {
  @IsString() name: string
  @IsString() address: string
  @IsString() phone: string
  @IsInt() @Min(1) @Type(() => Number) age: number
  @IsString() govtId: string
  @IsString() @IsOptional() groupId?: string
  @IsEnum(BeneficiarySource) @IsOptional() source?: BeneficiarySource
}

export class CreateWalkInDto {
  @IsString() name: string
  @IsString() address: string
  @IsString() phone: string
  @IsInt() @Min(1) @Type(() => Number) age: number
  @IsString() govtId: string
  @IsString() projectId: string
}

@Injectable()
export class BeneficiaryService {
  private readonly logger = new Logger(BeneficiaryService.name)

  constructor(
    private prisma: PrismaService,
    private tokenService: TokenService,
    private notificationService: NotificationService,
    private wsGateway: WsGateway,
  ) {}

  findAll(opts: { search?: string; groupId?: string; source?: BeneficiarySource; projectId?: string }) {
    this.logger.log(`[findAll] search=${opts.search} groupId=${opts.groupId} source=${opts.source} projectId=${opts.projectId}`)
    const where: any = {}
    if (opts.search) {
      where.OR = [
        { name: { contains: opts.search, mode: 'insensitive' } },
        { govtId: { contains: opts.search, mode: 'insensitive' } },
        { phone: { contains: opts.search } },
      ]
    }
    if (opts.groupId) where.groupId = opts.groupId
    if (opts.source) where.source = opts.source
    if (opts.projectId) {
      where.projectAssignments = { some: { projectId: opts.projectId } }
    }

    return this.prisma.beneficiary.findMany({
      where,
      include: {
        group: { select: { id: true, name: true } },
        _count: { select: { projectAssignments: true, inkindAssignments: true } },
      },
      orderBy: { createdAt: 'desc' },
    })
  }

  async findOne(id: string) {
    const b = await this.prisma.beneficiary.findUnique({
      where: { id },
      include: {
        group: true,
        inkindAssignments: { include: { inkind: true } },
        tokenTransactions: { orderBy: { createdAt: 'desc' } },
        projectAssignments: { include: { project: { select: { id: true, name: true, status: true } } } },
      },
    })
    if (!b) throw new NotFoundException('Beneficiary not found')
    return b
  }

  async create(dto: CreateBeneficiaryDto) {
    return this.prisma.beneficiary.create({ data: dto })
  }

  update(id: string, dto: Partial<CreateBeneficiaryDto>) {
    return this.prisma.beneficiary.update({ where: { id }, data: dto })
  }

  async createWalkIn(dto: CreateWalkInDto) {
    this.logger.log(`[createWalkIn] govtId=${dto.govtId} name=${dto.name} projectId=${dto.projectId}`)
    const existing = await this.prisma.beneficiary.findUnique({ where: { govtId: dto.govtId } })
    if (existing) throw new BadRequestException('Beneficiary with this govtId already exists')

    const { projectId, ...beneficiaryData } = dto

    const beneficiary = await this.prisma.beneficiary.create({
      data: { ...beneficiaryData, source: 'WALK_IN' },
    })

    // Link to project
    await this.prisma.projectBeneficiary.create({
      data: { projectId, beneficiaryId: beneficiary.id, source: 'WALK_IN' },
    })

    // Create wallet
    const walletAddress = await this.tokenService.createBeneficiaryWallet(beneficiary.id)
    this.logger.log(`[createWalkIn] Wallet created for beneficiary=${beneficiary.id} wallet=${walletAddress}`)
    this.wsGateway.broadcast('WALLET_CREATED', { beneficiaryId: beneficiary.id, walletAddress })

    // Find walk-in inkind for the project and auto-assign if phase is active
    const walkInInkind = await this.prisma.inKind.findFirst({
      where: { projectId, type: 'WALK_IN', status: { not: 'FULLY_REDEEMED' } },
    })

    if (walkInInkind) {
      this.logger.log(`[createWalkIn] Found WALK_IN inkind=${walkInInkind.id} name=${walkInInkind.name} qty=${walkInInkind.quantityPerBeneficiary}`)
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

      // Mint tokens
      try {
        const mintSig = await this.tokenService.mintTokensToBeneficiary(
          beneficiary.id,
          walkInInkind.id,
          walkInInkind.quantityPerBeneficiary,
          projectId,
        )
        this.logger.log(`[createWalkIn] Mint SUCCESS sig=${mintSig} for beneficiary=${beneficiary.id}`)
      } catch (e) {
        this.logger.error(`[createWalkIn] Mint FAILED for beneficiary=${beneficiary.id}: ${(e as Error).message}`)
      }
    } else {
      this.logger.log(`[createWalkIn] No active WALK_IN inkind found for project=${projectId}`)
    }

    return this.prisma.beneficiary.findUnique({
      where: { id: beneficiary.id },
      include: { inkindAssignments: { include: { inkind: true } } },
    })
  }

  async createWalletForBeneficiary(beneficiaryId: string) {
    const b = await this.prisma.beneficiary.findUnique({ where: { id: beneficiaryId } })
    if (!b) throw new NotFoundException('Beneficiary not found')
    if (b.walletAddress) return { walletAddress: b.walletAddress, message: 'Already has wallet' }
    const walletAddress = await this.tokenService.createBeneficiaryWallet(beneficiaryId)
    this.wsGateway.broadcast('WALLET_CREATED', { beneficiaryId, walletAddress })
    return { walletAddress }
  }

  async importFromExcel(buffer: Buffer, userId: string) {
    const workbook = XLSX.read(buffer, { type: 'buffer' })
    const sheet = workbook.Sheets[workbook.SheetNames[0]]
    const rows: any[] = XLSX.utils.sheet_to_json(sheet)

    let created = 0
    let skipped = 0
    let groupsCreated = 0
    const errors: { row: number; reason: string }[] = []
    const groupCache = new Map<string, string>()

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i]
      const rowNum = i + 2

      try {
        const { name, address, phone, age, govtId, groupName } = row

        if (!name || !govtId) {
          errors.push({ row: rowNum, reason: 'Missing required fields: name, govtId' })
          skipped++
          continue
        }

        // Upsert group
        let groupId: string | undefined
        if (groupName) {
          if (groupCache.has(groupName)) {
            groupId = groupCache.get(groupName)
          } else {
            const group = await this.prisma.group.upsert({
              where: { name: groupName },
              update: {},
              create: { name: groupName },
            })
            groupCache.set(groupName, group.id)
            if (!groupCache.has(groupName)) groupsCreated++
            groupId = group.id
          }
        }

        // Check duplicate
        const existing = await this.prisma.beneficiary.findUnique({ where: { govtId } })
        if (existing) {
          errors.push({ row: rowNum, reason: `Duplicate govtId: ${govtId}` })
          skipped++
          continue
        }

        await this.prisma.beneficiary.create({
          data: {
            name: String(name),
            address: String(address || ''),
            phone: String(phone || ''),
            age: parseInt(String(age || 0)),
            govtId: String(govtId),
            groupId,
            source: 'EXCEL_IMPORT',
          },
        })
        created++
      } catch (e) {
        errors.push({ row: rowNum, reason: (e as Error).message })
        skipped++
      }
    }

    const result = { created, skipped, errors, groupsCreated: groupCache.size }

    await this.notificationService.create({
      type: 'IMPORT_COMPLETE',
      title: 'Excel import complete',
      message: `${created} beneficiaries created, ${skipped} skipped`,
    })
    this.wsGateway.broadcast('IMPORT_COMPLETE', result)

    return result
  }

  getExcelTemplate() {
    const wb = XLSX.utils.book_new()
    const ws = XLSX.utils.aoa_to_sheet([
      ['name', 'address', 'phone', 'age', 'govtId', 'groupName'],
      ['Ram Bahadur Thapa', 'Ward 3, Deukhuri', '9841000001', 45, 'NID-SAMPLE-001', 'Village A'],
    ])
    XLSX.utils.book_append_sheet(wb, ws, 'Beneficiaries')
    return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' })
  }
}
