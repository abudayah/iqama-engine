import { CanActivate, ExecutionContext, Injectable, UnauthorizedException, ForbiddenException } from '@nestjs/common';
import type { Response } from 'express';
import { AuthService } from './auth.service';
import { sha256 } from './auth.crypto';
import type { AuthenticatedRequest } from './auth.types';
function cookie(req: AuthenticatedRequest, name: string): string | undefined {
  const header = req.headers.cookie ?? '';
  const pair = header.split(';').map(v => v.trim()).find(v => v.startsWith(name + '='));
  return pair ? decodeURIComponent(pair.slice(name.length + 1)) : undefined;
}
@Injectable()
export class AdminSessionGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = cookie(req, 'iqama_session');
    if (!token) throw new UnauthorizedException('Admin session required');
    const session = await this.auth.authenticateSession(token);
    if (!session) throw new UnauthorizedException('Admin session expired or invalid');
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      const csrf = req.headers['x-csrf-token'];
      if (!csrf || typeof csrf !== 'string' || session.csrfHash !== sha256(csrf)) {
        throw new ForbiddenException('CSRF validation failed');
      }
    }
    req.principal = {
      actorId: session.actorId, username: session.username, role: session.role,
      masjidId: session.masjidId, authType: session.authType, scopes: session.scopes,
    };
    return true;
  }
}
