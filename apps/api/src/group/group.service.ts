import { Injectable, NotFoundException, BadRequestException, Logger } from '@nestjs/common'
import { PrismaService } from '../prisma/prisma.service'
import { IsString, IsOptional } from 'class-validator'

export class CreateGroupDto {
  @IsString() name: string
  @IsString() @IsOptional() description?: string
}

export class AddBeneficiaryToGroupDto {
  @IsString() beneficiaryId: string
}

@Injectable()
export class GroupService {
  private readonly logger = new Logger(GroupService.name)

  constructor(private prisma: PrismaService) {}

  findAll(search?: string) {
    this.logger.log(`[findAll] search=${search}`)
    return this.prisma.group.findMany({
      where: search ? { name: { contains: search, mode: 'insensitive' } } : undefined,
      include: {
        _count: { select: { beneficiaries: true } },
        projects: { include: { project: { select: { id: true, name: true } } } },
      },
      orderBy: { createdAt: 'desc' },
    })
  }

  async findOne(id: string) {
    this.logger.log(`[findOne] groupId=${id}`)
    const group = await this.prisma.group.findUnique({
      where: { id },
      include: {
        beneficiaries: {
          select: { id: true, name: true, phone: true, walletAddress: true, govtId: true },
        },
        _count: { select: { beneficiaries: true } },
      },
    })
    if (!group) throw new NotFoundException('Group not found')
    return group
  }

  async findByProject(projectId: string) {
    this.logger.log(`[findByProject] projectId=${projectId}`)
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

  create(dto: CreateGroupDto) {
    this.logger.log(`[create] name=${dto.name}`)
    return this.prisma.group.create({ data: dto })
  }

  update(id: string, dto: Partial<CreateGroupDto>) {
    this.logger.log(`[update] groupId=${id}`)
    return this.prisma.group.update({ where: { id }, data: dto })
  }

  async addBeneficiary(groupId: string, beneficiaryId: string) {
    this.logger.log(`[addBeneficiary] groupId=${groupId} beneficiaryId=${beneficiaryId}`)
    const [group, beneficiary] = await Promise.all([
      this.prisma.group.findUnique({ where: { id: groupId } }),
      this.prisma.beneficiary.findUnique({ where: { id: beneficiaryId } }),
    ])
    if (!group) throw new NotFoundException('Group not found')
    if (!beneficiary) throw new NotFoundException('Beneficiary not found')
    if (beneficiary.groupId === groupId) {
      throw new BadRequestException('Beneficiary is already in this group')
    }

    this.logger.log(`[addBeneficiary] Assigning beneficiary=${beneficiary.name} to group=${group.name}`)
    return this.prisma.beneficiary.update({
      where: { id: beneficiaryId },
      data: { groupId },
      select: { id: true, name: true, groupId: true },
    })
  }
}
