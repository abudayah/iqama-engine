"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var TurnstileService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.TurnstileService = void 0;
const common_1 = require("@nestjs/common");
const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const TURNSTILE_TIMEOUT_MS = 5_000;
let TurnstileService = TurnstileService_1 = class TurnstileService {
    logger = new common_1.Logger(TurnstileService_1.name);
    async verify(token, remoteIp) {
        const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
        if (!secret) {
            return;
        }
        const responseToken = token?.trim();
        if (!responseToken) {
            throw new common_1.BadRequestException('Bot verification token is required');
        }
        const params = new URLSearchParams({
            secret,
            response: responseToken,
        });
        if (remoteIp) {
            params.set('remoteip', remoteIp);
        }
        let res;
        try {
            res = await fetch(TURNSTILE_VERIFY_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: params.toString(),
                signal: AbortSignal.timeout(TURNSTILE_TIMEOUT_MS),
            });
        }
        catch (error) {
            const message = error instanceof Error ? error.message : 'Network error';
            this.logger.warn(`Turnstile verification request failed: ${message}`);
            throw new common_1.BadRequestException('Bot verification failed. Please try again.');
        }
        if (!res.ok) {
            throw new common_1.BadRequestException('Bot verification failed. Please try again.');
        }
        const body = (await res.json());
        if (!body?.success) {
            throw new common_1.BadRequestException('Bot verification failed. Please try again.');
        }
    }
};
exports.TurnstileService = TurnstileService;
exports.TurnstileService = TurnstileService = TurnstileService_1 = __decorate([
    (0, common_1.Injectable)()
], TurnstileService);
//# sourceMappingURL=turnstile.service.js.map