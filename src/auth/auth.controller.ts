import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, Res, UseGuards, UnauthorizedException } from '@nestjs/common';
import type { Request, Response } from 'express';
import { IsString, MinLength } from 'class-validator';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { AdminSessionGuard } from './admin-session.guard';
import type { AuthenticatedRequest } from './auth.types';

class LoginDto {
  @IsString() username!: string;
  @IsString() @MinLength(1) password!: string;
}
function parseCookie(req: Request, name: string): string | undefined {
  const pair = (req.headers.cookie ?? '').split(';').map(v => v.trim()).find(v => v.startsWith(name + '='));
  return pair ? decodeURIComponent(pair.slice(name.length + 1)) : undefined;
}
@Controller('api/v1/auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}
  @Post('login')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: Response) {
    const result = await this.auth.login(dto.username, dto.password);
    const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
    res.setHeader('Set-Cookie', [
      `iqama_session=${encodeURIComponent(result.token)}; Path=/api/v1; HttpOnly; SameSite=Strict; Max-Age=604800${secure}`,
      `iqama_csrf=${encodeURIComponent(result.csrf)}; Path=/api/v1; SameSite=Strict; Max-Age=604800${secure}`,
    ]);
    return { account: result.account, expiresAt: result.expiresAt };
  }
  @Post('logout')
  @UseGuards(AdminSessionGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const token = parseCookie(req, 'iqama_session');
    if (token) await this.auth.logout(token);
    res.setHeader('Set-Cookie', [
      'iqama_session=; Path=/api/v1; HttpOnly; SameSite=Strict; Max-Age=0',
      'iqama_csrf=; Path=/api/v1; SameSite=Strict; Max-Age=0',
    ]);
  }
  @Get('me')
  @UseGuards(AdminSessionGuard)
  me(@Req() req: AuthenticatedRequest) {
    if (!req.principal) throw new UnauthorizedException();
    return req.principal;
  }
}
