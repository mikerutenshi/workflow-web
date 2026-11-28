import { MaterialUnit } from '@/generated/prisma/client';
import { Field, ID, InputType, Int } from '@nestjs/graphql';
import { Transform } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

@InputType()
export class MaterialCreateDto {
  // Unique. Trimmed so " K.Mill Black" and "K.Mill Black" count as the same.
  @Field()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  name: string;

  @Field(() => MaterialUnit)
  @IsEnum(MaterialUnit)
  unit: MaterialUnit;

  // Optional: materials imported from the old system have no price yet.
  @Field(() => Int, { nullable: true })
  @IsOptional()
  @IsInt()
  @Min(0)
  pricePerUnit?: number | null;

  // Bought and used per shoe size; requires the PAIR unit (checked in the service).
  @Field()
  @IsBoolean()
  isPerSize: boolean;

  // Parts it is used for (at least one). Replaces the whole list on update.
  @Field(() => [ID])
  @Transform(({ value }) =>
    Array.isArray(value) ? value.map((v) => parseInt(v, 10)) : value,
  )
  @IsArray()
  @ArrayNotEmpty()
  @IsInt({ each: true })
  @Min(1, { each: true })
  partIds: number[];
}
