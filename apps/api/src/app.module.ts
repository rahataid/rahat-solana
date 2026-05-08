import { Module } from '@nestjs/common'
import { APP_GUARD } from '@nestjs/core'
import { ConfigModule } from '@nestjs/config'
import { ScheduleModule } from '@nestjs/schedule'
import { PrismaModule } from './prisma/prisma.module'
import { SolanaModule } from './solana/solana.module'
import { AuthModule } from './auth/auth.module'
import { UsersModule } from './users/users.module'
import { BeneficiaryModule } from './beneficiary/beneficiary.module'
import { GroupModule } from './group/group.module'
import { ProjectModule } from './project/project.module'
import { PhaseModule } from './phase/phase.module'
import { TriggerModule } from './trigger/trigger.module'
import { InKindModule } from './inkind/inkind.module'
import { TokenModule } from './token/token.module'
import { VendorModule } from './vendor/vendor.module'
import { SensorModule } from './sensor/sensor.module'
import { NotificationModule } from './notification/notification.module'
import { LogsModule } from './logs/logs.module'
import { RolesGuard } from './auth/roles.guard'

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
    PrismaModule,
    SolanaModule,
    AuthModule,
    UsersModule,
    BeneficiaryModule,
    GroupModule,
    ProjectModule,
    PhaseModule,
    TriggerModule,
    InKindModule,
    TokenModule,
    VendorModule,
    SensorModule,
    NotificationModule,
    LogsModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
