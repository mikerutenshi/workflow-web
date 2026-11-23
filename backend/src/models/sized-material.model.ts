import { Field, ID, Int, ObjectType } from '@nestjs/graphql';
import { Size } from './size.model';

@ObjectType()
export class SizedMaterial {
  @Field(() => ID)
  id: number;
  @Field()
  code: string;
  @Field()
  name: string;
  // Rupiah per pair, the same for every size.
  @Field(() => Int)
  pricePerPair: number;
  // Sizes this material is available in, flattened from SizeToSizedMaterial.
  @Field(() => [Size])
  sizes: Size[];
}
