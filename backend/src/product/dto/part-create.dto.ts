import { PartKind } from '@/generated/prisma/client';
import { Field, InputType, Int } from '@nestjs/graphql';
import {
  IsEnum,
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

  @Field(() => Int)
  @IsInt()
  @Min(0)
  order: number;

  @Field(() => PartKind, { nullable: true })
  @IsOptional()
  @IsEnum(PartKind)
  defaultKind?: PartKind | null;
}
