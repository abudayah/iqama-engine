import { Logger, ValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import {
  isUnsafeTrustProxy,
  parseTrustProxy,
  UNSAFE_TRUST_PROXY_WARNING,
} from './config/trust-proxy';

/**
 * HTTP-level setup shared by main.ts and the tests: proxy trust, security
 * headers, no-store caching, CORS and request validation.
 */
export function configureApp(app: NestExpressApplication): void {
  // Behind a reverse proxy, req.ip (used by the rate limiter) is the proxy's
  // address unless trust proxy is set. Off by default: set TRUST_PROXY.
  const trustProxy = parseTrustProxy(process.env.TRUST_PROXY);
  if (isUnsafeTrustProxy(trustProxy)) {
    new Logger('TrustProxy').warn(UNSAFE_TRUST_PROXY_WARNING);
  }
  app.set('trust proxy', trustProxy);

  // Security headers. This API serves JSON to other origins (display screens, the
  // admin UI), so Cross-Origin-Resource-Policy is relaxed; CORS itself is below.
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));

  // Disable nginx/proxy caching for all API responses
  app.use(
    (
      _req: unknown,
      res: { setHeader: (k: string, v: string) => void },
      next: () => void,
    ) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      next();
    },
  );

  // CORS — driven by CORS_ORIGIN env variable.
  // Accepts a comma-separated list of allowed origins, or '*' for open access.
  // Example: CORS_ORIGIN=http://localhost:5173,https://prayers.example.com
  const rawOrigin = process.env.CORS_ORIGIN ?? '';
  if (rawOrigin) {
    const origins = rawOrigin
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean);

    app.enableCors({
      origin:
        origins.length === 1 && origins[0] === '*'
          ? (() => {
              throw new Error(
                'CORS_ORIGIN cannot be * when cookie-based admin sessions are enabled',
              );
            })()
          : origins,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: [
        'Content-Type',
        'Authorization',
        'Accept',
        'x-api-key',
        'x-csrf-token',
        'x-masjid-id',
        'mcp-session-id',
        'mcp-protocol-version',
        'Cache-Control',
      ],
      credentials: true,
    });
  }

  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: false,
    }),
  );
}
