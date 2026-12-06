export declare const appConfig: (() => {
    masjidLatitude: number;
    masjidLongitude: number;
    masjidTimezone: string;
    databaseUrl: string | undefined;
    mcpSuperadminToken: string | undefined;
}) & import("@nestjs/config", { with: { "resolution-mode": "import" } }).ConfigFactoryKeyHost<{
    masjidLatitude: number;
    masjidLongitude: number;
    masjidTimezone: string;
    databaseUrl: string | undefined;
    mcpSuperadminToken: string | undefined;
}>;
