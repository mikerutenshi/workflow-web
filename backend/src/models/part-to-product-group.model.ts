import { MaterialUnit } from '@/generated/prisma/client';
import { Field, ID, Int, ObjectType } from '@nestjs/graphql';
import { Part } from './part.model';

// A BOM line: one pair of the product group uses `quantity` `unit` of this part.
@ObjectType()
export class PartToProductGroup {
  @Field(() => ID)
  productGroupId: number;
  @Field(() => ID)
  partId: number;
  @Field(() => Int)
  order: number;
  // Decimal(10,2), sent as a string to keep exact precision.
  @Field()
  quantity: string;
  @Field(() => MaterialUnit)
  unit: MaterialUnit;
  @Field(() => Part)
  part: Part;
}
