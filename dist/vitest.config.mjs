import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';
export default defineConfig({
    test: {
        globals: true,
        environment: 'node',
        include: ['src/**/*.spec.ts'],
        coverage: {
            provider: 'v8',
            reportsDirectory: './coverage',
            include: ['src/**/*.ts'],
            exclude: [
                'src/**/*.spec.ts',
                'src/**/*.module.ts',
                'src/main.ts',
                'src/**/*.interface.ts',
                'src/**/*.dto.ts',
                'src/adhan-config/adhan-config.service.ts',
                'src/adhan-config/adhan-config.controller.ts',
            ],
            thresholds: {
                branches: 70,
                functions: 78,
                lines: 80,
                statements: 80,
            },
        },
    },
    plugins: [
        swc.vite({
            module: { type: 'es6' },
        }),
    ],
});
//# sourceMappingURL=vitest.config.mjs.map