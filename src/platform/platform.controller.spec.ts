import { describe, expect, it, vi } from 'vitest';
import { PlatformController } from './platform.controller';
describe('PlatformController', () => {
  it('delegates provisioning, listing, tenant updates and admin/key lifecycle', async () => {
    const service: any = {
      provision: vi.fn().mockResolvedValue({ id: 1 }),
      list: vi.fn().mockResolvedValue([]),
      update: vi.fn().mockResolvedValue({ id: 4 }),
      listAdmins: vi.fn().mockResolvedValue([]),
      updateAdmin: vi.fn().mockResolvedValue({ id: 8 }),
      createAdmin: vi
        .fn()
        .mockResolvedValue({ id: 9, email: 'new@example.com' }),
      listCredentials: vi.fn().mockResolvedValue([]),
      createCredential: vi.fn().mockResolvedValue({ key: 'once' }),
      revokeCredential: vi.fn().mockResolvedValue({ id: 2 }),
    };
    const notifications: any = {
      notifyMasjidTeam: vi.fn().mockResolvedValue(undefined),
    };
    const controller = new PlatformController(service, notifications);
    const req: any = { principal: { actorId: 1 } };
    await controller.provision(
      {
        name: 'Masjid',
        slug: 'masjid',
        latitude: 1,
        longitude: 2,
        timezone: 'UTC',
        adminEmail: 'admin@example.com',
        adminPassword: 'long-password',
      } as any,
      req,
    );
    await controller.list();
    await controller.update(4, { name: 'Updated' } as any, req);
    await controller.update(4, { status: 'ACTIVE' } as any, req);
    await controller.listAdmins(4);
    await controller.updateAdmin(4, 8, { isActive: false } as any, req);
    await controller.createAdmin(
      4,
      {
        email: 'new@example.com',
        password: 'long-password',
        role: 'MASJID_EDITOR',
      } as any,
      req,
    );
    await controller.listCredentials(4);
    await controller.createCredential(4, { name: 'screen' } as any, req);
    await controller.revokeCredential(4, 2, req);
    expect(service.provision).toHaveBeenCalled();
    expect(service.update).toHaveBeenCalledWith(4, { status: 'ACTIVE' }, 1);
    expect(service.revokeCredential).toHaveBeenCalledWith(2, 1, 4);
    expect(notifications.notifyMasjidTeam).toHaveBeenCalledWith(
      4,
      1,
      'new@example.com',
    );
  });
});
