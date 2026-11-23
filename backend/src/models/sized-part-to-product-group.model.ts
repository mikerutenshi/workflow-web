import { Field, ID, Int, ObjectType } from '@nestjs/graphql';
import { Part } from './part.model';

// A sized BOM line: one pair of the product group uses one pair of this part,
// in the pair's own size.
@ObjectType()
export class SizedPartToProductGroup {
  @Field(() => ID)
  productGroupId: number;
  @Field(() => ID)
  partId: number;
  @Field(() => Int)
  order: number;
  @Field(() => Part)
  part: Part;
}
