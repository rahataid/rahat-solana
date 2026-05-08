import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common'
import { PrismaService } from '../prisma/prisma.service'
import { TokenService } from '../token/token.service'
import { NotificationService } from '../notification/notification.service'
import { WsGateway } from '../notification/ws.gateway'
import { TriggerLogic } from '@rahat/db'
import { IsString, IsInt, IsOptional, IsBoolean, IsEnum } from 'class-validator'
import { Type } from 'class-transformer'

export class CreatePhaseDto {
  @IsString() projectId: string
  @IsString() name: string
  @IsInt() @Type(() => Number) order: number
  @IsBoolean() @IsOptional() isTriggerPhase?: boolean
  @IsEnum(TriggerLogic) @IsOptional() triggerLogic?: TriggerLogic
}

export class UpdatePhaseDto {
  @IsString() @IsOptional() name?: string
  @IsBoolean() @IsOptional() isTriggerPhase?: boolean
  @IsEnum(TriggerLogic) @IsOptional() triggerLogic?: TriggerLogic
}

@Injectable()
export class PhaseService {
  constructor(
    private prisma: PrismaService,
    private tokenService: TokenService,
    private notificationService: NotificationService,
    private wsGateway: WsGateway,
  ) {}

  findByProject(projectId: string) {
    return this.prisma.phase.findMany({
      where: { projectId },
      include: {
        triggers: { include: { sensor: true } },
        auditLogs: { orderBy: { createdAt: 'desc' }, take: 5 },
      },
      orderBy: { order: 'asc' },
    })
  }

  async advance(phaseId: string, userId: string) {
    const phase = await this.prisma.phase.findUnique({
      where: { id: phaseId },
      include: { triggers: true },
    })
    if (!phase) throw new NotFoundException('Phase not found')
    if (phase.isTriggerPhase) throw new BadRequestException('Trigger phase can only be activated by a trigger')
    if (phase.status !== 'PENDING') throw new BadRequestException('Phase is not in PENDING state')

    return this.activate(phaseId, userId)
  }

  async activate(phaseId: string, activatedBy: string) {
    const phase = await this.prisma.phase.findUnique({ where: { id: phaseId } })
    if (!phase) throw new NotFoundException()

    const updated = await this.prisma.phase.update({
      where: { id: phaseId },
      data: { status: 'ACTIVE', activatedAt: new Date(), activatedBy },
    })

    await this.prisma.auditLog.create({
      data: {
        userId: activatedBy === 'auto' ? null : activatedBy,
        action: 'PHASE_ACTIVATED',
        entityType: 'Phase',
        entityId: phaseId,
        metadata: { phaseName: phase.name, projectId: phase.projectId, activatedBy },
      },
    })

    await this.notificationService.create({
      type: 'PHASE_ACTIVATED',
      title: `Phase activated: ${phase.name}`,
      message: `Phase "${phase.name}" has been activated`,
      projectId: phase.projectId,
    })

    this.wsGateway.broadcast('PHASE_ACTIVATED', {
      projectId: phase.projectId,
      phaseId,
      phaseName: phase.name,
      triggeredBy: activatedBy,
    })

    if (phase.isTriggerPhase) {
      await this.tokenService.enableRedemption(phase.projectId)
    }

    return updated
  }

  async forceActivate(phaseId: string, userId: string, reason: string) {
    const phase = await this.prisma.phase.findUnique({ where: { id: phaseId } })
    if (!phase) throw new NotFoundException()

    await this.prisma.auditLog.create({
      data: {
        userId,
        action: 'PHASE_FORCE_ACTIVATED',
        entityType: 'Phase',
        entityId: phaseId,
        metadata: { reason, phaseName: phase.name },
      },
    })

    return this.activate(phaseId, userId)
  }

  update(phaseId: string, dto: UpdatePhaseDto) {
    return this.prisma.phase.update({ where: { id: phaseId }, data: dto })
  }

  create(dto: CreatePhaseDto) {
    return this.prisma.phase.create({ data: dto })
  }
}
