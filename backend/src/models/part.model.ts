import { PartKind } from '@/generated/prisma/client';
import { Field, ID, Int, ObjectType } from '@nestjs/graphql';

@ObjectType()
export class Part {
  @Field(() => ID)
  id: number;
  @Field()
  name: string;
  @Field(() => Int)
  order: number;
  // Only filters dropdowns; null = the part can be cut or bought per size.
  @Field(() => PartKind, { nullable: true })
  defaultKind: PartKind | null;
}
