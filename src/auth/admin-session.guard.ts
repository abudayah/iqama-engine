import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import { parseCookie, safeEqualHex, sha256 } from './auth.crypto';
import type { AuthenticatedRequest } from './auth.types';

@Injectable()
export class AdminSessionGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = parseCookie(req.headers.cookie, 'iqama_session');
    if (!token) throw new UnauthorizedException('Admin session required');
    const session = await this.auth.authenticateSession(token);
    if (!session) {
      throw new UnauthorizedException('Admin session expired or invalid');
    }
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      const csrf = req.headers['x-csrf-token'];
      if (
        !csrf ||
        typeof csrf !== 'string' ||
        !safeEqualHex(session.csrfHash, sha256(csrf))
      ) {
        throw new ForbiddenException('CSRF validation failed');
      }
    }
    req.principal = {
      actorId: session.actorId,
      email: session.email,
      displayName: session.displayName,
      avatarUrl: session.avatarUrl,
      role: session.role,
      masjidId: session.masjidId,
      masjidStatus: session.masjidStatus,
      emailVerified: session.emailVerified,
      authType: session.authType,
      scopes: session.scopes,
      permissions: session.permissions,
    };
    return true;
  }
}
