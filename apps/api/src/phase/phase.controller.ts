import { Controller, Get, Post, Patch, Body, Param, Query, UseGuards, Request } from '@nestjs/common'
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { PhaseService, CreatePhaseDto, UpdatePhaseDto } from './phase.service'

@ApiTags('phases')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('phases')
export class PhaseController {
  constructor(private service: PhaseService) {}

  @Get('project/:projectId')
  findByProject(@Param('projectId') projectId: string) { return this.service.findByProject(projectId) }

  @Post()
  create(@Body() dto: CreatePhaseDto) { return this.service.create(dto) }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdatePhaseDto) { return this.service.update(id, dto) }

  @Post(':id/advance')
  advance(@Param('id') id: string, @Request() req: any) { return this.service.advance(id, req.user.id) }

  @Post(':id/force-activate')
  forceActivate(@Param('id') id: string, @Body() body: { reason: string }, @Request() req: any) {
    return this.service.forceActivate(id, req.user.id, body.reason)
  }
}
