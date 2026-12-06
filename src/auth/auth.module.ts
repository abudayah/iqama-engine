import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { AdminSessionGuard } from './admin-session.guard';
import { RolesGuard } from './roles.guard';
import { PartnerApiKeyGuard } from './partner-api-key.guard';
import { PermissionsGuard } from './permissions.guard';
@Module({
  imports: [PrismaModule],
  controllers: [AuthController],
  providers: [AuthService, AdminSessionGuard, RolesGuard, PartnerApiKeyGuard, PermissionsGuard],
  exports: [AuthService, AdminSessionGuard, RolesGuard, PartnerApiKeyGuard, PermissionsGuard],
})
export class AuthModule {}
