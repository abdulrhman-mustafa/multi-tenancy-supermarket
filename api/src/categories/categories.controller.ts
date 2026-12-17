import { Controller, Get, Req } from '@nestjs/common';
import { CategoriesService } from './categories.service.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import type { AuthenticatedRequest } from '../auth/auth-types.js';

@Controller('categories')
export class CategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}
  // known roles to permission this
  @Roles('OWNER', 'STAFF')
  @Get()
  findAll(@Req() req: AuthenticatedRequest) {
    // fetch store id
    const storeId = req.user.storeId;
    return this.categoriesService.findAll(storeId);
  }
}
