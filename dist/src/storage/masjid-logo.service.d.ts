export declare class MasjidLogoService {
    private readonly uploadDir;
    save(masjidId: number, input: Buffer): Promise<{
        key: string;
        bytes: number;
        mimeType: 'image/webp';
    }>;
    read(key: string): Promise<Buffer>;
    delete(key?: string | null): Promise<void>;
    private safePath;
}
