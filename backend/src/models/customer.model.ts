import { Field, ObjectType } from '@nestjs/graphql';
import { BaseModel } from './base.model';

@ObjectType()
export class Customer extends BaseModel {
  @Field()
  name!: string;
  @Field(() => String, { nullable: true })
  address!: string | null;
  // A Cities enum value.
  @Field(() => String, { nullable: true })
  city!: string | null;
  // Below city level (Gombong, Cipanas...).
  @Field(() => String, { nullable: true })
  town!: string | null;
  @Field(() => String, { nullable: true })
  phone!: string | null;
  @Field(() => String, { nullable: true })
  note!: string | null;
  @Field()
  archived!: boolean;
}
