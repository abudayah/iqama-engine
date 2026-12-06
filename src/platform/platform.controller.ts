import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { IsBoolean, IsNumber, IsOptional, IsString, Matches, Max, Min, MinLength } from 'class-validator';
import { AdminSessionGuard } from '../auth/admin-session.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import type { AuthenticatedRequest } from '../auth/auth.types';
import { Req } from '@nestjs/common';
import { PlatformService } from './platform.service';

class ProvisionMasjidDto {
  @IsString() @MinLength(2) name!: string;
  @IsString() @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/) slug!: string;
  @IsOptional() @IsString() address?: string;
  @IsNumber() @Min(-90) @Max(90) latitude!: number;
  @IsNumber() @Min(-180) @Max(180) longitude!: number;
  @IsString() timezone!: string;
  @IsString() @Matches(/^[a-z0-9._-]{3,64}$/) adminUsername!: string;
  @IsString() @MinLength(12) adminPassword!: string;
  @IsOptional() @IsString() apiKeyName?: string;
}
class CreateAdminDto { @IsString() @MinLength(3) username!: string; @IsString() @MinLength(12) password!: string; }
class CreateCredentialDto { @IsString() @MinLength(2) name!: string; @IsOptional() scopes?: string[]; }
class UpdateMasjidDto {
  @IsOptional() @IsString() @MinLength(2) name?: string;
  @IsOptional() @IsString() address?: string;
  @IsOptional() @IsNumber() @Min(-90) @Max(90) latitude?: number;
  @IsOptional() @IsNumber() @Min(-180) @Max(180) longitude?: number;
  @IsOptional() @IsString() timezone?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
}
@Controller('api/v1/platform/masjids')
@UseGuards(AdminSessionGuard, RolesGuard)
@Roles('PLATFORM_ADMIN')
export class PlatformController {
  constructor(private readonly platform: PlatformService) {}
  @Post()
  provision(@Body() dto: ProvisionMasjidDto, @Req() req: AuthenticatedRequest) {
    return this.platform.provision(dto, req.principal!.actorId);
  }
  @Get()
  list() { return this.platform.list(); }
  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateMasjidDto, @Req() req: AuthenticatedRequest) {
    return this.platform.update(id, dto, req.principal!.actorId);
  }
  @Post(':id/admins')
  createAdmin(@Param('id', ParseIntPipe) id: number, @Body() dto: CreateAdminDto, @Req() req: AuthenticatedRequest) {
    return this.platform.createAdmin(id, dto.username, dto.password, req.principal!.actorId);
  }
  @Post(':id/api-credentials')
  createCredential(@Param('id', ParseIntPipe) id: number, @Body() dto: CreateCredentialDto, @Req() req: AuthenticatedRequest) {
    return this.platform.createCredential(id, dto.name, dto.scopes ?? ['schedule:read', 'hijri:read'], req.principal!.actorId);
  }
  @Post(':id/api-credentials/:credentialId/revoke')
  revokeCredential(@Param('id', ParseIntPipe) id: number, @Param('credentialId', ParseIntPipe) credentialId: number, @Req() req: AuthenticatedRequest) {
    return this.platform.revokeCredential(credentialId, req.principal!.actorId, id);
  }
}
