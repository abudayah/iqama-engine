export declare const sha256: (value: string) => string;
export declare function safeEqualHex(a: string, b: string): boolean;
export declare function hashPassword(password: string): string;
export declare function hashPasswordAsync(password: string): Promise<string>;
export declare function verifyPassword(password: string, encoded: string): boolean;
export declare function verifyPasswordAsync(password: string, encoded: string): Promise<boolean>;
export declare const DUMMY_PASSWORD_HASH: string;
export declare function parseCookie(cookieHeader: string | undefined, name: string): string | undefined;
export declare function generateApiKey(): {
    plaintext: string;
    prefix: string;
    hash: string;
};
