import { Controller, Get, Post, Patch, Body, Param, Query, UseGuards, Logger } from '@nestjs/common'
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { InKindService, CreateInKindDto } from './inkind.service'

@ApiTags('inkind')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('inkind')
export class InKindController {
  private readonly logger = new Logger(InKindController.name)
  constructor(private service: InKindService) {}

  @Get('project/:projectId')
  findByProject(@Param('projectId') projectId: string) { return this.service.findByProject(projectId) }

  @Get('project/:projectId/assignment-log')
  getAssignmentLog(@Param('projectId') projectId: string) { return this.service.getAssignmentLog(projectId) }

  @Get(':id')
  findOne(@Param('id') id: string) { return this.service.findOne(id) }

  @Post()
  create(@Body() dto: CreateInKindDto) { return this.service.create(dto) }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: any) { return this.service.update(id, dto) }

  @Post(':id/assign-groups')
  assignToGroups(@Param('id') id: string, @Body() body: { groupIds: string[] }) {
    this.logger.log(`[assignToGroups] ROUTE HIT inkindId=${id} groupIds=${JSON.stringify(body?.groupIds)}`)
    return this.service.assignToGroups(id, body.groupIds)
  }

  @Post(':id/assign-beneficiary')
  assignToIndividual(@Param('id') id: string, @Body() body: { beneficiaryId: string }) {
    this.logger.log(`[assignToIndividual] ROUTE HIT inkindId=${id} beneficiaryId=${body?.beneficiaryId}`)
    return this.service.assignToIndividual(id, body.beneficiaryId)
  }
}
