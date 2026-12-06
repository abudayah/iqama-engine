/**
 * seed.ts — entry point for `prisma db seed` (see prisma.config.ts).
 * Runs each idempotent seed script one after the other using Node 22 + compiled dist/.
 * (Prisma does not run a shell, so `a && b` cannot be used in the config.)
 */
import { execFileSync } from 'child_process';
import { existsSync } from 'fs';
import { join } from 'path';

const rootDir = process.cwd();
const distPrismaDir = join(rootDir, 'dist', 'prisma');

if (!existsSync(join(distPrismaDir, 'seed-adhan-config.js'))) {
  execFileSync(
    join(rootDir, 'node_modules', '.bin', 'tsc'),
    ['-p', 'tsconfig.build.json'],
    { cwd: rootDir, stdio: 'inherit' },
  );
}

for (const script of ['seed-adhan-config.js', 'seed-iqama-rules.js']) {
  execFileSync(process.execPath, [join(distPrismaDir, script)], {
    cwd: rootDir,
    stdio: 'inherit',
  });
}
