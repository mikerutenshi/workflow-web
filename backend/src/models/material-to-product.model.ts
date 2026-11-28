import { Field, ID, Int, ObjectType } from '@nestjs/graphql';
import { Material } from './material.model';

// Which material a product uses for one BOM line (productGroupId, partId,
// order) of its group.
@ObjectType()
export class MaterialToProduct {
  @Field(() => ID)
  productId: number;
  @Field(() => ID)
  productGroupId: number;
  @Field(() => ID)
  partId: number;
  @Field(() => Int)
  order: number;
  @Field(() => ID)
  materialId: number;
  @Field(() => Material)
  material: Material;
}
