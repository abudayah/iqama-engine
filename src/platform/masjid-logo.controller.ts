import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Optional,
  Param,
  Post,
  Req,
  Res,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
const memoryStorage = require('multer').memoryStorage as () => any;
import type { Request, Response } from 'express';
import { AdminSessionGuard } from '../auth/admin-session.guard';
import { AuthService } from '../auth/auth.service';
import { parseCookie } from '../auth/auth.crypto';
import { PermissionsGuard } from '../auth/permissions.guard';
import { Permissions } from '../auth/permissions.decorator';
import type { AuthenticatedRequest } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';
import { MasjidLogoService } from '../storage/masjid-logo.service';

@Controller()
export class MasjidLogoController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly logos: MasjidLogoService,
    @Optional() private readonly authService?: AuthService,
  ) {}

  private tenant(req: AuthenticatedRequest, header?: string): number {
    if (
      ['MASJID_OWNER', 'MASJID_ADMIN', 'MASJID_EDITOR'].includes(
        req.principal?.role ?? '',
      ) &&
      req.principal?.masjidId
    ) {
      return req.principal.masjidId;
    }
    if (
      req.principal?.role === 'PLATFORM_ADMIN' &&
      header &&
      /^\d+$/.test(header) &&
      Number(header) > 0
    ) {
      return Number(header);
    }
    throw new BadRequestException(
      'Platform admins must provide x-masjid-id; partner admins are bound to their own masjid',
    );
  }

  @Post('api/v1/partner/admin/masjid/logo')
  @UseGuards(AdminSessionGuard, PermissionsGuard)
  @Permissions('masjid:profile:write')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 2 * 1024 * 1024, files: 1 },
    }),
  )
  async upload(
    @UploadedFile() file: { buffer: Buffer } | undefined,
    @Req() req: AuthenticatedRequest,
    @Headers('x-masjid-id') headerId?: string,
  ) {
    const masjidId = this.tenant(req, headerId);
    if (!file?.buffer?.length)
      throw new BadRequestException('An image file is required');
    let saved: { key: string; bytes: number; mimeType: 'image/webp' };
    try {
      saved = await this.logos.save(masjidId, file.buffer);
    } catch {
      throw new BadRequestException(
        'Upload must be a valid PNG, JPEG or WebP image',
      );
    }
    const before = await this.prisma.masjid.findUnique({
      where: { id: masjidId },
    });
    if (!before) {
      await this.logos.delete(saved.key);
      throw new NotFoundException('Masjid not found');
    }
    const updatedAt = new Date();
    const logoUrl = `/api/v1/masjids/${before.slug}/logo?v=${updatedAt.getTime()}`;
    try {
      await this.prisma.$transaction([
        this.prisma.masjid.update({
          where: { id: masjidId },
          data: {
            logoKey: saved.key,
            logoUrl,
            logoMimeType: saved.mimeType,
            logoUpdatedAt: updatedAt,
          },
        }),
        this.prisma.auditLog.create({
          data: {
            actorId: req.principal!.actorId,
            actorRole: req.principal!.role,
            masjidId,
            action: 'MASJID_LOGO_UPDATED',
            resourceType: 'Masjid',
            resourceId: String(masjidId),
            beforeJson: JSON.stringify({ logoKey: before.logoKey }),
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
    await this.logos.delete(before.logoKey);
    return { logoUrl, logoUpdatedAt: updatedAt };
  }

  @Delete('api/v1/partner/admin/masjid/logo')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(AdminSessionGuard, PermissionsGuard)
  @Permissions('masjid:profile:write')
  async remove(
    @Req() req: AuthenticatedRequest,
    @Headers('x-masjid-id') headerId?: string,
  ) {
    const masjidId = this.tenant(req, headerId);
    const before = await this.prisma.masjid.findUnique({
      where: { id: masjidId },
    });
    if (!before) throw new NotFoundException('Masjid not found');
    await this.prisma.$transaction([
      this.prisma.masjid.update({
        where: { id: masjidId },
        data: {
          logoKey: null,
          logoUrl: null,
          logoMimeType: null,
          logoUpdatedAt: null,
        },
      }),
      this.prisma.auditLog.create({
        data: {
          actorId: req.principal!.actorId,
          actorRole: req.principal!.role,
          masjidId,
          action: 'MASJID_LOGO_DELETED',
          resourceType: 'Masjid',
          resourceId: String(masjidId),
          beforeJson: JSON.stringify({ logoKey: before.logoKey }),
        },
      }),
    ]);
    await this.logos.delete(before.logoKey);
  }

  @Get('api/v1/masjids/:slug/logo')
  async publicLogo(
    @Param('slug') slug: string,
    @Req() req: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const masjid = await this.prisma.masjid.findUnique({ where: { slug } });
    if (
      !masjid ||
      !masjid.isActive ||
      masjid.status === 'SUSPENDED' ||
      !masjid.logoKey
    ) {
      throw new NotFoundException('Masjid logo not found');
    }
    const isPendingPreview = masjid.status === 'PENDING_APPROVAL';
    if (isPendingPreview) {
      const token = parseCookie(req.headers?.cookie, 'iqama_session');
      const session =
        token && this.authService
          ? await this.authService.authenticateSession(token)
          : null;
      const canPreview =
        session &&
        (session.role === 'PLATFORM_ADMIN' || session.masjidId === masjid.id);
      if (!canPreview) {
        throw new NotFoundException('Masjid logo not found');
      }
    } else if (masjid.status !== 'ACTIVE') {
      throw new NotFoundException('Masjid logo not found');
    }
    const bytes = await this.logos.read(masjid.logoKey);
    response.setHeader('Content-Type', 'image/webp');
    response.setHeader(
      'Cache-Control',
      isPendingPreview ? 'private, no-store' : 'public, max-age=86400',
    );
    response.setHeader('X-Content-Type-Options', 'nosniff');
    return new StreamableFile(bytes);
  }
}
