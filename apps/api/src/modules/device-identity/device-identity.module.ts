import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DevicesCoreModule } from '../devices/devices-core.module';
import { DeviceIdentityController } from './device-identity.controller';
import { DeviceIdentityRepository } from './device-identity.repository';
import { DeviceIdentityService } from './device-identity.service';
import { DeviceChallengeEntity } from './entities/device-challenge.entity';
import { DeviceEnrollmentEntity } from './entities/device-enrollment.entity';
import { DeviceIdentifierEntity } from './entities/device-identifier.entity';
import { DeviceKeyEntity } from './entities/device-key.entity';
import { DeviceSignatureService } from './services/device-signature.service';
import { IdentifierCryptoService } from './services/identifier-crypto.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      DeviceIdentifierEntity,
      DeviceKeyEntity,
      DeviceChallengeEntity,
      DeviceEnrollmentEntity,
    ]),
    DevicesCoreModule,
  ],
  controllers: [DeviceIdentityController],
  providers: [
    DeviceIdentityRepository,
    IdentifierCryptoService,
    DeviceSignatureService,
    DeviceIdentityService,
  ],
  exports: [DeviceIdentityService, IdentifierCryptoService, DeviceSignatureService],
})
export class DeviceIdentityModule {}
