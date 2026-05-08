import { Injectable } from '@nestjs/common'
import { PrismaService } from '../prisma/prisma.service'
import { NotificationType } from '@rahat/db'

export interface CreateNotificationDto {
  type: NotificationType
  title: string
  message: string
  projectId?: string
  triggerId?: string
}

@Injectable()
export class NotificationService {
  constructor(private prisma: PrismaService) {}

  create(dto: CreateNotificationDto) {
    return this.prisma.notification.create({ data: dto })
  }

  findAll(isRead?: boolean) {
    return this.prisma.notification.findMany({
      where: isRead !== undefined ? { isRead } : undefined,
      orderBy: { createdAt: 'desc' },
      take: 50,
    })
  }

  markRead(id: string) {
    return this.prisma.notification.update({ where: { id }, data: { isRead: true } })
  }

  markAllRead() {
    return this.prisma.notification.updateMany({
      where: { isRead: false },
      data: { isRead: true },
    })
  }

  getUnreadCount() {
    return this.prisma.notification.count({ where: { isRead: false } })
  }
}
