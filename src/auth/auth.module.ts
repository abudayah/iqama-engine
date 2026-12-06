import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { AdminSessionGuard } from './admin-session.guard';
import { RolesGuard } from './roles.guard';
import { PartnerApiKeyGuard } from './partner-api-key.guard';
import { PermissionsGuard } from './permissions.guard';
import { GoogleAuthService } from './google-auth.service';
@Module({
  imports: [PrismaModule],
  controllers: [AuthController],
  providers: [AuthService, AdminSessionGuard, RolesGuard, PartnerApiKeyGuard, PermissionsGuard, GoogleAuthService],
  exports: [AuthService, AdminSessionGuard, RolesGuard, PartnerApiKeyGuard, PermissionsGuard, GoogleAuthService],
})
export class AuthModule {}
