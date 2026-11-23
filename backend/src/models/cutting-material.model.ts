import { AreaUnit } from '@/generated/prisma/client';
import { Field, ID, Int, ObjectType } from '@nestjs/graphql';

@ObjectType()
export class CuttingMaterial {
  @Field(() => ID)
  id: number;
  @Field()
  code: string;
  @Field()
  name: string;
  // Rupiah per one `areaUnit`.
  @Field(() => Int)
  pricePerUnit: number;
  @Field(() => AreaUnit)
  areaUnit: AreaUnit;
}
