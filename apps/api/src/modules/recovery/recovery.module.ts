import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DevicesCoreModule } from '../devices/devices-core.module';
import { LocationsModule } from '../locations/locations.module';
import { RecoveryCaseEntity } from './entities/recovery-case.entity';
import { TheftReportEntity } from './entities/theft-report.entity';
import { RecoveryController } from './recovery.controller';
import { RecoveryRepository } from './recovery.repository';
import { RecoveryService } from './recovery.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([TheftReportEntity, RecoveryCaseEntity]),
    DevicesCoreModule,
    LocationsModule,
  ],
  controllers: [RecoveryController],
  providers: [RecoveryRepository, RecoveryService],
  exports: [RecoveryService],
})
export class RecoveryModule {}
