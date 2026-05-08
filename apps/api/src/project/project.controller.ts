import { Controller, Get, Post, Patch, Body, Param, Query, UseGuards, Request } from '@nestjs/common'
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { ProjectService, CreateProjectDto } from './project.service'
import { ProjectStatus, ProjectType } from '@rahat/db'

@ApiTags('projects')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('projects')
export class ProjectController {
  constructor(private service: ProjectService) {}

  @Get('dashboard')
  dashboard() { return this.service.getDashboardStats() }

  @Get()
  findAll(
    @Query('status') status?: ProjectStatus,
    @Query('type') type?: ProjectType,
    @Query('search') search?: string,
  ) { return this.service.findAll({ status, type, search }) }

  @Get(':id')
  findOne(@Param('id') id: string) { return this.service.findOne(id) }

  @Post()
  create(@Body() dto: CreateProjectDto) { return this.service.create(dto) }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: Partial<CreateProjectDto> & { status?: ProjectStatus }) {
    return this.service.update(id, dto)
  }

  @Post(':id/groups')
  assignGroups(@Param('id') id: string, @Body() body: { groupIds: string[] }, @Request() req: any) {
    return this.service.assignGroups(id, body.groupIds, req.user.id)
  }

  @Get(':id/groups')
  getProjectGroups(@Param('id') id: string) {
    return this.service.getProjectGroups(id)
  }

  @Get(':id/beneficiaries')
  getProjectBeneficiaries(@Param('id') id: string, @Query('source') source?: string) {
    return this.service.getProjectBeneficiaries(id, source)
  }
}
