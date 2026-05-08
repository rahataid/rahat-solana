import { Controller, Get, Post, Patch, Body, Param, Query, UseGuards } from '@nestjs/common'
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger'
import { JwtAuthGuard, Roles } from '../auth/jwt-auth.guard'
import { UsersService, CreateUserDto, UpdateUserDto } from './users.service'

@ApiTags('users')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('users')
export class UsersController {
  constructor(private usersService: UsersService) {}

  @Get()
  findAll() { return this.usersService.findAll() }

  @Get(':id')
  findOne(@Param('id') id: string) { return this.usersService.findOne(id) }

  @Roles('SUPER_ADMIN')
  @Post()
  create(@Body() dto: CreateUserDto) { return this.usersService.create(dto) }

  @Roles('SUPER_ADMIN')
  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateUserDto) { return this.usersService.update(id, dto) }

  @Roles('SUPER_ADMIN')
  @Patch(':id/deactivate')
  deactivate(@Param('id') id: string) { return this.usersService.deactivate(id) }
}
