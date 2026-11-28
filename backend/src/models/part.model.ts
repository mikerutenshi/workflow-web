import { Field, ID, Int, ObjectType } from '@nestjs/graphql';

@ObjectType()
export class Part {
  @Field(() => ID)
  id: number;
  @Field()
  name: string;
  @Field(() => Int)
  order: number;
}
