"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
require("dotenv/config");
const client_1 = require("@prisma/client");
const adapter_libsql_1 = require("@prisma/adapter-libsql");
const auth_crypto_1 = require("../src/auth/auth.crypto");
async function main() {
    const email = (process.env.PLATFORM_ADMIN_EMAIL ?? process.env.PLATFORM_ADMIN_USERNAME)
        ?.trim()
        .toLowerCase();
    const password = process.env.PLATFORM_ADMIN_PASSWORD;
    const url = process.env.DATABASE_URL;
    if (!email || !password || !url)
        throw new Error('Set PLATFORM_ADMIN_EMAIL, PLATFORM_ADMIN_PASSWORD and DATABASE_URL');
    if (password.length < 11)
        throw new Error('PLATFORM_ADMIN_PASSWORD must be at least 11 characters');
    const prisma = new client_1.PrismaClient({ adapter: new adapter_libsql_1.PrismaLibSql({ url }) });
    try {
        if (await prisma.adminAccount.findUnique({ where: { email } }))
            throw new Error('Administrator already exists; use the password-reset procedure');
        await prisma.adminAccount.create({
            data: {
                email,
                passwordHash: (0, auth_crypto_1.hashPassword)(password),
                role: 'PLATFORM_ADMIN',
            },
        });
        console.log(`Created platform administrator "${email}". Password was not printed or stored in plaintext.`);
    }
    finally {
        await prisma.$disconnect();
    }
}
main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
});
//# sourceMappingURL=bootstrap-platform-admin.js.map