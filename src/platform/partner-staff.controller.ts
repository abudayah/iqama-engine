import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { AdminSessionGuard } from '../auth/admin-session.guard';
import { PermissionsGuard } from '../auth/permissions.guard';
import { Permissions } from '../auth/permissions.decorator';
import type { AuthenticatedRequest } from '../auth/auth.types';
import { PlatformService } from './platform.service';

class CreateStaffDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(11)
  @MaxLength(128)
  password!: string;

  @IsOptional()
  @IsIn(['MASJID_OWNER', 'MASJID_ADMIN', 'MASJID_EDITOR'])
  role?: 'MASJID_OWNER' | 'MASJID_ADMIN' | 'MASJID_EDITOR';
}

class UpdateStaffDto {
  @IsOptional()
  @IsString()
  @MinLength(11)
  @MaxLength(128)
  password?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsIn(['MASJID_OWNER', 'MASJID_ADMIN', 'MASJID_EDITOR'])
  role?: 'MASJID_OWNER' | 'MASJID_ADMIN' | 'MASJID_EDITOR';
}

@Controller('api/v1/partner/admin/staff')
@UseGuards(AdminSessionGuard, PermissionsGuard)
@Permissions('masjid:staff:manage')
export class PartnerStaffController {
  constructor(private readonly platform: PlatformService) {}

  private tenant(req: AuthenticatedRequest, header?: string): number {
    if (
      ['MASJID_OWNER', 'MASJID_ADMIN', 'MASJID_EDITOR'].includes(
        req.principal?.role ?? '',
      ) &&
      req.principal?.masjidId
    ) {
      return req.principal.masjidId;
    }
    if (
      req.principal?.role === 'PLATFORM_ADMIN' &&
      header &&
      /^\d+$/.test(header) &&
      Number(header) > 0
    ) {
      return Number(header);
    }
    throw new BadRequestException(
      'Platform admins must provide x-masjid-id; partner admins are bound to their own masjid',
    );
  }

  @Get()
  list(
    @Req() req: AuthenticatedRequest,
    @Headers('x-masjid-id') headerId?: string,
  ) {
    return this.platform.listAdmins(this.tenant(req, headerId));
  }

  @Post()
  create(
    @Body() dto: CreateStaffDto,
    @Req() req: AuthenticatedRequest,
    @Headers('x-masjid-id') headerId?: string,
  ) {
    return this.platform.createAdmin(
      this.tenant(req, headerId),
      dto.email,
      dto.password,
      req.principal!.actorId,
      dto.role ?? 'MASJID_ADMIN',
      req.principal!.role,
    );
  }

  @Patch(':adminId')
  update(
    @Param('adminId', ParseIntPipe) adminId: number,
    @Body() dto: UpdateStaffDto,
    @Req() req: AuthenticatedRequest,
    @Headers('x-masjid-id') headerId?: string,
  ) {
    return this.platform.updateAdmin(
      this.tenant(req, headerId),
      adminId,
      req.principal!.actorId,
      dto,
      req.principal!.role,
    );
  }
}
