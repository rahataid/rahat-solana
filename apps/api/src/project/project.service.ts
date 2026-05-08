import { Injectable, NotFoundException, Logger } from '@nestjs/common'
import { PrismaService } from '../prisma/prisma.service'
import { TokenService } from '../token/token.service'
import { ProjectType, ProjectStatus, BeneficiarySource } from '@rahat/db'
import { IsString, IsEnum, IsOptional } from 'class-validator'

export class CreateProjectDto {
  @IsString() name: string
  @IsEnum(ProjectType) type: ProjectType
  @IsString() @IsOptional() description?: string
  @IsString() @IsOptional() sensorId?: string
  @IsString() @IsOptional() coverageArea?: string
}

export class AssignGroupsDto {
  groupIds: string[]
  assignedBy: string
}

@Injectable()
export class ProjectService {
  private readonly logger = new Logger(ProjectService.name)

  constructor(
    private prisma: PrismaService,
    private tokenService: TokenService,
  ) {}

  findAll(opts: { status?: ProjectStatus; type?: ProjectType; search?: string }) {
    this.logger.log(`[findAll] status=${opts.status} type=${opts.type} search=${opts.search}`)
    return this.prisma.project.findMany({
      where: {
        ...(opts.status && { status: opts.status }),
        ...(opts.type && { type: opts.type }),
        ...(opts.search && { name: { contains: opts.search, mode: 'insensitive' } }),
      },
      include: {
        sensor: { select: { id: true, name: true, location: true, type: true } },
        _count: {
          select: { beneficiaries: true, inkinds: true, phases: true },
        },
        phases: { orderBy: { order: 'asc' } },
      },
      orderBy: { createdAt: 'desc' },
    })
  }

  async findOne(id: string) {
    const project = await this.prisma.project.findUnique({
      where: { id },
      include: {
        sensor: true,
        phases: { orderBy: { order: 'asc' }, include: { triggers: true } },
        inkinds: true,
        groups: { include: { group: { include: { _count: { select: { beneficiaries: true } } } } } },
        _count: { select: { beneficiaries: true } },
      },
    })
    if (!project) throw new NotFoundException('Project not found')
    return project
  }

  async create(dto: CreateProjectDto) {
    this.logger.log(`[create] name=${dto.name} type=${dto.type}`)
    const project = await this.prisma.project.create({
      data: {
        name: dto.name,
        type: dto.type,
        description: dto.description,
        sensorId: dto.sensorId,
        coverageArea: dto.coverageArea,
        status: 'DRAFT',
      },
    })

    // Create default phases
    await this.prisma.phase.createMany({
      data: [
        { projectId: project.id, name: 'Readiness', order: 1, isTriggerPhase: false },
        { projectId: project.id, name: 'Preparedness', order: 2, isTriggerPhase: false },
        { projectId: project.id, name: 'Activation', order: 3, isTriggerPhase: true },
      ],
    })

    // Create treasury wallet
    try {
      await this.tokenService.createProjectTreasury(project.id)
    } catch (e) {
      console.error('Treasury creation failed:', (e as Error).message)
    }

    return this.findOne(project.id)
  }

  update(id: string, dto: Partial<CreateProjectDto> & { status?: ProjectStatus }) {
    return this.prisma.project.update({ where: { id }, data: dto })
  }

  async assignGroups(projectId: string, groupIds: string[], assignedBy: string) {
    this.logger.log(`[assignGroups] projectId=${projectId} groupIds=${groupIds.join(',')} assignedBy=${assignedBy}`)
    const project = await this.findOne(projectId)

    for (const groupId of groupIds) {
      await this.prisma.projectGroup.upsert({
        where: { projectId_groupId: { projectId, groupId } },
        update: {},
        create: { projectId, groupId, assignedBy },
      })

      // Add all beneficiaries in group to project
      const beneficiaries = await this.prisma.beneficiary.findMany({ where: { groupId } })
      for (const b of beneficiaries) {
        await this.prisma.projectBeneficiary.upsert({
          where: { projectId_beneficiaryId: { projectId, beneficiaryId: b.id } },
          update: {},
          create: { projectId, beneficiaryId: b.id, source: 'EXCEL_IMPORT' },
        })

        // Create wallet if doesn't exist
        if (!b.walletAddress) {
          this.tokenService.createBeneficiaryWallet(b.id).catch(console.error)
        }
      }
    }

    return this.findOne(projectId)
  }

  async getProjectGroups(projectId: string) {
    this.logger.log(`[getProjectGroups] projectId=${projectId}`)
    const projectGroups = await this.prisma.projectGroup.findMany({
      where: { projectId },
      include: {
        group: {
          include: {
            beneficiaries: {
              select: { id: true, name: true, phone: true, walletAddress: true, govtId: true },
            },
            _count: { select: { beneficiaries: true } },
          },
        },
      },
    })
    return projectGroups.map((pg) => pg.group)
  }

  async getProjectBeneficiaries(projectId: string, source?: string) {
    this.logger.log(`[getProjectBeneficiaries] projectId=${projectId} source=${source ?? 'ALL'}`)

    const validSources: string[] = ['EXCEL_IMPORT', 'WALK_IN', 'MANUAL']
    const safeSource = source && validSources.includes(source) ? (source as BeneficiarySource) : undefined

    if (source && !safeSource) {
      this.logger.warn(`[getProjectBeneficiaries] Ignoring unknown source filter: "${source}"`)
    }

    return this.prisma.beneficiary.findMany({
      where: {
        projectAssignments: { some: { projectId } },
        ...(safeSource && { source: safeSource }),
      },
      include: {
        group: { select: { id: true, name: true } },
        inkindAssignments: {
          where: { inkind: { projectId } },
          include: { inkind: { select: { id: true, name: true, type: true } } },
        },
      },
    })
  }

  async getDashboardStats() {
    const [projects, beneficiaries, tokenTxs] = await Promise.all([
      this.prisma.project.groupBy({ by: ['status'], _count: { id: true } }),
      this.prisma.beneficiary.count(),
      this.prisma.tokenTransaction.aggregate({ _sum: { amount: true } }),
    ])

    const recentActivations = await this.prisma.phase.findMany({
      where: { status: 'ACTIVE', activatedAt: { not: null } },
      include: { project: { select: { id: true, name: true } } },
      orderBy: { activatedAt: 'desc' },
      take: 5,
    })

    const pendingTriggers = await this.prisma.trigger.findMany({
      where: { status: 'THRESHOLD_MET' },
      include: { project: { select: { id: true, name: true } }, sensor: true },
    })

    return {
      projects: Object.fromEntries(projects.map((p) => [p.status, p._count.id])),
      totalBeneficiaries: beneficiaries,
      totalTokensDisbursed: tokenTxs._sum.amount || 0,
      recentActivations,
      pendingTriggers,
    }
  }
}
