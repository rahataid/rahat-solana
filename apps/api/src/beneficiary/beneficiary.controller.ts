import {
  Controller, Get, Post, Patch, Body, Param, Query,
  UseGuards, UseInterceptors, UploadedFile, Res, Request
} from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import { ApiTags, ApiBearerAuth, ApiConsumes } from '@nestjs/swagger'
import { Response } from 'express'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { BeneficiaryService, CreateBeneficiaryDto, CreateWalkInDto } from './beneficiary.service'
import { BeneficiarySource } from '@rahat/db'

@ApiTags('beneficiaries')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('beneficiaries')
export class BeneficiaryController {
  constructor(private service: BeneficiaryService) {}

  @Get()
  findAll(
    @Query('search') search?: string,
    @Query('groupId') groupId?: string,
    @Query('source') source?: BeneficiarySource,
    @Query('projectId') projectId?: string,
  ) {
    return this.service.findAll({ search, groupId, source, projectId })
  }

  @Get('template')
  getTemplate(@Res() res: Response) {
    const buffer = this.service.getExcelTemplate()
    res.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="beneficiary_template.xlsx"',
    })
    res.send(buffer)
  }

  @Get(':id')
  findOne(@Param('id') id: string) { return this.service.findOne(id) }

  @Post()
  create(@Body() dto: CreateBeneficiaryDto) { return this.service.create(dto) }

  @Post('walk-in')
  createWalkIn(@Body() dto: CreateWalkInDto) { return this.service.createWalkIn(dto) }

  @Post('import')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file'))
  importExcel(@UploadedFile() file: Express.Multer.File, @Request() req: any) {
    return this.service.importFromExcel(file.buffer, req.user.id)
  }

  @Post(':id/create-wallet')
  createWallet(@Param('id') id: string) { return this.service.createWalletForBeneficiary(id) }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: Partial<CreateBeneficiaryDto>) {
    return this.service.update(id, dto)
  }
}
