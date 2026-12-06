import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  ParseIntPipe,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ScheduleBuilderService } from '../schedule-builder/schedule-builder.service';
import { CreateOverrideDto } from './dto/create-override.dto';
import { UpdateOverrideDto } from './dto/update-override.dto';
import { ApiKeyGuard } from '../auth/api-key.guard';
import { OverrideService } from '../override/override.service';

@Controller('api/v1/admin')
@UseGuards(ApiKeyGuard)
export class AdminController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scheduleBuilder: ScheduleBuilderService,
    private readonly overrideService: OverrideService,
  ) {}

  /**
   * Create a new override
   * POST /api/v1/admin/overrides
   */
  @Post('overrides')
  @HttpCode(HttpStatus.CREATED)
  async createOverride(@Body() dto: CreateOverrideDto) {
    return this.overrideService.createOverride(dto, 1);
  }

  /**
   * List all overrides (active only — excludes soft-deleted)
   * GET /api/v1/admin/overrides
   */
  @Get('overrides')
  async listOverrides() {
    return this.overrideService.listOverrides(1);
  }

  /**
   * Get a specific override by ID
   * GET /api/v1/admin/overrides/:id
   */
  @Get('overrides/:id')
  async getOverride(@Param('id', ParseIntPipe) id: number) {
    return this.overrideService.getOverride(id, 1);
  }

  /**
   * Update an existing override
   * PATCH /api/v1/admin/overrides/:id
   */
  @Patch('overrides/:id')
  async updateOverride(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateOverrideDto,
  ) {
    return this.overrideService.updateOverride(id, dto, 1);
  }

  /**
   * Soft-delete an override (marks deletedAt, keeps record for analysis)
   * DELETE /api/v1/admin/overrides/:id
   */
  @Delete('overrides/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteOverride(@Param('id', ParseIntPipe) id: number) {
    await this.overrideService.softDeleteOverride(id, 1);
  }

  /**
   * Clear the entire in-memory schedule cache
   * DELETE /api/v1/admin/cache
   */
  @Delete('cache')
  @HttpCode(HttpStatus.NO_CONTENT)
  async clearCache() {
    await this.scheduleBuilder.invalidateCache(undefined, undefined, 0);
  }

  /**
   * Soft-delete all active overrides (use with caution)
   * DELETE /api/v1/admin/overrides
   */
  @Delete('overrides')
  @HttpCode(HttpStatus.NO_CONTENT)
  async clearAllOverrides() {
    await this.prisma.override.updateMany({
      where: { masjidId: 1, deletedAt: null },
      data: { deletedAt: new Date() },
    });

    // Clear primary masjid cache since we don't know which months were affected
    await this.scheduleBuilder.invalidateCache(undefined, undefined, 1);
  }
}
