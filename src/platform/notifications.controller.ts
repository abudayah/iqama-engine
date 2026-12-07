import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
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
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  masjidName!: string;

  @IsString()
  @MinLength(5)
  @MaxLength(300)
  address!: string;

  @IsEmail()
  @MaxLength(254)
  adminEmail!: string;
}

class ReviewMasjidRequestDto {
  @IsString()
  @MinLength(2)
  @MaxLength(1000)
  reviewNote!: string;
}

@Controller('api/v1/masjid-onboarding-requests')
export class MasjidOnboardingRequestsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  @Post()
  @Throttle({ public: { limit: 5, ttl: 300_000 } })
  async create(@Body() dto: CreateMasjidRequestDto) {
    const adminEmail = dto.adminEmail.trim().toLowerCase();
    const existing = await this.prisma.masjidOnboardingRequest.findFirst({
      where: { adminEmail, status: 'PENDING' },
      select: { id: true, status: true, createdAt: true },
    });
    if (existing) {
      // Return minimal acknowledgement without leaking previously submitted details
      return existing;
    }
    const request = await this.prisma.masjidOnboardingRequest.create({
      data: {
        masjidName: dto.masjidName.trim(),
        address: dto.address.trim(),
        adminEmail,
      },
      select: { id: true, masjidName: true, status: true, createdAt: true },
    });
    await this.notifications.notifyPlatformAdmins(
      'MASJID_ONBOARDING_REQUEST',
      'New masjid onboarding request',
      `${request.masjidName} requested to join Iqama.`,
      '/admin/platform?tab=onboarding',
    );
    return {
      id: request.id,
      status: request.status,
      createdAt: request.createdAt,
    };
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
  @HttpCode(HttpStatus.OK)
  async review(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReviewMasjidRequestDto,
    @Req() req: AuthenticatedRequest,
  ) {
    const request = await this.prisma.masjidOnboardingRequest.findUnique({
      where: { id },
    });
    if (!request) {
      throw new NotFoundException('Onboarding request not found');
    }
    const reviewNote = dto.reviewNote.trim();
    const updated = await this.prisma.masjidOnboardingRequest.update({
      where: { id },
      data: {
        status: 'REVIEWED',
        reviewNote,
        reviewedBy: req.principal!.actorId,
        reviewedAt: new Date(),
      },
    });
    await this.prisma.auditLog.create({
      data: {
        actorId: req.principal!.actorId,
        actorRole: req.principal!.role,
        masjidId: null,
        action: 'MASJID_ONBOARDING_REQUEST_REVIEWED',
        resourceType: 'MasjidOnboardingRequest',
        resourceId: String(id),
        beforeJson: JSON.stringify({ status: request.status }),
        afterJson: JSON.stringify({ status: updated.status, reviewNote }),
      },
    });
    return updated;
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
  markRead(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.notifications.markRead(req.principal!.actorId, id);
  }

  @Post('read-all')
  @HttpCode(HttpStatus.OK)
  markAllRead(@Req() req: AuthenticatedRequest) {
    return this.notifications.markAllRead(req.principal!.actorId);
  }
}
