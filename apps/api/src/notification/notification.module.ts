import { Module } from '@nestjs/common'
import { PassportModule } from '@nestjs/passport'
import { NotificationService } from './notification.service'
import { NotificationController } from './notification.controller'
import { WsGateway } from './ws.gateway'
import { AuthModule } from '../auth/auth.module'

@Module({
  imports: [PassportModule, AuthModule],
  providers: [NotificationService, WsGateway],
  controllers: [NotificationController],
  exports: [NotificationService, WsGateway],
})
export class NotificationModule {}
