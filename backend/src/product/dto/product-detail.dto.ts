import { MaterialToProduct } from '@/models/material-to-product.model';
import { Field, Int, ObjectType } from '@nestjs/graphql';
import { ProductDto } from './product.dto';

// ProductDto plus its materials (one per BOM line of its group). Kept separate
// because ProductDto is also embedded in inventory results, which don't load
// the BOM.
@ObjectType()
export class ProductDetailDto extends ProductDto {
  @Field(() => [MaterialToProduct])
  materials: MaterialToProduct[];

  // BOM lines of the shoe's group, and how many of them have a material chosen.
  @Field(() => Int)
  materialsRequired: number;
  @Field(() => Int)
  materialsFilled: number;
}
