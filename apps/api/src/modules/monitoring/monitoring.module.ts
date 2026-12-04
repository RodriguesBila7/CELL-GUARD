import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DeviceIdentityModule } from '../device-identity/device-identity.module';
import { DevicesCoreModule } from '../devices/devices-core.module';
import { LocationsModule } from '../locations/locations.module';
import { AgentMonitoringController } from './agent-monitoring.controller';
import { DeviceMonitoringController } from './device-monitoring.controller';
import { DeviceMediaCaptureEntity } from './entities/device-media-capture.entity';
import { DeviceRemoteCommandEntity } from './entities/device-remote-command.entity';
import { DeviceSecurityAlertEntity } from './entities/device-security-alert.entity';
import { DeviceSimProfileEntity } from './entities/device-sim-profile.entity';
import { MonitoringSessionEntity } from './entities/monitoring-session.entity';
import { MonitoringRepository } from './monitoring.repository';
import { MonitoringService } from './monitoring.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      MonitoringSessionEntity,
      DeviceMediaCaptureEntity,
      DeviceRemoteCommandEntity,
      DeviceSimProfileEntity,
      DeviceSecurityAlertEntity,
    ]),
    DevicesCoreModule,
    DeviceIdentityModule,
    LocationsModule,
  ],
  controllers: [DeviceMonitoringController, AgentMonitoringController],
  providers: [MonitoringRepository, MonitoringService],
  exports: [MonitoringService, MonitoringRepository],
})
export class MonitoringModule {}
