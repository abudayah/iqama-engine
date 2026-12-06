import { mkdtemp, rm } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import sharp from 'sharp';
import { MasjidLogoService } from './masjid-logo.service';

describe('MasjidLogoService', () => {
  let uploadDir: string;
  let originalUploadDir: string | undefined;

  beforeEach(async () => {
    originalUploadDir = process.env.UPLOAD_DIR;
    uploadDir = await mkdtemp(join(tmpdir(), 'iqama-logo-test-'));
    process.env.UPLOAD_DIR = uploadDir;
  });

  afterEach(async () => {
    process.env.UPLOAD_DIR = originalUploadDir;
    await rm(uploadDir, { recursive: true, force: true });
  });

  it('re-encodes a valid PNG to a WebP <= 512px and reads/deletes it', async () => {
    const png = await sharp({
      create: {
        width: 800,
        height: 400,
        channels: 4,
        background: { r: 10, g: 80, b: 160, alpha: 1 },
      },
    })
      .png()
      .toBuffer();

    const service = new MasjidLogoService();
    const saved = await service.save(42, png);
    expect(saved.key).toMatch(/^logos\/42\/[0-9a-f-]+\.webp$/);
    expect(saved.mimeType).toBe('image/webp');

    const stored = await service.read(saved.key);
    const meta = await sharp(stored).metadata();
    expect(meta.format).toBe('webp');
    expect(meta.width).toBe(512);
    expect(meta.height).toBe(256);

    await service.delete(saved.key);
    await expect(service.read(saved.key)).rejects.toThrow(
      'Masjid logo not found',
    );
  });

  it('rejects SVG uploads', async () => {
    const svg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
    );
    const service = new MasjidLogoService();
    await expect(service.save(1, svg)).rejects.toThrow();
  });

  it('blocks path traversal keys on read', async () => {
    const service = new MasjidLogoService();
    await expect(service.read('../etc/passwd')).rejects.toThrow(
      'Masjid logo not found',
    );
  });
});
