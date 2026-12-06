import { Injectable, NotFoundException } from '@nestjs/common';
import { mkdir, readFile, unlink, writeFile } from 'fs/promises';
import { join, resolve } from 'path';
import { randomUUID } from 'crypto';
import sharp from 'sharp';

@Injectable()
export class MasjidLogoService {
  private readonly uploadDir = resolve(process.env.UPLOAD_DIR ?? './data/uploads');

  async save(masjidId: number, input: Buffer) {
    const image = sharp(input, { failOn: 'error', limitInputPixels: 20_000_000 });
    const metadata = await image.metadata();
    if (!metadata.format || !['png', 'jpeg', 'webp'].includes(metadata.format)) {
      throw new Error('Only PNG, JPEG and WebP images are supported');
    }
    const output = await image
      .rotate()
      .resize(512, 512, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 85 })
      .toBuffer();
    const key = `logos/${masjidId}/${randomUUID()}.webp`;
    const destination = this.safePath(key);
    await mkdir(join(this.uploadDir, 'logos', String(masjidId)), { recursive: true });
    await writeFile(destination, output, { flag: 'wx' });
    return { key, bytes: output.length, mimeType: 'image/webp' as const };
  }

  async read(key: string): Promise<Buffer> {
    try {
      return await readFile(this.safePath(key));
    } catch {
      throw new NotFoundException('Masjid logo not found');
    }
  }

  async delete(key?: string | null) {
    if (!key) return;
    try { await unlink(this.safePath(key)); } catch { /* best-effort cleanup */ }
  }

  private safePath(key: string) {
    const target = resolve(this.uploadDir, key);
    if (!target.startsWith(this.uploadDir + '/')) {
      throw new Error('Invalid storage key');
    }
    return target;
  }
}
