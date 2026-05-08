import { Module } from '@nestjs/common'
import { TriggerService } from './trigger.service'
import { TriggerController } from './trigger.controller'
import { PhaseModule } from '../phase/phase.module'
import { NotificationModule } from '../notification/notification.module'

@Module({
  imports: [PhaseModule, NotificationModule],
  providers: [TriggerService],
  controllers: [TriggerController],
  exports: [TriggerService],
})
export class TriggerModule {}
