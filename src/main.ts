import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule, ObserveInstrument } from './app.module';
import { configureApp } from './app.setup';
import { warnIfStaleTzdata } from './config/tzdata-guard';
import { logIgnoredLegacyEnv } from './config/legacy-env';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    instrument: ObserveInstrument,
  });

  // IQAMA_RULES / IQAMA_RULES_CUTOVER were removed; ignore them but say so once.
  logIgnoredLegacyEnv();

  // Log loudly if this Node build has old timezone data (B.C. is UTC-7 all year).
  warnIfStaleTzdata(
    app.get(ConfigService).get<string>('app.masjidTimezone') ?? '',
  );

  // Proxy trust, helmet, no-store, CORS and validation (see app.setup.ts).
  configureApp(app);

  await app.listen(process.env.PORT ?? 3000);
}
void bootstrap();
