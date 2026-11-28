import { Field, ID, Int, ObjectType } from '@nestjs/graphql';

@ObjectType()
export class Part {
  @Field(() => ID)
  id: number;
  @Field()
  name: string;
  @Field(() => Int)
  order: number;
  // May a shoe group list this part more than once? Otherwise one line.
  @Field()
  isRepeatable: boolean;
}
