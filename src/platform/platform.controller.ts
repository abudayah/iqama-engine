import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { AdminSessionGuard } from '../auth/admin-session.guard';
import { RolesGuard } from '../auth/roles.guard';
import { PermissionsGuard } from '../auth/permissions.guard';
import { Permissions } from '../auth/permissions.decorator';
import { Roles } from '../auth/roles.decorator';
import type { AuthenticatedRequest } from '../auth/auth.types';
import { Req } from '@nestjs/common';
import { PlatformService } from './platform.service';
import { NotificationsService } from './notifications.service';

class ProvisionMasjidDto {
  @IsString() @MinLength(2) name!: string;
  @IsString() @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/) slug!: string;
  @IsOptional() @IsString() address?: string;
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(500)
  websiteUrl?: string | null;
  @IsNumber() @Min(-90) @Max(90) latitude!: number;
  @IsNumber() @Min(-180) @Max(180) longitude!: number;
  @IsString() timezone!: string;
  @IsOptional()
  @IsString()
  @Matches(/^#[0-9a-fA-F]{6}$/, {
    message: 'themeColor must be a 6-digit hex color (e.g. #465fff)',
  })
  themeColor?: string;
  @IsOptional()
  @ValidateIf((_, v) => v !== '' && v !== null)
  @IsEmail()
  adminEmail?: string;
  @IsOptional()
  @ValidateIf((_, v) => v !== '' && v !== null)
  @IsString()
  @MinLength(11)
  @MaxLength(128)
  adminPassword?: string;
  @IsOptional() @IsString() apiKeyName?: string;
}
class CreateAdminDto {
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
class CreateCredentialDto {
  @IsString() @MinLength(2) name!: string;
  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @IsIn(['schedule:read', 'hijri:read'], { each: true })
  scopes?: string[];
}
class UpdateAdminDto {
  @IsOptional() @IsString() @MinLength(11) @MaxLength(128) password?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional()
  @IsIn(['MASJID_OWNER', 'MASJID_ADMIN', 'MASJID_EDITOR'])
  role?: 'MASJID_OWNER' | 'MASJID_ADMIN' | 'MASJID_EDITOR';
}
class UpdateMasjidDto {
  @IsOptional() @IsString() @MinLength(2) name?: string;
  @IsOptional() @IsString() address?: string;
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(500)
  websiteUrl?: string | null;
  @IsOptional() @IsNumber() @Min(-90) @Max(90) latitude?: number;
  @IsOptional() @IsNumber() @Min(-180) @Max(180) longitude?: number;
  @IsOptional() @IsString() timezone?: string;
  @IsOptional()
  @IsString()
  @Matches(/^#[0-9a-fA-F]{6}$/, {
    message: 'themeColor must be a 6-digit hex color (e.g. #465fff)',
  })
  themeColor?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional()
  @IsIn(['ACTIVE', 'PENDING_APPROVAL', 'SUSPENDED'])
  status?: string;
}
@Controller('api/v1/platform/masjids')
@UseGuards(AdminSessionGuard, RolesGuard, PermissionsGuard)
@Roles('PLATFORM_ADMIN')
@Permissions('platform:masjids:manage')
export class PlatformController {
  constructor(
    private readonly platform: PlatformService,
    private readonly notifications: NotificationsService,
  ) {}
  @Post()
  provision(@Body() dto: ProvisionMasjidDto, @Req() req: AuthenticatedRequest) {
    return this.platform.provision(dto, req.principal!.actorId);
  }
  @Get()
  list() {
    return this.platform.list();
  }
  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateMasjidDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.platform.update(id, dto, req.principal!.actorId);
  }

  @Delete(':id')
  deleteMasjid(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.platform.deleteMasjid(id, req.principal!.actorId);
  }

  @Delete(':id/admins/:adminId')
  deleteMasjidAdmin(
    @Param('id', ParseIntPipe) id: number,
    @Param('adminId', ParseIntPipe) adminId: number,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.platform.deleteUser(adminId, req.principal!.actorId, id);
  }
  @Get(':id/admins')
  listAdmins(@Param('id', ParseIntPipe) id: number) {
    return this.platform.listAdmins(id);
  }
  @Patch(':id/admins/:adminId')
  updateAdmin(
    @Param('id', ParseIntPipe) id: number,
    @Param('adminId', ParseIntPipe) adminId: number,
    @Body() dto: UpdateAdminDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.platform.updateAdmin(id, adminId, req.principal!.actorId, dto);
  }
  @Post(':id/admins')
  async createAdmin(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateAdminDto,
    @Req() req: AuthenticatedRequest,
  ) {
    const created = await this.platform.createAdmin(
      id,
      dto.email,
      dto.password,
      req.principal!.actorId,
      dto.role ?? 'MASJID_ADMIN',
    );
    await this.notifications.notifyMasjidTeam(
      id,
      req.principal!.actorId,
      String((created as { email?: string }).email ?? dto.email),
    );
    return created;
  }
  @Get(':id/api-credentials')
  listCredentials(@Param('id', ParseIntPipe) id: number) {
    return this.platform.listCredentials(id);
  }
  @Post(':id/api-credentials')
  createCredential(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateCredentialDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.platform.createCredential(
      id,
      dto.name,
      dto.scopes ?? ['schedule:read', 'hijri:read'],
      req.principal!.actorId,
    );
  }
  @Post(':id/api-credentials/:credentialId/revoke')
  revokeCredential(
    @Param('id', ParseIntPipe) id: number,
    @Param('credentialId', ParseIntPipe) credentialId: number,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.platform.revokeCredential(
      credentialId,
      req.principal!.actorId,
      id,
    );
  }
}
