import { Module } from '@nestjs/common'
import { PhaseService } from './phase.service'
import { PhaseController } from './phase.controller'
import { TokenModule } from '../token/token.module'
import { NotificationModule } from '../notification/notification.module'

@Module({
  imports: [TokenModule, NotificationModule],
  providers: [PhaseService],
  controllers: [PhaseController],
  exports: [PhaseService],
})
export class PhaseModule {}
