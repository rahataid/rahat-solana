import { Module } from '@nestjs/common'
import { BeneficiaryService } from './beneficiary.service'
import { BeneficiaryController } from './beneficiary.controller'
import { TokenModule } from '../token/token.module'
import { NotificationModule } from '../notification/notification.module'

@Module({
  imports: [TokenModule, NotificationModule],
  providers: [BeneficiaryService],
  controllers: [BeneficiaryController],
  exports: [BeneficiaryService],
})
export class BeneficiaryModule {}
