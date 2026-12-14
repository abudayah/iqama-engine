import { Controller, Get } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Controller('api/v1/masjids')
export class PublicMasjidsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async listPublicMasjids() {
    const masjids = await this.prisma.masjid.findMany({
      where: { isActive: true, status: 'ACTIVE' },
      select: {
        id: true,
        name: true,
        slug: true,
        address: true,
        websiteUrl: true,
        latitude: true,
        longitude: true,
        timezone: true,
        logoUrl: true,
        themeColor: true,
      },
      orderBy: [{ id: 'asc' }],
    });
    return masjids.map((m) => ({
      ...m,
      isDefault: m.id === 1,
    }));
  }
}
