import {
  Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Req, UseGuards,
} from '@nestjs/common';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';
import { AdminSessionGuard } from '../auth/admin-session.guard';
import { RolesGuard } from '../auth/roles.guard';
import { PermissionsGuard } from '../auth/permissions.guard';
import { Roles } from '../auth/roles.decorator';
import { Permissions } from '../auth/permissions.decorator';
import type { AuthenticatedRequest } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from './notifications.service';

class CreateMasjidRequestDto {
  @IsString() @MinLength(2) @MaxLength(120) masjidName!: string;
  @IsString() @MinLength(5) @MaxLength(300) address!: string;
  @IsEmail() @MaxLength(254) adminEmail!: string;
}
class ReviewMasjidRequestDto {
  @IsString() @MinLength(2) @MaxLength(1000) reviewNote!: string;
}

@Controller('api/v1/masjid-onboarding-requests')
export class MasjidOnboardingRequestsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  @Post()
  async create(@Body() dto: CreateMasjidRequestDto) {
    const adminEmail = dto.adminEmail.trim().toLowerCase();
    const existing = await this.prisma.masjidOnboardingRequest.findFirst({
      where: { adminEmail, status: 'PENDING' },
    });
    if (existing) return existing;
    const request = await this.prisma.masjidOnboardingRequest.create({
      data: {
        masjidName: dto.masjidName.trim(),
        address: dto.address.trim(),
        adminEmail,
      },
    });
    await this.notifications.notifyPlatformAdmins(
      'MASJID_ONBOARDING_REQUEST',
      'New masjid onboarding request',
      `${request.masjidName} requested to join Iqama.`,
      '/admin/platform?tab=onboarding',
    );
    return request;
  }
}

@Controller('api/v1/platform/masjid-onboarding-requests')
@UseGuards(AdminSessionGuard, RolesGuard, PermissionsGuard)
@Roles('PLATFORM_ADMIN')
@Permissions('platform:masjids:manage')
export class PlatformMasjidOnboardingRequestsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  list() {
    return this.prisma.masjidOnboardingRequest.findMany({
      orderBy: { createdAt: 'desc' },
    });
  }

  @Post(':id/review')
  async review(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReviewMasjidRequestDto,
    @Req() req: AuthenticatedRequest,
  ) {
    const request = await this.prisma.masjidOnboardingRequest.findUnique({ where: { id } });
    if (!request) {
      const { NotFoundException } = await import('@nestjs/common');
      throw new NotFoundException('Onboarding request not found');
    }
    return this.prisma.masjidOnboardingRequest.update({
      where: { id },
      data: {
        status: 'REVIEWED',
        reviewNote: dto.reviewNote.trim(),
        reviewedBy: req.principal!.actorId,
        reviewedAt: new Date(),
      },
    });
  }
}

@Controller('api/v1/notifications')
@UseGuards(AdminSessionGuard)
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  list(@Req() req: AuthenticatedRequest) {
    return this.notifications.list(req.principal!.actorId);
  }

  @Get('unread-count')
  unreadCount(@Req() req: AuthenticatedRequest) {
    return this.notifications.unreadCount(req.principal!.actorId);
  }

  @Patch(':id/read')
  markRead(@Req() req: AuthenticatedRequest, @Param('id', ParseIntPipe) id: number) {
    return this.notifications.markRead(req.principal!.actorId, id);
  }

  @Post('read-all')
  markAllRead(@Req() req: AuthenticatedRequest) {
    return this.notifications.markAllRead(req.principal!.actorId);
  }
}
