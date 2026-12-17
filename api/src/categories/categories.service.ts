import { Injectable } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service.js';
import { AddCategoryDto } from './dto/add-category.dto.js';

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(storeId: string) {
    return this.prisma.category.findMany({
      where: { store_id: storeId },
      orderBy: [{ sort_order: 'asc' }, { name: 'asc' }],
    });
  }

  async addCategory(storeId: string, dto: AddCategoryDto) {
    return this.prisma.category.create({
      data: {
        store_id: storeId,
        name: dto.name,
      },
    });
  }
}
