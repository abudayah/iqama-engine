import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
  MinLength,
} from 'class-validator';
import { AdminSessionGuard } from '../auth/admin-session.guard';
import type { AuthenticatedRequest } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';
import { Throttle } from '@nestjs/throttler';
import { DEFAULT_RULE_SET } from '../iqama-rules/iqama-rules.seed';

class CreateMasjidOnboardingDto {
  @IsString() @MinLength(2) name!: string;
  @IsString() @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/) slug!: string;
  @IsOptional() @IsString() address?: string;
  @IsNumber() @Min(-90) @Max(90) latitude!: number;
  @IsNumber() @Min(-180) @Max(180) longitude!: number;
  @IsString() timezone!: string;
  @IsOptional() @IsString() @Matches(/^#[0-9a-fA-F]{6}$/) themeColor?: string;
}

@Controller('api/v1/onboarding')
@UseGuards(AdminSessionGuard)
export class OnboardingController {
  constructor(private readonly prisma: PrismaService) {}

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
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: dto.timezone }).format();
    } catch {
      throw new BadRequestException('timezone must be a valid IANA timezone');
    }
    const status =
      process.env.AUTO_APPROVE_SIGNUPS === 'true'
        ? 'ACTIVE'
        : 'PENDING_APPROVAL';
    try {
      return await this.prisma.$transaction(async (tx) => {
        const masjid = await tx.masjid.create({
          data: {
            name: dto.name.trim(),
            slug: dto.slug,
            address: dto.address,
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
    } catch (error) {
      if ((error as { code?: string })?.code === 'P2002') {
        throw new BadRequestException(
          'That masjid name or slug is already registered',
        );
      }
      throw error;
    }
  }
}
