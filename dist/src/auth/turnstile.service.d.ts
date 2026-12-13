export declare class TurnstileService {
    private readonly logger;
    verify(token: string | undefined, remoteIp?: string): Promise<void>;
}
