import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { PlatformController } from './platform.controller';
import { PlatformService } from './platform.service';
@Module({ imports: [PrismaModule, AuthModule], controllers: [PlatformController], providers: [PlatformService] })
export class PlatformModule {}
