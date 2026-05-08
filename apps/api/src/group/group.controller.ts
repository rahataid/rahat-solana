import { Controller, Get, Post, Patch, Body, Param, Query, UseGuards } from '@nestjs/common'
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { GroupService, CreateGroupDto, AddBeneficiaryToGroupDto } from './group.service'

@ApiTags('groups')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('groups')
export class GroupController {
  constructor(private groupService: GroupService) {}

  @Get()
  findAll(@Query('search') search?: string) { return this.groupService.findAll(search) }

  @Get(':id')
  findOne(@Param('id') id: string) { return this.groupService.findOne(id) }

  @Post()
  create(@Body() dto: CreateGroupDto) { return this.groupService.create(dto) }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: Partial<CreateGroupDto>) { return this.groupService.update(id, dto) }

  @Patch(':id/add-beneficiary')
  addBeneficiary(@Param('id') id: string, @Body() dto: AddBeneficiaryToGroupDto) {
    return this.groupService.addBeneficiary(id, dto.beneficiaryId)
  }
}
