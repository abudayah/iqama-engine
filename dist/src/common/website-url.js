"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normalizeOptionalWebsiteUrl = normalizeOptionalWebsiteUrl;
const common_1 = require("@nestjs/common");
const SCHEME_RE = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;
function normalizeOptionalWebsiteUrl(raw) {
    if (raw === undefined)
        return undefined;
    if (raw === null)
        return null;
    const trimmed = raw.trim();
    if (!trimmed)
        return null;
    if (trimmed.length > 500) {
        throw new common_1.BadRequestException('websiteUrl must be at most 500 characters');
    }
    const candidate = SCHEME_RE.test(trimmed) ? trimmed : `https://${trimmed}`;
    try {
        const url = new URL(candidate);
        if ((url.protocol !== 'http:' && url.protocol !== 'https:') ||
            !url.hostname.includes('.')) {
            throw new common_1.BadRequestException('websiteUrl must be a valid http(s) URL');
        }
        return url.toString();
    }
    catch (err) {
        if (err instanceof common_1.BadRequestException)
            throw err;
        throw new common_1.BadRequestException('websiteUrl must be a valid http(s) URL');
    }
}
//# sourceMappingURL=website-url.js.map