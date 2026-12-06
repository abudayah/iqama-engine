import { describe, expect, it, vi } from 'vitest';
import { PartnerReadController } from './partner-read.controller';
describe('PartnerReadController',()=>{
  it('exposes read-only central governance settings',async()=>{
    const calendar:any={getStatus:vi.fn().mockResolvedValue({hijriYear:1448}),getEidPrayers:vi.fn().mockResolvedValue([])};
    const adhan:any={getConfig:vi.fn().mockResolvedValue({method:'NorthAmerica'})};
    const prisma:any={masjid:{findUnique:vi.fn().mockResolvedValue({id:5,timezone:'America/Vancouver'})}};
    const qiyam:any={getForYear:vi.fn().mockResolvedValue(null)};
    const controller=new PartnerReadController(prisma,calendar,qiyam,adhan);
    await controller.getAdhan();
    await controller.getHijri({principal:{masjidId:5}} as any);
    await controller.getEid({principal:{masjidId:5}} as any);
    await controller.getQiyam({principal:{masjidId:5}} as any);
    expect(calendar.getStatus).toHaveBeenCalledWith('America/Vancouver');
    expect(calendar.getEidPrayers).toHaveBeenCalledWith(expect.any(String),false,5,'America/Vancouver');
    expect(qiyam.getForYear).toHaveBeenCalledWith(expect.any(Number),5);
  });
});
