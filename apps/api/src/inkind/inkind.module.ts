import { Module } from '@nestjs/common'
import { InKindService } from './inkind.service'
import { InKindController } from './inkind.controller'
import { TokenModule } from '../token/token.module'
import { NotificationModule } from '../notification/notification.module'

@Module({
  imports: [TokenModule, NotificationModule],
  providers: [InKindService],
  controllers: [InKindController],
  exports: [InKindService],
})
export class InKindModule {}
