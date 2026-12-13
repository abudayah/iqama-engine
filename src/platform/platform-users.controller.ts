import {
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Req,
  UseGuards,
} from '@nestjs/common';
import { PlatformService } from './platform.service';
import { AdminSessionGuard } from '../auth/admin-session.guard';
import { RolesGuard } from '../auth/roles.guard';
import { PermissionsGuard } from '../auth/permissions.guard';
import { Roles } from '../auth/roles.decorator';
import { Permissions } from '../auth/permissions.decorator';
import type { AuthenticatedRequest } from '../auth/auth.types';

@Controller('api/v1/platform/users')
@UseGuards(AdminSessionGuard, RolesGuard, PermissionsGuard)
@Roles('PLATFORM_ADMIN')
@Permissions('platform:masjids:manage')
export class PlatformUsersController {
  constructor(private readonly platform: PlatformService) {}

  @Get()
  listAll() {
    return this.platform.listAllUsers();
  }

  @Delete(':userId')
  deleteUser(
    @Param('userId', ParseIntPipe) userId: number,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.platform.deleteUser(userId, req.principal!.actorId);
  }
}
