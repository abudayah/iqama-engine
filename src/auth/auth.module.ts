import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { AdminSessionGuard } from './admin-session.guard';
import { RolesGuard } from './roles.guard';
import { PartnerApiKeyGuard } from './partner-api-key.guard';
import { PermissionsGuard } from './permissions.guard';
import { GoogleAuthService } from './google-auth.service';
import { TurnstileService } from './turnstile.service';
import { MailModule } from '../mail/mail.module';
@Module({
  imports: [PrismaModule, MailModule],
  controllers: [AuthController],
  providers: [
    AuthService,
    AdminSessionGuard,
    RolesGuard,
    PartnerApiKeyGuard,
    PermissionsGuard,
    GoogleAuthService,
    TurnstileService,
  ],
  exports: [
    AuthService,
    AdminSessionGuard,
    RolesGuard,
    PartnerApiKeyGuard,
    PermissionsGuard,
    GoogleAuthService,
    TurnstileService,
  ],
})
export class AuthModule {}
