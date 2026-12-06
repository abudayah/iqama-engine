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
  NotFoundException,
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
    // Same prayer may not have two active overrides covering the same day (409).
    await this.overrideService.assertNoOverlap(
      dto.prayer,
      new Date(dto.startDate).toISOString().slice(0, 10),
      new Date(dto.endDate).toISOString().slice(0, 10),
    );
    const override = await this.prisma.override.create({
      data: {
        masjidId: 1,
        prayer: dto.prayer,
        overrideType: dto.overrideType,
        value: dto.value,
        startDate: new Date(dto.startDate),
        endDate: new Date(dto.endDate),
      },
    });

    // Invalidate cache for affected months
    await this.scheduleBuilder.invalidateCache(dto.startDate, dto.endDate);

    return override;
  }

  /**
   * List all overrides (active only — excludes soft-deleted)
   * GET /api/v1/admin/overrides
   */
  @Get('overrides')
  async listOverrides() {
    const overrides = await this.prisma.override.findMany({
      where: { masjidId: 1, deletedAt: null },
      orderBy: [{ startDate: 'desc' }, { prayer: 'asc' }],
    });

    return overrides;
  }

  /**
   * Get a specific override by ID
   * GET /api/v1/admin/overrides/:id
   */
  @Get('overrides/:id')
  async getOverride(@Param('id', ParseIntPipe) id: number) {
    const override = await this.prisma.override.findFirst({
      where: { id, masjidId: 1, deletedAt: null },
    });

    if (!override) {
      throw new NotFoundException(`Override with ID ${id} not found`);
    }

    return override;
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
    // Check if override exists for the legacy primary masjid
    const existing = await this.prisma.override.findFirst({
      where: { id, masjidId: 1, deletedAt: null },
    });

    if (!existing) {
      throw new NotFoundException(`Override with ID ${id} not found`);
    }

    // The edited override must not overlap another active one for the same prayer.
    await this.overrideService.assertNoOverlap(
      dto.prayer ?? existing.prayer,
      dto.startDate
        ? new Date(dto.startDate).toISOString().slice(0, 10)
        : existing.startDate.toISOString().slice(0, 10),
      dto.endDate
        ? new Date(dto.endDate).toISOString().slice(0, 10)
        : existing.endDate.toISOString().slice(0, 10),
      id,
    );
    const updated = await this.prisma.override.update({
      where: { id },
      data: {
        ...(dto.prayer && { prayer: dto.prayer }),
        ...(dto.overrideType && { overrideType: dto.overrideType }),
        ...(dto.value && { value: dto.value }),
        ...(dto.startDate && { startDate: new Date(dto.startDate) }),
        ...(dto.endDate && { endDate: new Date(dto.endDate) }),
      },
    });

    // Invalidate cache for both old and new date ranges
    const oldStart = existing.startDate.toISOString().split('T')[0];
    const oldEnd = existing.endDate.toISOString().split('T')[0];
    await this.scheduleBuilder.invalidateCache(oldStart, oldEnd);

    if (dto.startDate || dto.endDate) {
      const newStart = dto.startDate || oldStart;
      const newEnd = dto.endDate || oldEnd;
      await this.scheduleBuilder.invalidateCache(newStart, newEnd);
    }

    return updated;
  }

  /**
   * Soft-delete an override (marks deletedAt, keeps record for analysis)
   * DELETE /api/v1/admin/overrides/:id
   */
  @Delete('overrides/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteOverride(@Param('id', ParseIntPipe) id: number) {
    const existing = await this.prisma.override.findFirst({
      where: { id, masjidId: 1, deletedAt: null },
    });

    if (!existing) {
      throw new NotFoundException(`Override with ID ${id} not found`);
    }

    await this.prisma.override.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    // Invalidate cache for affected months
    const startDate = existing.startDate.toISOString().split('T')[0];
    const endDate = existing.endDate.toISOString().split('T')[0];
    await this.scheduleBuilder.invalidateCache(startDate, endDate);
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
