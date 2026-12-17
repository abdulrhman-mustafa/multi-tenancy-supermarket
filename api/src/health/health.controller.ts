import { Controller, Get } from '@nestjs/common';
import {
  HealthCheck,
  HealthCheckService,
  PrismaHealthIndicator,
} from '@nestjs/terminus';
import { PrismaService } from '../prisma/prisma.service.js';
import { Public } from '../auth/decorators/public.decorator.js';

@Controller()
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly prismaHealth: PrismaHealthIndicator,
    private readonly prisma: PrismaService,
  ) {}

  // Liveness: "is the process alive?" No dependencies on purpose:
  // if the database is down, restarting the app would not fix it.
  @Public()
  @Get('health')
  live() {
    return { status: 'ok' };
  }

  // Readiness: "can the app serve real requests?" Checks the database.
  // 503 when a check fails. 3s timeout because a free Neon database
  // can take a moment to wake up from scale-to-zero.
  @Public()
  @Get('ready')
  @HealthCheck()
  ready() {
    return this.health.check([
      () =>
        this.prismaHealth.pingCheck('database', this.prisma).withTimeout(3000),
    ]);
  }
}
