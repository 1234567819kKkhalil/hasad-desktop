import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { PrismaModule } from './common/prisma/prisma.service.js';
import { AuthGuard } from './common/auth/auth.guard.js';
import { AllExceptionsFilter } from './common/filters/http-exception.filter.js';
import { AuditModule } from './modules/audit/audit.module.js';
import { UsersModule } from './modules/users/users.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { ExportModule } from './modules/export/export.module.js';
import { LookupsModule } from './modules/lookups/lookups.module.js';
import { MartyrsModule } from './modules/martyrs/martyrs.module.js';
import { OrphansModule } from './modules/orphans/orphans.module.js';
import { WidowsModule } from './modules/widows/widows.module.js';
import { BenefitsModule } from './modules/benefits/benefits.module.js';
import { StatsModule } from './modules/stats/stats.module.js';
import { AlertsModule } from './modules/alerts/alerts.module.js';
import { BackupsModule } from './modules/backups/backups.module.js';
import { VisitsModule } from './modules/visits/visits.module.js';
import { SyncModule } from './modules/sync/sync.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    JwtModule.register({
      global: true,
      secret: process.env.JWT_SECRET,
      signOptions: { expiresIn: (process.env.JWT_EXPIRES ?? '12h') as never },
    }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 600 }]),
    ScheduleModule.forRoot(),
    PrismaModule,
    AuditModule,
    UsersModule,
    ExportModule,
    AuthModule,
    LookupsModule,
    MartyrsModule,
    OrphansModule,
    WidowsModule,
    BenefitsModule,
    StatsModule,
    AlertsModule,
    BackupsModule,
    VisitsModule,
    SyncModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}
