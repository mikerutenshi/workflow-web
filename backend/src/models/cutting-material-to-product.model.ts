import { Field, ID, Int, ObjectType } from '@nestjs/graphql';
import { CuttingMaterial } from './cutting-material.model';

// Which cutting material a product uses for one BOM line
// (productGroupId, partId, order) of its group.
@ObjectType()
export class CuttingMaterialToProduct {
  @Field(() => ID)
  productId: number;
  @Field(() => ID)
  productGroupId: number;
  @Field(() => ID)
  partId: number;
  @Field(() => Int)
  order: number;
  @Field(() => ID)
  cuttingMaterialId: number;
  @Field(() => CuttingMaterial)
  cuttingMaterial: CuttingMaterial;
}
