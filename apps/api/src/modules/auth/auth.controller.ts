import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { Request } from 'express';
import { extractHttpClientMeta } from '../../common/http/request-meta.util';
import { AuthService } from './auth.service';
import {
  ActionMessageResponseDto,
  AuthSessionResponseDto,
  RegisterResponseDto,
} from './dto/auth-response.dto';
import { LoginDto } from './dto/login.dto';
import {
  ConfirmPasswordResetDto,
  RequestPasswordResetDto,
} from './dto/password-reset.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { RegisterDto } from './dto/register.dto';
import { ResendOtpDto } from './dto/resend-otp.dto';
import { VerifyPhoneDto } from './dto/verify-phone.dto';

@ApiTags('Auth')
@UseGuards(ThrottlerGuard)
@ApiTooManyRequestsResponse({ description: 'Too many authentication requests' })
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Register a new user account with phone number' })
  @ApiCreatedResponse({ type: RegisterResponseDto })
  @ApiConflictResponse({ description: 'Phone number or email already exists' })
  register(
    @Body() dto: RegisterDto,
    @Req() req: Request,
  ): Promise<RegisterResponseDto> {
    return this.authService.register(dto, extractHttpClientMeta(req));
  }

  @Post('verify-phone')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  @ApiOperation({ summary: 'Verify phone number using 6-digit OTP and issue session' })
  @ApiOkResponse({ type: AuthSessionResponseDto })
  @ApiUnauthorizedResponse({ description: 'Invalid, expired, or exhausted OTP' })
  verifyPhone(
    @Body() dto: VerifyPhoneDto,
    @Req() req: Request,
  ): Promise<AuthSessionResponseDto> {
    return this.authService.verifyPhone(dto, extractHttpClientMeta(req));
  }

  @Post('otp/resend')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Request a fresh verification or password reset OTP' })
  @ApiOkResponse({ type: ActionMessageResponseDto })
  resendOtp(
    @Body() dto: ResendOtpDto,
    @Req() req: Request,
  ): Promise<ActionMessageResponseDto> {
    return this.authService.resendOtp(dto, extractHttpClientMeta(req));
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Authenticate with phone number and password' })
  @ApiOkResponse({ type: AuthSessionResponseDto })
  @ApiUnauthorizedResponse({ description: 'Invalid credentials' })
  @ApiForbiddenResponse({ description: 'Account unverified or suspended' })
  login(
    @Body() dto: LoginDto,
    @Req() req: Request,
  ): Promise<AuthSessionResponseDto> {
    return this.authService.login(dto, extractHttpClientMeta(req));
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({ summary: 'Rotate refresh token and issue a fresh access token' })
  @ApiOkResponse({ type: AuthSessionResponseDto })
  @ApiUnauthorizedResponse({ description: 'Invalid, expired, or reused refresh token' })
  refresh(
    @Body() dto: RefreshTokenDto,
    @Req() req: Request,
  ): Promise<AuthSessionResponseDto> {
    return this.authService.refresh(dto, extractHttpClientMeta(req));
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke refresh token session family' })
  @ApiOkResponse({ type: ActionMessageResponseDto })
  logout(
    @Body() dto: RefreshTokenDto,
    @Req() req: Request,
  ): Promise<ActionMessageResponseDto> {
    return this.authService.logout(dto, extractHttpClientMeta(req));
  }

  @Post('password/reset/request')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Request an OTP to reset account password' })
  @ApiOkResponse({ type: ActionMessageResponseDto })
  requestPasswordReset(
    @Body() dto: RequestPasswordResetDto,
    @Req() req: Request,
  ): Promise<ActionMessageResponseDto> {
    return this.authService.requestPasswordReset(dto, extractHttpClientMeta(req));
  }

  @Post('password/reset')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Reset password using OTP and revoke active sessions' })
  @ApiOkResponse({ type: ActionMessageResponseDto })
  @ApiUnauthorizedResponse({ description: 'Invalid or expired reset code' })
  confirmPasswordReset(
    @Body() dto: ConfirmPasswordResetDto,
    @Req() req: Request,
  ): Promise<ActionMessageResponseDto> {
    return this.authService.confirmPasswordReset(dto, extractHttpClientMeta(req));
  }
}
