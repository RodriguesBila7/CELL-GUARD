import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DeviceIdentityModule } from '../device-identity/device-identity.module';
import { DevicesCoreModule } from '../devices/devices-core.module';
import { DeviceLocationsController } from './device-locations.controller';
import { DeviceLocationEntity } from './entities/device-location.entity';
import { LocationPermissionEntity } from './entities/location-permission.entity';
import { DeviceAuthGuard } from './guards/device-auth.guard';
import { LocationsController } from './locations.controller';
import { LocationsGateway } from './locations.gateway';
import { LocationsRepository } from './locations.repository';
import { LocationsService } from './locations.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([DeviceLocationEntity, LocationPermissionEntity]),
    DevicesCoreModule,
    DeviceIdentityModule,
  ],
  controllers: [LocationsController, DeviceLocationsController],
  providers: [
    LocationsRepository,
    DeviceAuthGuard,
    LocationsGateway,
    LocationsService,
  ],
  exports: [LocationsService, LocationsGateway, LocationsRepository],
})
export class LocationsModule {}
