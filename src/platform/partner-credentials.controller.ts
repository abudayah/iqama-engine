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

  private tenant(req: AuthenticatedRequest) {
    if (!req.principal?.masjidId) {
      throw new BadRequestException('Masjid account required');
    }
    return req.principal.masjidId;
  }

  @Get()
  list(@Req() req: AuthenticatedRequest) {
    return this.platform.listCredentials(this.tenant(req));
  }

  @Post()
  create(
    @Body() dto: CreatePartnerCredentialDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.platform.createCredential(
      this.tenant(req),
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
  ) {
    return this.platform.revokeCredential(
      id,
      req.principal!.actorId,
      this.tenant(req),
      req.principal!.role,
    );
  }
}
