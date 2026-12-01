import { Controller, Get, Res } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { HealthResponseDto } from './dto/health-response.dto';
import { HealthService } from './health.service';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  @ApiOperation({
    summary: 'Check API readiness and PostgreSQL/Redis connectivity',
  })
  @ApiOkResponse({ type: HealthResponseDto, description: 'All systems healthy' })
  @ApiServiceUnavailableResponse({
    type: HealthResponseDto,
    description: 'One or more backing dependencies are unavailable',
  })
  async check(@Res({ passthrough: true }) res: Response): Promise<HealthResponseDto> {
    const result = await this.healthService.check();
    if (result.status !== 'ok') {
      res.status(503);
    }
    return result;
  }

  @Get('live')
  @ApiOperation({ summary: 'Lightweight process liveness probe' })
  @ApiOkResponse({ description: 'API process is running' })
  live(): { status: 'ok'; timestamp: string } {
    return this.healthService.liveness();
  }
}
