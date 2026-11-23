import { Module } from '@nestjs/common';
import { ProductResolver } from './product.resolver';
import { ProductCategoryResolver } from './product-category.resolver';
import { ProductGroupResolver } from './product-group.resolver';
import { LaborCostResolver } from './labor-cost.resolver';
import { ProductService } from './product.service';
import { ProductCategoryService } from './product-category.service';
import { ProductGroupService } from './product-group.service';
import { LaborCostService } from './labor-cost.service';
import { ColorResolver } from './color.resolver';
import { ColorService } from './color.service';
import { CuttingMaterialResolver } from './cutting-material.resolver';
import { CuttingMaterialService } from './cutting-material.service';
import { PartResolver } from './part.resolver';
import { PartService } from './part.service';
import { SizedMaterialResolver } from './sized-material.resolver';
import { SizedMaterialService } from './sized-material.service';
import { PrismaModule } from '@/prisma/prisma.module';
import { FileModule } from '@/file/file.module';

@Module({
  providers: [
    ColorResolver,
    ColorService,
    CuttingMaterialResolver,
    CuttingMaterialService,
    PartResolver,
    PartService,
    SizedMaterialResolver,
    SizedMaterialService,
    ProductResolver,
    ProductService,
    ProductCategoryResolver,
    ProductCategoryService,
    ProductGroupResolver,
    ProductGroupService,
    LaborCostResolver,
    LaborCostService,
  ],
  imports: [PrismaModule, FileModule],
})
export class ProductModule {}
