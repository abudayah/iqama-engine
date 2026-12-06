import type { AdminRole } from './auth.types';
export declare const ROLES_KEY = "required_admin_roles";
export declare const Roles: (...roles: AdminRole[]) => import("@nestjs/common", { with: { "resolution-mode": "import" } }).CustomDecorator<string>;
