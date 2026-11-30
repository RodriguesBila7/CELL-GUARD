import { Module } from '@nestjs/common';
import { DeviceIdentityModule } from '../device-identity/device-identity.module';
import { DevicesCoreModule } from './devices-core.module';
import { DevicesController } from './devices.controller';
import { DevicesService } from './devices.service';

@Module({
  imports: [DevicesCoreModule, DeviceIdentityModule],
  controllers: [DevicesController],
  providers: [DevicesService],
  exports: [DevicesCoreModule, DevicesService],
})
export class DevicesModule {}
