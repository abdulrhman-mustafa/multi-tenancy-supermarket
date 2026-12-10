import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';
import type { Env } from '../config/env.validation.js';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor(config: ConfigService<Env, true>) {
    const adapter = new PrismaPg({
      connectionString: config.get('DATABASE_URL', { infer: true }),
    });
    super({ adapter });
  }

  // Run a real query at startup so a wrong DATABASE_URL, bad credentials
  // or a stopped database fail immediately, not on the first request.
  // ($connect() alone is not enough: with a driver adapter the pool
  // only opens a connection on the first query.)
  async onModuleInit() {
    await this.$queryRaw`SELECT 1`;
  }

  // Close the connection pool when the app shuts down.
  async onModuleDestroy() {
    await this.$disconnect();
  }
}
