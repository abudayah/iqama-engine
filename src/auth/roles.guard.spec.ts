import { describe, expect, it, vi } from 'vitest';
import { ForbiddenException } from '@nestjs/common';
import { RolesGuard } from './roles.guard';
function ctx(principal: any) { return { getHandler:()=>1, getClass:()=>2, switchToHttp:()=>({getRequest:()=>({principal})}) } as any; }
describe('RolesGuard',()=>{
  it('allows matching roles and rejects roles outside the allowlist',()=>{
    const reflector:any={getAllAndOverride:vi.fn().mockReturnValue(['PLATFORM_ADMIN'])};
    const guard=new RolesGuard(reflector);
    expect(guard.canActivate(ctx({role:'PLATFORM_ADMIN'}))).toBe(true);
    expect(()=>guard.canActivate(ctx({role:'MASJID_ADMIN'}))).toThrow(ForbiddenException);
    expect(reflector.getAllAndOverride).toHaveBeenCalledWith('required_admin_roles',[1,2]);
  });
  it('allows routes without role metadata',()=>expect(new RolesGuard({getAllAndOverride:()=>undefined} as any).canActivate(ctx(undefined))).toBe(true));
});
