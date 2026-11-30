import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DevicesRepository } from './devices.repository';
import { DeviceEventEntity } from './entities/device-event.entity';
import { DeviceEntity } from './entities/device.entity';
import { DeviceAccessPolicy } from './policies/device-access.policy';

@Module({
  imports: [TypeOrmModule.forFeature([DeviceEntity, DeviceEventEntity])],
  providers: [DevicesRepository, DeviceAccessPolicy],
  exports: [DevicesRepository, DeviceAccessPolicy],
})
export class DevicesCoreModule {}
