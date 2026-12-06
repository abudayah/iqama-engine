import { describe, expect, it, vi } from 'vitest';
import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { PartnerApiKeyGuard } from './partner-api-key.guard';
import { sha256 } from './auth.crypto';

function context(request: any) {
  return {
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => ({}),
    getClass: () => ({}),
  } as any;
}
describe('PartnerApiKeyGuard', () => {
  const credential = {
    id: 4,
    name: 'display integration',
    createdBy: 2,
    masjidId: 23,
    keyHash: sha256('iqm_test_secret'),
    scopes: JSON.stringify(['schedule:read']),
    revokedAt: null,
    expiresAt: null,
    masjid: { id: 23, isActive: true, status: 'ACTIVE' },
  };
  function setup(record: any, scope = 'schedule:read') {
    const prisma: any = {
      apiCredential: {
        findUnique: vi.fn().mockResolvedValue(record),
        update: vi.fn().mockResolvedValue(undefined),
      },
    };
    const reflector: any = {
      getAllAndOverride: vi.fn().mockReturnValue([scope]),
    };
    const guard = new PartnerApiKeyGuard(prisma, reflector);
    const request: any = {
      headers: { 'x-api-key': 'iqm_test_secret' },
      method: 'GET',
      body: { masjidId: 999 },
    };
    return { guard, prisma, request, reflector };
  }
  it('resolves tenant identity from the stored credential, never from request body', async () => {
    const { guard, request, prisma } = setup(credential);
    await expect(guard.canActivate(context(request))).resolves.toBe(true);
    expect(request.principal.masjidId).toBe(23);
    expect(request.principal.masjidId).not.toBe(request.body.masjidId);
    expect(prisma.apiCredential.findUnique).toHaveBeenCalledWith({
      where: { keyHash: sha256('iqm_test_secret') },
      include: { masjid: true },
    });
  });
  it('rejects unknown and revoked credentials', async () => {
    const unknown = setup(null);
    await expect(
      unknown.guard.canActivate(context(unknown.request)),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    const revoked = setup({ ...credential, revokedAt: new Date() });
    await expect(
      revoked.guard.canActivate(context(revoked.request)),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
  it('rejects credentials for PENDING_APPROVAL or SUSPENDED masjids', async () => {
    const pending = setup({
      ...credential,
      masjid: { id: 23, isActive: true, status: 'PENDING_APPROVAL' },
    });
    await expect(
      pending.guard.canActivate(context(pending.request)),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    const suspended = setup({
      ...credential,
      masjid: { id: 23, isActive: false, status: 'SUSPENDED' },
    });
    await expect(
      suspended.guard.canActivate(context(suspended.request)),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
  it('rejects a credential without the route scope', async () => {
    const { guard, request } = setup({
      ...credential,
      scopes: JSON.stringify(['hijri:read']),
    });
    await expect(guard.canActivate(context(request))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });
});
