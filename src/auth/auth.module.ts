import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { AdminSessionGuard } from './admin-session.guard';
import { RolesGuard } from './roles.guard';
@Module({
  imports: [PrismaModule],
  controllers: [AuthController],
  providers: [AuthService, AdminSessionGuard, RolesGuard],
  exports: [AuthService, AdminSessionGuard, RolesGuard],
})
export class AuthModule {}
