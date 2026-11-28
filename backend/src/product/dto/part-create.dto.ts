import { Field, InputType, Int } from '@nestjs/graphql';
import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

@InputType()
export class PartCreateDto {
  @Field()
  @IsString()
  @IsNotEmpty()
  name: string;

  // Position in the list (1 = first). Others shift to make room. Empty: the
  // end for a new part, unchanged for an existing one.
  @Field(() => Int, { nullable: true })
  @IsOptional()
  @IsInt()
  @Min(1)
  order?: number | null;

  // A shoe group may list the part more than once (Upper Combination #1, #2).
  @Field(() => Boolean, { nullable: true })
  @IsOptional()
  @IsBoolean()
  isRepeatable?: boolean | null;
}
