import { LaborCost } from '@/models/labor-cost.model';
import { ProductCategory } from '@/models/product-category.model ';
import { ProductGroup } from '@/models/product-group.model';
import { Field, ObjectType } from '@nestjs/graphql';
import { CuttingPartToProductGroup } from '@/models/cutting-part-to-product-group.model';
import { SizedPartToProductGroup } from '@/models/sized-part-to-product-group.model';
import { ProductWithColors } from '../../models/product-with-colors.model';

@ObjectType()
export class ProductGroupGetDto extends ProductGroup {
  @Field(() => ProductCategory)
  productCategory: ProductCategory;

  @Field(() => [CuttingPartToProductGroup])
  cuttingParts: CuttingPartToProductGroup[];

  @Field(() => [SizedPartToProductGroup])
  sizedParts: SizedPartToProductGroup[];
}
