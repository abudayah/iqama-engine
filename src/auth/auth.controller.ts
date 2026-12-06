import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { GoogleAuthService } from './google-auth.service';
import { AdminSessionGuard } from './admin-session.guard';
import { parseCookie } from './auth.crypto';
import type { AuthenticatedRequest } from './auth.types';

class LoginDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(128)
  password!: string;
}

class GoogleLoginDto {
  @IsString()
  @MinLength(20)
  idToken!: string;
}

@Controller('api/v1/auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly googleAuth: GoogleAuthService,
  ) {}

  @Post('login')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.login(dto.email, dto.password);
    const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
    res.setHeader('Set-Cookie', [
      `iqama_session=${encodeURIComponent(result.token)}; Path=/api/v1; HttpOnly; SameSite=Strict; Max-Age=604800${secure}`,
      `iqama_csrf=${encodeURIComponent(result.csrf)}; Path=/; SameSite=Strict; Max-Age=604800${secure}`,
    ]);
    return { account: result.account, expiresAt: result.expiresAt };
  }

  @Post('google')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  async google(
    @Body() dto: GoogleLoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.googleAuth.signIn(dto.idToken);
    const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
    res.setHeader('Set-Cookie', [
      `iqama_session=${encodeURIComponent(result.token)}; Path=/api/v1; HttpOnly; SameSite=Strict; Max-Age=604800${secure}`,
      `iqama_csrf=${encodeURIComponent(result.csrf)}; Path=/; SameSite=Strict; Max-Age=604800${secure}`,
    ]);
    return {
      account: result.account,
      expiresAt: result.expiresAt,
      onboardingRequired: result.onboardingRequired,
    };
  }

  @Post('logout')
  @UseGuards(AdminSessionGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const token = parseCookie(req.headers.cookie, 'iqama_session');
    if (token) await this.auth.logout(token);
    const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
    res.setHeader('Set-Cookie', [
      `iqama_session=; Path=/api/v1; HttpOnly; SameSite=Strict; Max-Age=0${secure}`,
      `iqama_csrf=; Path=/; SameSite=Strict; Max-Age=0${secure}`,
      `iqama_csrf=; Path=/api/v1; SameSite=Strict; Max-Age=0${secure}`,
    ]);
  }

  @Get('me')
  @UseGuards(AdminSessionGuard)
  me(@Req() req: AuthenticatedRequest) {
    if (!req.principal) throw new UnauthorizedException();
    return req.principal;
  }
}
