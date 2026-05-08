import { Module } from '@nestjs/common'
import { VendorService } from './vendor.service'
import { VendorController, VendorAppController } from './vendor.controller'
import { TokenModule } from '../token/token.module'

@Module({
  imports: [TokenModule],
  providers: [VendorService],
  controllers: [VendorController, VendorAppController],
  exports: [VendorService],
})
export class VendorModule {}
