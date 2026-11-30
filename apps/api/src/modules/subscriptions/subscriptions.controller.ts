import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CreateSubscriptionDto } from './dto/subscriptions.dto';
import { SubscriptionsService } from './subscriptions.service';

@ApiTags('Subscriptions')
@Controller()
export class SubscriptionsController {
  constructor(private readonly subscriptionsService: SubscriptionsService) {}

  @Get('plans')
  @ApiOperation({ summary: 'List available commercial subscription plans' })
  @ApiOkResponse({ description: 'Active commercial plans' })
  listPlans() {
    return this.subscriptionsService.listPlans();
  }

  @Post('subscriptions')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Activate FREE plan or initiate pending subscription for paid plans',
  })
  @ApiCreatedResponse({ description: 'Subscription record' })
  subscribe(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: CreateSubscriptionDto,
  ) {
    return this.subscriptionsService.subscribe(actor, dto);
  }

  @Get('subscriptions/me')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get authenticated user subscription and device quota' })
  @ApiOkResponse({ description: 'Current subscription status and quota' })
  getMySubscription(@CurrentUser() actor: AuthenticatedUser) {
    return this.subscriptionsService.getMySubscription(actor);
  }
}
