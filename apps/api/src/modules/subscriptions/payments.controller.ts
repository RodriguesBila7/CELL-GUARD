import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseEnumPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiHeader,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { PaymentProvider } from '@mobiguard/shared-types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import {
  CreateCheckoutDto,
  PaginationQueryDto,
  PaymentWebhookDto,
} from './dto/subscriptions.dto';
import { SubscriptionsService } from './subscriptions.service';

@ApiTags('Payments')
@Controller('payments')
export class PaymentsController {
  constructor(private readonly subscriptionsService: SubscriptionsService) {}

  @Post('checkout')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create provider-agnostic checkout intent for a paid plan' })
  @ApiCreatedResponse({ description: 'Checkout payment intent created' })
  checkout(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: CreateCheckoutDto,
  ) {
    return this.subscriptionsService.createCheckout(actor, dto);
  }

  @Post('webhooks/:provider')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Receive HMAC-verified payment confirmation webhook from provider',
  })
  @ApiHeader({
    name: 'x-mobiguard-signature',
    description: 'HMAC-SHA256 hex digest over provider:reference:status:amountMzn',
    required: true,
  })
  @ApiOkResponse({ description: 'Webhook processed' })
  @ApiUnauthorizedResponse({ description: 'Invalid webhook signature' })
  handleWebhook(
    @Param('provider', new ParseEnumPipe(PaymentProvider))
    provider: PaymentProvider,
    @Headers('x-mobiguard-signature') signatureHeader: string | undefined,
    @Body() dto: PaymentWebhookDto,
  ) {
    return this.subscriptionsService.handleProviderWebhook(
      provider,
      signatureHeader,
      dto,
    );
  }

  @Get('history')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get authenticated user payment history' })
  @ApiOkResponse({ description: 'Paginated payment transactions' })
  getHistory(
    @CurrentUser() actor: AuthenticatedUser,
    @Query() query: PaginationQueryDto,
  ) {
    return this.subscriptionsService.getPaymentHistory(
      actor,
      query.page,
      query.limit,
    );
  }
}
