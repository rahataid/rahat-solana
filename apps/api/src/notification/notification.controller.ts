import { Controller, Get, Patch, Param, Query, UseGuards } from '@nestjs/common'
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { NotificationService } from './notification.service'

@ApiTags('notifications')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('notifications')
export class NotificationController {
  constructor(private service: NotificationService) {}

  @Get()
  findAll(@Query('isRead') isRead?: string) {
    const parsed = isRead === 'true' ? true : isRead === 'false' ? false : undefined
    return this.service.findAll(parsed)
  }

  @Get('unread-count')
  unreadCount() { return this.service.getUnreadCount() }

  @Patch('read-all')
  markAllRead() { return this.service.markAllRead() }

  @Patch(':id/read')
  markRead(@Param('id') id: string) { return this.service.markRead(id) }
}
