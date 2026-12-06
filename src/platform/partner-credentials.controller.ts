import {
  ArrayNotEmpty,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  Param,
  ParseIntPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AdminSessionGuard } from '../auth/admin-session.guard';
import { PermissionsGuard } from '../auth/permissions.guard';
import { Permissions } from '../auth/permissions.decorator';
import type { AuthenticatedRequest } from '../auth/auth.types';
import { PlatformService } from './platform.service';

class CreatePartnerCredentialDto {
  @IsString() @MinLength(2) name!: string;
  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @IsIn(['schedule:read', 'hijri:read'], { each: true })
  scopes?: string[];
}

@Controller('api/v1/partner/admin/api-credentials')
@UseGuards(AdminSessionGuard, PermissionsGuard)
@Permissions('masjid:apikeys:manage')
export class PartnerCredentialsController {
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
    return this.platform.listCredentials(this.tenant(req, headerId));
  }

  @Post()
  create(
    @Body() dto: CreatePartnerCredentialDto,
    @Req() req: AuthenticatedRequest,
    @Headers('x-masjid-id') headerId?: string,
  ) {
    return this.platform.createCredential(
      this.tenant(req, headerId),
      dto.name,
      dto.scopes ?? ['schedule:read', 'hijri:read'],
      req.principal!.actorId,
      req.principal!.role,
    );
  }

  @Post(':id/revoke')
  revoke(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: AuthenticatedRequest,
    @Headers('x-masjid-id') headerId?: string,
  ) {
    return this.platform.revokeCredential(
      id,
      req.principal!.actorId,
      this.tenant(req, headerId),
      req.principal!.role,
    );
  }
}
