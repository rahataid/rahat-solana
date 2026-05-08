import { Controller, Get, Post, Patch, Body, Param, Query, UseGuards, Request } from '@nestjs/common'
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger'
import { JwtAuthGuard, Roles } from '../auth/jwt-auth.guard'
import { VendorService, CreateVendorDto, RedeemDto } from './vendor.service'

// ─── Admin Vendor Management Routes ───────────────────────────────────────────

@ApiTags('vendors')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('vendors')
export class VendorController {
  constructor(private service: VendorService) {}

  @Get()
  findAll() { return this.service.findAll() }

  @Get(':id')
  findOne(@Param('id') id: string) { return this.service.findOne(id) }

  @Post()
  create(@Body() dto: CreateVendorDto) { return this.service.create(dto) }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: any) { return this.service.update(id, dto) }

  @Post(':id/projects')
  assignProjects(@Param('id') id: string, @Body() body: { projectIds: string[] }) {
    return this.service.assignToProjects(id, body.projectIds)
  }
}

// ─── Vendor App Routes (same backend, VENDOR role JWT) ────────────────────────

@ApiTags('vendor-app')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('vendor')
export class VendorAppController {
  constructor(private service: VendorService) {}

  @Post('beneficiaries/walk-in')
  registerWalkIn(@Body() dto: any, @Request() req: any) {
    return this.service.registerWalkIn({ ...dto, vendorId: req.user.vendorId || dto.vendorId })
  }

  @Get('beneficiaries/:govtId')
  findBeneficiary(@Param('govtId') govtId: string, @Query('projectId') projectId?: string) {
    return this.service.findBeneficiaryByGovtId(govtId, projectId)
  }

  @Post('redeem')
  redeem(@Body() dto: RedeemDto, @Request() req: any) {
    return this.service.redeem(req.user.vendorId || dto.vendorId, dto)
  }
}
