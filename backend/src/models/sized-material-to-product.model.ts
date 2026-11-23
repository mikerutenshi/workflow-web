import { Field, ID, Int, ObjectType } from '@nestjs/graphql';
import { SizedMaterial } from './sized-material.model';

// Which sized material a product uses for one sized BOM line
// (productGroupId, partId, order) of its group.
@ObjectType()
export class SizedMaterialToProduct {
  @Field(() => ID)
  productId: number;
  @Field(() => ID)
  productGroupId: number;
  @Field(() => ID)
  partId: number;
  @Field(() => Int)
  order: number;
  @Field(() => ID)
  sizedMaterialId: number;
  @Field(() => SizedMaterial)
  sizedMaterial: SizedMaterial;
}
