import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';
import type { Env } from '../config/env.validation.js';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor(config: ConfigService<Env, true>) {
    const adapter = new PrismaPg({
      connectionString: config.get('DATABASE_URL', { infer: true }),
    });
    super({ adapter });
  }

  // Connect at startup so a wrong DATABASE_URL or a stopped database
  // fails immediately, not on the first request.
  async onModuleInit() {
    await this.$connect();
  }

  // Close the connection pool when the app shuts down.
  async onModuleDestroy() {
    await this.$disconnect();
  }
}
