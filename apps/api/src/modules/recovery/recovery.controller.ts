import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import {
  CloseRecoveryCaseDto,
  CreateTheftReportDto,
  ListRecoveryCasesQueryDto,
  RecoveryCaseResponseDto,
  UpdateRecoveryCaseDto,
} from './dto/recovery.dto';
import { RecoveryService } from './recovery.service';

@ApiTags('Recovery')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('recovery')
export class RecoveryController {
  constructor(private readonly recoveryService: RecoveryService) {}

  @Post('reports')
  @ApiOperation({ summary: 'Declare a device as stolen and open a recovery case' })
  @ApiCreatedResponse({ type: RecoveryCaseResponseDto })
  @ApiForbiddenResponse({ description: 'Insufficient ownership or role permissions' })
  reportTheft(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: CreateTheftReportDto,
  ): Promise<RecoveryCaseResponseDto> {
    return this.recoveryService.reportTheft(actor, dto);
  }

  @Get('cases')
  @ApiOperation({ summary: 'List recovery cases visible to the authenticated account' })
  @ApiOkResponse({ description: 'Paginated recovery cases' })
  listCases(
    @CurrentUser() actor: AuthenticatedUser,
    @Query() query: ListRecoveryCasesQueryDto,
  ) {
    return this.recoveryService.listCases(actor, query);
  }

  @Get('cases/:id')
  @ApiOperation({ summary: 'Get recovery case details' })
  @ApiOkResponse({ type: RecoveryCaseResponseDto })
  getCaseById(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<RecoveryCaseResponseDto> {
    return this.recoveryService.getCaseById(actor, id);
  }

  @Patch('cases/:id')
  @ApiOperation({ summary: 'Update recovery case status or notes' })
  @ApiOkResponse({ type: RecoveryCaseResponseDto })
  updateCase(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRecoveryCaseDto,
  ): Promise<RecoveryCaseResponseDto> {
    return this.recoveryService.updateCase(actor, id, dto);
  }

  @Post('cases/:id/close')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Close a recovery case as recovered or unrecovered' })
  @ApiOkResponse({ type: RecoveryCaseResponseDto })
  closeCase(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CloseRecoveryCaseDto,
  ): Promise<RecoveryCaseResponseDto> {
    return this.recoveryService.closeCase(actor, id, dto);
  }

  @Get('cases/:id/report')
  @ApiOperation({
    summary: 'Generate a chronological recovery report for authorized sharing with authorities',
  })
  @ApiOkResponse({ description: 'Chronological recovery incident report' })
  generateReport(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.recoveryService.generateChronologicalReport(actor, id);
  }
}
