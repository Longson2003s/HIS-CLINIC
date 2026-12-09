import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { PrismaModule } from './prisma/prisma.module';
import { AuditModule } from './common/audit.module';
import { JwtAuthGuard, RolesGuard } from './common/guards';
import { AuthModule } from './modules/auth';
import { CatalogsModule } from './modules/catalogs';
import { ReceptionModule } from './modules/reception';
import { BillingModule } from './modules/billing';
import { ConsultationModule } from './modules/consultation';
import { NationalSyncModule } from './modules/national-sync';
import { PrescriptionsModule } from './modules/prescriptions';
import { ReportsModule } from './modules/reports';
import { OpticalModule } from './modules/optical';
import { QueueModule } from './modules/queue';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    BullModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        connection: {
          host: config.get<string>('REDIS_HOST') || 'localhost',
          port: Number(config.get<string>('REDIS_PORT') || 6379),
          password: config.get<string>('REDIS_PASSWORD') || undefined,
          maxRetriesPerRequest: null,
        },
      }),
    }),
    PrismaModule,
    AuditModule,
    AuthModule,
    CatalogsModule,
    ReceptionModule,
    BillingModule,
    ConsultationModule,
    NationalSyncModule,
    PrescriptionsModule,
    OpticalModule,
    QueueModule,
    ReportsModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
  ],
})
export class AppModule {}
