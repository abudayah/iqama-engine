export declare const sha256: (value: string) => string;
export declare function hashPassword(password: string): string;
export declare function verifyPassword(password: string, encoded: string): boolean;
export declare const DUMMY_PASSWORD_HASH: string;
export declare function parseCookie(cookieHeader: string | undefined, name: string): string | undefined;
export declare function generateApiKey(): {
    plaintext: string;
    prefix: string;
    hash: string;
};
