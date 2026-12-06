"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const child_process_1 = require("child_process");
const fs_1 = require("fs");
const path_1 = require("path");
const rootDir = process.cwd();
const distPrismaDir = (0, path_1.join)(rootDir, 'dist', 'prisma');
if (!(0, fs_1.existsSync)((0, path_1.join)(distPrismaDir, 'seed-adhan-config.js'))) {
    (0, child_process_1.execFileSync)((0, path_1.join)(rootDir, 'node_modules', '.bin', 'tsc'), ['-p', 'tsconfig.build.json'], { cwd: rootDir, stdio: 'inherit' });
}
for (const script of ['seed-adhan-config.js', 'seed-iqama-rules.js']) {
    (0, child_process_1.execFileSync)(process.execPath, [(0, path_1.join)(distPrismaDir, script)], {
        cwd: rootDir,
        stdio: 'inherit',
    });
}
//# sourceMappingURL=seed.js.map