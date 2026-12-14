import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service.js';
import { Roles } from './auth/roles.decorator.js';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Roles('OWNER', 'STAFF')
  @Get()
  getHello(): string {
    return this.appService.getHello();
  }
}
