import { ProductCategory } from '@/models/product-category.model ';
import { ProductGroup } from '@/models/product-group.model';
import { PartToProductGroup } from '@/models/part-to-product-group.model';
import { Field, ObjectType } from '@nestjs/graphql';

@ObjectType()
export class ProductGroupGetDto extends ProductGroup {
  @Field(() => ProductCategory)
  productCategory: ProductCategory;

  // Bill of materials: what one pair of this model uses, per part.
  @Field(() => [PartToProductGroup])
  bomLines: PartToProductGroup[];
}
