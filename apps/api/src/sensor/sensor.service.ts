import { Injectable } from '@nestjs/common'
import { PrismaService } from '../prisma/prisma.service'

@Injectable()
export class SensorService {
  constructor(private prisma: PrismaService) {}

  findAll() {
    return this.prisma.sensor.findMany({
      where: { isActive: true },
      include: {
        readings: {
          orderBy: { recordedAt: 'desc' },
          take: 1,
        },
      },
    })
  }

  findOne(id: string) {
    return this.prisma.sensor.findUnique({ where: { id } })
  }

  getLatestReading(sensorId: string, metric: string) {
    return this.prisma.sensorReading.findFirst({
      where: { sensorId, metric, recordedAt: { lte: new Date() } },
      orderBy: { recordedAt: 'desc' },
    })
  }

  getReadings(sensorId: string, metric?: string, hours = 24) {
    const since = new Date(Date.now() - hours * 60 * 60 * 1000)
    return this.prisma.sensorReading.findMany({
      where: {
        sensorId,
        ...(metric && { metric }),
        recordedAt: { gte: since, lte: new Date() },
      },
      orderBy: { recordedAt: 'asc' },
    })
  }

  getForecastReadings(sensorId: string, metric?: string, hours = 48) {
    const now = new Date()
    const until = new Date(now.getTime() + hours * 60 * 60 * 1000)
    return this.prisma.sensorReading.findMany({
      where: {
        sensorId,
        ...(metric && { metric }),
        recordedAt: { gte: now, lte: until },
      },
      orderBy: { recordedAt: 'asc' },
    })
  }
}
