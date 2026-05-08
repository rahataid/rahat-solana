import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards, Request } from '@nestjs/common'
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { TriggerService, CreateTriggerDto } from './trigger.service'

@ApiTags('triggers')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('triggers')
export class TriggerController {
  constructor(private service: TriggerService) {}

  @Get('project/:projectId')
  findByProject(@Param('projectId') projectId: string) { return this.service.findByProject(projectId) }

  @Post()
  create(@Body() dto: CreateTriggerDto) { return this.service.create(dto) }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: any) { return this.service.update(id, dto) }

  @Post(':id/fire')
  fire(@Param('id') id: string, @Body() body: { firedValue?: number }, @Request() req: any) {
    return this.service.confirmAndFire(id, req.user.id)
  }

  @Post(':id/dismiss')
  dismiss(@Param('id') id: string, @Request() req: any) {
    return this.service.dismiss(id, req.user.id)
  }
}
