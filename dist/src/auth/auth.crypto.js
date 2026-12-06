"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DUMMY_PASSWORD_HASH = exports.sha256 = void 0;
exports.safeEqualHex = safeEqualHex;
exports.hashPassword = hashPassword;
exports.hashPasswordAsync = hashPasswordAsync;
exports.verifyPassword = verifyPassword;
exports.verifyPasswordAsync = verifyPasswordAsync;
exports.parseCookie = parseCookie;
exports.generateApiKey = generateApiKey;
const crypto_1 = require("crypto");
const util_1 = require("util");
const scryptAsync = (0, util_1.promisify)(crypto_1.scrypt);
const sha256 = (value) => (0, crypto_1.createHash)('sha256').update(value).digest('hex');
exports.sha256 = sha256;
function safeEqualHex(a, b) {
    if (a.length !== b.length)
        return false;
    try {
        return (0, crypto_1.timingSafeEqual)(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
    }
    catch {
        return false;
    }
}
function hashPassword(password) {
    const salt = (0, crypto_1.randomBytes)(16);
    const derived = (0, crypto_1.scryptSync)(password, salt, 64);
    return `scrypt$${salt.toString('hex')}$${derived.toString('hex')}`;
}
async function hashPasswordAsync(password) {
    const salt = (0, crypto_1.randomBytes)(16);
    const derived = (await scryptAsync(password, salt, 64));
    return `scrypt$${salt.toString('hex')}$${derived.toString('hex')}`;
}
function verifyPassword(password, encoded) {
    const [algorithm, saltHex, hashHex] = encoded.split('$');
    if (algorithm !== 'scrypt' || !saltHex || !hashHex)
        return false;
    try {
        const expected = Buffer.from(hashHex, 'hex');
        const actual = (0, crypto_1.scryptSync)(password, Buffer.from(saltHex, 'hex'), expected.length);
        return (expected.length === actual.length && (0, crypto_1.timingSafeEqual)(expected, actual));
    }
    catch {
        return false;
    }
}
async function verifyPasswordAsync(password, encoded) {
    const [algorithm, saltHex, hashHex] = encoded.split('$');
    if (algorithm !== 'scrypt' || !saltHex || !hashHex)
        return false;
    try {
        const expected = Buffer.from(hashHex, 'hex');
        const actual = (await scryptAsync(password, Buffer.from(saltHex, 'hex'), expected.length));
        return (expected.length === actual.length && (0, crypto_1.timingSafeEqual)(expected, actual));
    }
    catch {
        return false;
    }
}
exports.DUMMY_PASSWORD_HASH = hashPassword('invalid-login-padding');
function parseCookie(cookieHeader, name) {
    const pair = (cookieHeader ?? '')
        .split(';')
        .map((v) => v.trim())
        .find((v) => v.startsWith(`${name}=`));
    if (!pair)
        return undefined;
    try {
        return decodeURIComponent(pair.slice(name.length + 1));
    }
    catch {
        return undefined;
    }
}
function generateApiKey() {
    const secret = (0, crypto_1.randomBytes)(32).toString('base64url');
    const prefix = (0, crypto_1.randomBytes)(6).toString('hex');
    const plaintext = `iqm_${prefix}_${secret}`;
    return { plaintext, prefix, hash: (0, exports.sha256)(plaintext) };
}
//# sourceMappingURL=auth.crypto.js.map