import { CanActivate, ExecutionContext, Injectable, UnauthorizedException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { sha256 } from './auth.crypto';
import type { AuthenticatedRequest } from './auth.types';

@Injectable()
export class PartnerApiKeyGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const value = request.headers['x-api-key'];
    if (!value || Array.isArray(value)) throw new UnauthorizedException('A masjid API key is required');
    const credential = await this.prisma.apiCredential.findUnique({
      where: { keyHash: sha256(value) },
      include: { masjid: true },
    });
    if (!credential || credential.revokedAt || (credential.expiresAt && credential.expiresAt <= new Date()) || !credential.masjid.isActive) {
      throw new UnauthorizedException('Invalid or inactive masjid API key');
    }
    const scopes = JSON.parse(credential.scopes) as string[];
    if (!scopes.includes('schedule:read')) throw new ForbiddenException('API key lacks schedule:read scope');
    request.principal = {
      actorId: credential.createdBy ?? 0,
      username: credential.name,
      role: 'MASJID_ADMIN',
      masjidId: credential.masjidId,
      authType: 'api-key',
      scopes,
    };
    void this.prisma.apiCredential.update({ where: { id: credential.id }, data: { lastUsedAt: new Date() } }).catch(() => undefined);
    return true;
  }
}
