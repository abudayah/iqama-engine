"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DUMMY_PASSWORD_HASH = exports.sha256 = void 0;
exports.hashPassword = hashPassword;
exports.verifyPassword = verifyPassword;
exports.parseCookie = parseCookie;
exports.generateApiKey = generateApiKey;
const crypto_1 = require("crypto");
const sha256 = (value) => (0, crypto_1.createHash)('sha256').update(value).digest('hex');
exports.sha256 = sha256;
function hashPassword(password) {
    const salt = (0, crypto_1.randomBytes)(16);
    const derived = (0, crypto_1.scryptSync)(password, salt, 64);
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