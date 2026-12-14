import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { AdminSessionGuard } from '../auth/admin-session.guard';
import type { AuthenticatedRequest } from '../auth/auth.types';
import { PlacesService } from './places.service';

class PlacesAutocompleteDto {
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  query!: string;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  sessionToken?: string;
}

@Controller('api/v1/places')
@UseGuards(AdminSessionGuard)
export class PlacesController {
  constructor(private readonly places: PlacesService) {}

  private assertVerifiedSession(req: AuthenticatedRequest) {
    const principal = req.principal;
    if (
      principal?.role === 'PENDING_USER' &&
      principal.emailVerified === false
    ) {
      throw new ForbiddenException(
        'Please verify your email address before continuing',
      );
    }
  }

  @Post('autocomplete')
  @HttpCode(HttpStatus.OK)
  @Throttle({ admin: { limit: 30, ttl: 60_000 } })
  autocomplete(
    @Body() dto: PlacesAutocompleteDto,
    @Req() req: AuthenticatedRequest,
  ) {
    this.assertVerifiedSession(req);
    return this.places.autocomplete(dto.query, dto.sessionToken);
  }

  @Get(':placeId')
  @Throttle({ admin: { limit: 20, ttl: 60_000 } })
  getDetails(
    @Param('placeId') placeId: string,
    @Query('sessionToken') sessionToken: string | undefined,
    @Req() req: AuthenticatedRequest,
  ) {
    this.assertVerifiedSession(req);
    return this.places.getDetails(placeId, sessionToken);
  }
}
