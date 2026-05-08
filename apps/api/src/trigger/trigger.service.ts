import { Injectable, NotFoundException } from '@nestjs/common'
import { PrismaService } from '../prisma/prisma.service'
import { PhaseService } from '../phase/phase.service'
import { NotificationService } from '../notification/notification.service'
import { WsGateway } from '../notification/ws.gateway'
import { TriggerOp, TriggerType, TriggerStatus } from '@rahat/db'
import { IsString, IsNumber, IsEnum, IsOptional } from 'class-validator'
import { Cron, CronExpression } from '@nestjs/schedule'
import { Logger } from '@nestjs/common'

export class CreateTriggerDto {
  @IsString() projectId: string
  @IsString() phaseId: string
  @IsString() name: string
  @IsString() sensorId: string
  @IsString() metric: string
  @IsEnum(TriggerOp) operator: TriggerOp
  @IsNumber() thresholdValue: number
  @IsEnum(TriggerType) type: TriggerType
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

@Injectable()
export class TriggerService {
  private readonly logger = new Logger(TriggerService.name)

  constructor(
    private prisma: PrismaService,
    private phaseService: PhaseService,
    private notificationService: NotificationService,
    private wsGateway: WsGateway,
  ) {}

  findByProject(projectId: string) {
    return this.prisma.trigger.findMany({
      where: { projectId },
      include: {
        sensor: true,
        phase: { select: { id: true, name: true, status: true } },
      },
      orderBy: { id: 'asc' },
    })
  }

  async create(dto: CreateTriggerDto) {
    return this.prisma.trigger.create({ data: dto })
  }

  update(id: string, dto: Partial<CreateTriggerDto> & { status?: TriggerStatus }) {
    return this.prisma.trigger.update({ where: { id }, data: dto })
  }

  async fire(triggerId: string, firedValue: number, firedBy: string) {
    const trigger = await this.prisma.trigger.findUnique({
      where: { id: triggerId },
      include: { phase: true },
    })
    if (!trigger) throw new NotFoundException('Trigger not found')

    await this.prisma.trigger.update({
      where: { id: triggerId },
      data: { status: 'FIRED', firedAt: new Date(), firedValue },
    })

    await this.prisma.auditLog.create({
      data: {
        action: 'TRIGGER_FIRED',
        entityType: 'Trigger',
        entityId: triggerId,
        metadata: { triggerName: trigger.name, firedValue, threshold: trigger.thresholdValue, firedBy },
      },
    })

    // Check if phase should activate (AND/OR logic)
    await this.checkPhaseActivation(trigger.phaseId, firedBy)
  }

  async setThresholdMet(triggerId: string, value: number) {
    await this.prisma.trigger.update({
      where: { id: triggerId },
      data: { status: 'THRESHOLD_MET', firedValue: value },
    })
  }

  async dismiss(triggerId: string, userId: string) {
    await this.prisma.trigger.update({
      where: { id: triggerId },
      data: { status: 'DISMISSED' },
    })
    await this.prisma.auditLog.create({
      data: {
        userId,
        action: 'TRIGGER_DISMISSED',
        entityType: 'Trigger',
        entityId: triggerId,
      },
    })
  }

  async confirmAndFire(triggerId: string, userId: string) {
    const trigger = await this.prisma.trigger.findUnique({ where: { id: triggerId } })
    if (!trigger) throw new NotFoundException()
    return this.fire(triggerId, trigger.firedValue ?? 0, userId)
  }

  private async checkPhaseActivation(phaseId: string, activatedBy: string) {
    const phase = await this.prisma.phase.findUnique({
      where: { id: phaseId },
      include: { triggers: true },
    })

    if (!phase || phase.status !== 'PENDING') return

    const triggers = phase.triggers
    if (triggers.length === 0) return

    const firedCount = triggers.filter((t) => t.status === 'FIRED').length
    const shouldActivate =
      phase.triggerLogic === 'OR'
        ? firedCount >= 1
        : firedCount === triggers.length

    if (shouldActivate) {
      await this.phaseService.activate(phaseId, activatedBy)
    }
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async evaluateTriggers() {
    const armedTriggers = await this.prisma.trigger.findMany({
      where: { status: { in: ['ARMED', 'THRESHOLD_MET'] } },
      include: { sensor: true, phase: true },
    })

    for (const trigger of armedTriggers) {
      const latestReading = await this.prisma.sensorReading.findFirst({
        where: {
          sensorId: trigger.sensorId,
          metric: trigger.metric,
          recordedAt: { lte: new Date() },
        },
        orderBy: { recordedAt: 'desc' },
      })

      if (!latestReading) continue

      const conditionMet = evaluate(latestReading.value, trigger.operator, trigger.thresholdValue)

      if (conditionMet && trigger.status === 'ARMED') {
        this.logger.log(
          `Trigger "${trigger.name}" threshold met: ${latestReading.value} ${trigger.operator} ${trigger.thresholdValue}`,
        )

        if (trigger.type === 'AUTOMATIC') {
          await this.fire(trigger.id, latestReading.value, 'auto')
        } else {
          await this.setThresholdMet(trigger.id, latestReading.value)
          await this.notificationService.create({
            type: 'TRIGGER_THRESHOLD_MET',
            triggerId: trigger.id,
            projectId: trigger.projectId,
            title: `Threshold crossed: ${trigger.name}`,
            message: `${trigger.metric} reached ${latestReading.value} (threshold: ${trigger.thresholdValue})`,
          })
          this.wsGateway.broadcast('TRIGGER_THRESHOLD_MET', {
            triggerId: trigger.id,
            projectId: trigger.projectId,
            triggerName: trigger.name,
            sensorValue: latestReading.value,
            threshold: trigger.thresholdValue,
          })
        }
      }
    }
  }
}
