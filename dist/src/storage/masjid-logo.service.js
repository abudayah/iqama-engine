"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.MasjidLogoService = void 0;
const common_1 = require("@nestjs/common");
const promises_1 = require("fs/promises");
const path_1 = require("path");
const crypto_1 = require("crypto");
const sharp_1 = __importDefault(require("sharp"));
let MasjidLogoService = class MasjidLogoService {
    uploadDir = (0, path_1.resolve)(process.env.UPLOAD_DIR ?? './data/uploads');
    async save(masjidId, input) {
        const image = (0, sharp_1.default)(input, { failOn: 'error', limitInputPixels: 20_000_000 });
        const metadata = await image.metadata();
        if (!metadata.format || !['png', 'jpeg', 'webp'].includes(metadata.format)) {
            throw new Error('Only PNG, JPEG and WebP images are supported');
        }
        const output = await image
            .rotate()
            .resize(512, 512, { fit: 'inside', withoutEnlargement: true })
            .webp({ quality: 85 })
            .toBuffer();
        const key = `logos/${masjidId}/${(0, crypto_1.randomUUID)()}.webp`;
        const destination = this.safePath(key);
        await (0, promises_1.mkdir)((0, path_1.join)(this.uploadDir, 'logos', String(masjidId)), { recursive: true });
        await (0, promises_1.writeFile)(destination, output, { flag: 'wx' });
        return { key, bytes: output.length, mimeType: 'image/webp' };
    }
    async read(key) {
        try {
            return await (0, promises_1.readFile)(this.safePath(key));
        }
        catch {
            throw new common_1.NotFoundException('Masjid logo not found');
        }
    }
    async delete(key) {
        if (!key)
            return;
        try {
            await (0, promises_1.unlink)(this.safePath(key));
        }
        catch { }
    }
    safePath(key) {
        const target = (0, path_1.resolve)(this.uploadDir, key);
        if (!target.startsWith(this.uploadDir + '/')) {
            throw new Error('Invalid storage key');
        }
        return target;
    }
};
exports.MasjidLogoService = MasjidLogoService;
exports.MasjidLogoService = MasjidLogoService = __decorate([
    (0, common_1.Injectable)()
], MasjidLogoService);
//# sourceMappingURL=masjid-logo.service.js.map