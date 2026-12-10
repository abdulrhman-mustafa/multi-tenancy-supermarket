import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module.js';
import type { Env } from './config/env.validation.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // On SIGTERM (sent by Render on every deploy/restart) run onModuleDestroy
  // hooks, so PrismaService closes its connection pool cleanly.
  app.enableShutdownHooks();

  const config = app.get(ConfigService<Env, true>);
  // 0.0.0.0: accept connections from outside the container, not only localhost.
  await app.listen(config.get('PORT', { infer: true }), '0.0.0.0');
}
await bootstrap();
