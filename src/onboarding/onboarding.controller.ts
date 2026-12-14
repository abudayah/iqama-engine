import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Optional,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
const memoryStorage = require('multer').memoryStorage as () => any;
import {
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { AdminSessionGuard } from '../auth/admin-session.guard';
import type { AuthenticatedRequest } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';
import { Throttle } from '@nestjs/throttler';
import { DEFAULT_RULE_SET } from '../iqama-rules/iqama-rules.seed';
import { NotificationsService } from '../platform/notifications.service';
import { MasjidLogoService } from '../storage/masjid-logo.service';
import { normalizeOptionalWebsiteUrl } from '../common/website-url';

class CreateMasjidOnboardingDto {
  @IsString() @MinLength(2) name!: string;
  @IsString() @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/) slug!: string;
  @IsOptional() @IsString() address?: string;
  @IsOptional() @IsString() @MaxLength(500) websiteUrl?: string;
  @IsNumber() @Min(-90) @Max(90) latitude!: number;
  @IsNumber() @Min(-180) @Max(180) longitude!: number;
  @IsString() timezone!: string;
  @IsOptional() @IsString() @Matches(/^#[0-9a-fA-F]{6}$/) themeColor?: string;
}

class CreateAccessRequestDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  masjidId?: number;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  requestedMasjidName?: string;

  @IsString()
  @MinLength(10)
  @MaxLength(500)
  message!: string;
}

@Controller('api/v1/onboarding')
@UseGuards(AdminSessionGuard)
export class OnboardingController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    @Optional() private readonly logos?: MasjidLogoService,
  ) {}

  private assertPendingUser(principal: AuthenticatedRequest['principal']) {
    if (
      !principal ||
      principal.role !== 'PENDING_USER' ||
      principal.masjidId !== null
    ) {
      throw new BadRequestException(
        'Only users without a masjid can complete onboarding',
      );
    }
    if (principal.emailVerified === false) {
      throw new ForbiddenException(
        'Please verify your email address before continuing',
      );
    }
    return principal;
  }

  @Get('masjids')
  async listAvailableMasjids(@Req() req: AuthenticatedRequest) {
    this.assertPendingUser(req.principal);
    return this.prisma.masjid.findMany({
      where: { isActive: true, status: 'ACTIVE' },
      select: { id: true, name: true, slug: true, address: true },
      orderBy: { name: 'asc' },
    });
  }

  @Get('access-request')
  async getMyAccessRequest(@Req() req: AuthenticatedRequest) {
    const principal = this.assertPendingUser(req.principal);
    const request = await this.prisma.accessRequest.findUnique({
      where: { adminAccountId: principal.actorId },
      include: {
        requestedMasjid: { select: { id: true, name: true, slug: true } },
      },
    });
    return { request };
  }

  @Post('access-request')
  @Throttle({ admin: { limit: 5, ttl: 300_000 } })
  async submitAccessRequest(
    @Body() dto: CreateAccessRequestDto,
    @Req() req: AuthenticatedRequest,
  ) {
    const principal = this.assertPendingUser(req.principal);
    const message = dto.message.trim();
    if (message.length < 10) {
      throw new BadRequestException(
        'Please write a short message (at least 10 characters) explaining who you are',
      );
    }
    const requestedMasjidName = dto.requestedMasjidName?.trim() || null;
    if (
      !dto.masjidId &&
      (!requestedMasjidName || requestedMasjidName.length < 2)
    ) {
      throw new BadRequestException(
        'Choose an existing masjid or enter a masjid name',
      );
    }

    let resolvedMasjidId: number | null = null;
    if (dto.masjidId !== undefined) {
      const masjid = await this.prisma.masjid.findFirst({
        where: { id: dto.masjidId, isActive: true, status: 'ACTIVE' },
        select: { id: true },
      });
      if (!masjid) {
        throw new NotFoundException('Selected masjid was not found');
      }
      resolvedMasjidId = masjid.id;
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.accessRequest.findUnique({
        where: { adminAccountId: principal.actorId },
      });
      if (existing?.status === 'APPROVED') {
        throw new ConflictException('Access request has already been approved');
      }

      const request = await tx.accessRequest.upsert({
        where: { adminAccountId: principal.actorId },
        update: {
          requestedMasjidId: resolvedMasjidId,
          requestedMasjidName: resolvedMasjidId ? null : requestedMasjidName,
          message,
          status: 'PENDING',
          reviewedBy: null,
          reviewedAt: null,
          reviewNote: null,
        },
        create: {
          adminAccountId: principal.actorId,
          requestedMasjidId: resolvedMasjidId,
          requestedMasjidName: resolvedMasjidId ? null : requestedMasjidName,
          message,
          status: 'PENDING',
        },
        include: {
          requestedMasjid: { select: { id: true, name: true, slug: true } },
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: principal.actorId,
          actorRole: principal.role,
          masjidId: resolvedMasjidId,
          action: 'ACCESS_REQUEST_SUBMITTED',
          resourceType: 'AccessRequest',
          resourceId: String(request.id),
          afterJson: JSON.stringify({
            requestedMasjidId: resolvedMasjidId,
            requestedMasjidName: request.requestedMasjidName,
          }),
        },
      });

      return { request };
    });

    const targetName =
      result.request.requestedMasjid?.name ??
      result.request.requestedMasjidName ??
      'a masjid';
    const requester = principal.email || `User #${principal.actorId}`;
    await this.notifications.notifyPlatformAdmins(
      'ACCESS_REQUEST_SUBMITTED',
      'New masjid access request',
      `${requester} requested access to ${targetName}.`,
      '/admin/platform',
    );

    return result;
  }

  @Post('masjid')
  @Throttle({ admin: { limit: 3, ttl: 300_000 } })
  async createMasjid(
    @Body() dto: CreateMasjidOnboardingDto,
    @Req() req: AuthenticatedRequest,
  ) {
    const principal = req.principal!;
    if (principal.role !== 'PENDING_USER' || principal.masjidId !== null) {
      throw new BadRequestException(
        'Only users without a masjid can complete onboarding',
      );
    }
    if (principal.emailVerified === false) {
      throw new ForbiddenException(
        'Please verify your email address before continuing',
      );
    }
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: dto.timezone }).format();
    } catch {
      throw new BadRequestException('timezone must be a valid IANA timezone');
    }
    const websiteUrl = normalizeOptionalWebsiteUrl(dto.websiteUrl);
    const status =
      process.env.AUTO_APPROVE_SIGNUPS === 'true'
        ? 'ACTIVE'
        : 'PENDING_APPROVAL';
    try {
      const result = await this.prisma.$transaction(async (tx) => {
        const masjid = await tx.masjid.create({
          data: {
            name: dto.name.trim(),
            slug: dto.slug,
            address: dto.address,
            ...(websiteUrl ? { websiteUrl } : {}),
            latitude: dto.latitude,
            longitude: dto.longitude,
            timezone: dto.timezone,
            themeColor: dto.themeColor,
            status,
          },
        });
        await tx.iqamaRuleVersion.create({
          data: {
            masjidId: masjid.id,
            effectiveFrom: '2026-11-13',
            settings: JSON.stringify(DEFAULT_RULE_SET),
            createdBy: `onboarding:${principal.actorId}`,
            reason: 'Initial self-service masjid defaults',
          },
        });
        const claimed = await tx.adminAccount.updateMany({
          where: {
            id: principal.actorId,
            role: 'PENDING_USER',
            masjidId: null,
          },
          data: { role: 'MASJID_OWNER', masjidId: masjid.id },
        });
        if (claimed.count !== 1) {
          throw new ConflictException(
            'Account has already completed onboarding',
          );
        }
        await tx.auditLog.create({
          data: {
            actorId: principal.actorId,
            actorRole: 'MASJID_OWNER',
            masjidId: masjid.id,
            action: 'MASJID_SELF_REGISTERED',
            resourceType: 'Masjid',
            resourceId: String(masjid.id),
            afterJson: JSON.stringify({ slug: masjid.slug, status }),
          },
        });
        return { masjid, status, approvalRequired: status !== 'ACTIVE' };
      });

      if (result.approvalRequired) {
        const requester = principal.email || `User #${principal.actorId}`;
        await this.notifications.notifyPlatformAdmins(
          'MASJID_PENDING_APPROVAL',
          'New masjid awaiting approval',
          `${result.masjid.name} was registered by ${requester} and is awaiting approval.`,
          '/admin/platform',
        );
      }

      return result;
    } catch (error) {
      if ((error as { code?: string })?.code === 'P2002') {
        throw new ConflictException('That masjid slug is already registered');
      }
      throw error;
    }
  }

  @Post('masjid/logo')
  @HttpCode(HttpStatus.OK)
  @Throttle({ admin: { limit: 10, ttl: 60_000 } })
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 2 * 1024 * 1024, files: 1 },
    }),
  )
  async uploadPendingMasjidLogo(
    @UploadedFile() file: { buffer: Buffer } | undefined,
    @Req() req: AuthenticatedRequest,
  ) {
    const principal = req.principal!;
    if (
      (principal.role !== 'MASJID_OWNER' &&
        principal.role !== 'PENDING_USER') ||
      !principal.masjidId
    ) {
      throw new ForbiddenException(
        'Only users with a pending masjid can upload an onboarding logo',
      );
    }
    const masjid = await this.prisma.masjid.findUnique({
      where: { id: principal.masjidId },
    });
    if (!masjid) {
      throw new NotFoundException('Masjid not found');
    }
    if (!masjid.isActive || masjid.status !== 'PENDING_APPROVAL') {
      throw new ForbiddenException(
        'Logo can only be uploaded here while the masjid is pending approval',
      );
    }
    if (!file?.buffer?.length) {
      throw new BadRequestException('An image file is required');
    }
    if (!this.logos) {
      throw new BadRequestException('Logo storage service is unavailable');
    }
    let saved: { key: string; bytes: number; mimeType: 'image/webp' };
    try {
      saved = await this.logos.save(masjid.id, file.buffer);
    } catch {
      throw new BadRequestException(
        'Upload must be a valid PNG, JPEG or WebP image',
      );
    }
    const updatedAt = new Date();
    const logoUrl = `/api/v1/masjids/${masjid.slug}/logo?v=${updatedAt.getTime()}`;
    try {
      await this.prisma.$transaction([
        this.prisma.masjid.update({
          where: { id: masjid.id },
          data: {
            logoKey: saved.key,
            logoUrl,
            logoMimeType: saved.mimeType,
            logoUpdatedAt: updatedAt,
          },
        }),
        this.prisma.auditLog.create({
          data: {
            actorId: principal.actorId,
            actorRole: principal.role,
            masjidId: masjid.id,
            action: 'MASJID_LOGO_UPDATED',
            resourceType: 'Masjid',
            resourceId: String(masjid.id),
            beforeJson: JSON.stringify({ logoKey: masjid.logoKey }),
            afterJson: JSON.stringify({
              logoKey: saved.key,
              bytes: saved.bytes,
            }),
          },
        }),
      ]);
    } catch (error) {
      await this.logos.delete(saved.key);
      throw error;
    }
    await this.logos.delete(masjid.logoKey);
    return { logoUrl, logoUpdatedAt: updatedAt };
  }
}
