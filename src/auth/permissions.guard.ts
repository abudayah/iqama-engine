import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AuthenticatedRequest } from './auth.types';
import { PERMISSIONS_KEY } from './permissions.decorator';
import { ROLE_PERMISSIONS, type Permission } from './permissions';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<Permission[]>(
      PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!required?.length) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const principal = request.principal;
    if (!principal) throw new ForbiddenException('Authenticated principal required');

    const granted = ROLE_PERMISSIONS[principal.role] ?? [];
    if (!required.every((permission) => granted.includes(permission))) {
      throw new ForbiddenException('Insufficient permission');
    }
    return true;
  }
}
