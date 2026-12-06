import type { Permission } from './permissions';
export declare const PERMISSIONS_KEY = "required_permissions";
export declare const Permissions: (...permissions: Permission[]) => import("@nestjs/common", { with: { "resolution-mode": "import" } }).CustomDecorator<string>;
