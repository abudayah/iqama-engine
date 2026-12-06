import { SetMetadata } from '@nestjs/common';
import type { AdminRole } from './auth.types';
export const ROLES_KEY = 'required_admin_roles';
export const Roles = (...roles: AdminRole[]) => SetMetadata(ROLES_KEY, roles);
