import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { AdminSessionGuard } from '../auth/admin-session.guard';
import { RolesGuard } from '../auth/roles.guard';
import { PermissionsGuard } from '../auth/permissions.guard';
import { Roles } from '../auth/roles.decorator';
import { Permissions } from '../auth/permissions.decorator';
import type { AuthenticatedRequest } from '../auth/auth.types';
import { PlatformService } from './platform.service';

class ApproveAccessRequestDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  masjidId?: number;

  @IsIn(['PLATFORM_ADMIN', 'MASJID_OWNER', 'MASJID_ADMIN', 'MASJID_EDITOR'])
  role!: 'PLATFORM_ADMIN' | 'MASJID_OWNER' | 'MASJID_ADMIN' | 'MASJID_EDITOR';

  @IsOptional()
  @IsString()
  @MaxLength(300)
  reviewNote?: string;
}

class RejectAccessRequestDto {
  @IsOptional()
  @IsString()
  @MaxLength(300)
  reviewNote?: string;
}

const ALLOWED_STATUSES = new Set(['PENDING', 'APPROVED', 'REJECTED']);

@Controller('api/v1/platform/access-requests')
@UseGuards(AdminSessionGuard, RolesGuard, PermissionsGuard)
@Roles('PLATFORM_ADMIN')
@Permissions('platform:masjids:manage')
export class PlatformAccessRequestsController {
  constructor(private readonly platform: PlatformService) {}

  @Get()
  list(@Query('status') status?: string) {
    if (status && !ALLOWED_STATUSES.has(status)) {
      throw new BadRequestException(
        'status must be PENDING, APPROVED, or REJECTED',
      );
    }
    return this.platform.listAccessRequests(
      status as 'PENDING' | 'APPROVED' | 'REJECTED' | undefined,
    );
  }

  @Post(':id/approve')
  approve(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ApproveAccessRequestDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.platform.approveAccessRequest(id, dto, req.principal!.actorId);
  }

  @Post(':id/reject')
  reject(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RejectAccessRequestDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.platform.rejectAccessRequest(id, dto, req.principal!.actorId);
  }
}
