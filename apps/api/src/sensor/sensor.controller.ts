import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common'
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { SensorService } from './sensor.service'

@ApiTags('sensors')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('sensors')
export class SensorController {
  constructor(private service: SensorService) {}

  @Get()
  findAll() { return this.service.findAll() }

  @Get(':id')
  findOne(@Param('id') id: string) { return this.service.findOne(id) }

  @Get(':id/readings')
  getReadings(
    @Param('id') id: string,
    @Query('metric') metric?: string,
    @Query('hours') hours?: string,
  ) { return this.service.getReadings(id, metric, hours ? parseInt(hours) : 24) }

  @Get(':id/latest')
  getLatest(@Param('id') id: string, @Query('metric') metric: string) {
    return this.service.getLatestReading(id, metric || 'water_level_meters')
  }

  @Get(':id/forecast')
  getForecast(@Param('id') id: string, @Query('metric') metric?: string) {
    return this.service.getForecastReadings(id, metric)
  }
}
