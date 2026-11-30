import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RolesGuard } from './guards/roles.guard';
import { AuthConfigService } from './services/auth-config.service';

@Global()
@Module({
  imports: [JwtModule.register({})],
  providers: [AuthConfigService, JwtAuthGuard, RolesGuard],
  exports: [JwtModule, AuthConfigService, JwtAuthGuard, RolesGuard],
})
export class AuthSecurityModule {}
