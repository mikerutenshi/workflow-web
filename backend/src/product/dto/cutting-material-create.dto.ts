import { AreaUnit } from '@/generated/prisma/client';
import { Field, InputType, Int } from '@nestjs/graphql';
import { Transform } from 'class-transformer';
import { IsEnum, IsInt, IsNotEmpty, IsString, Min } from 'class-validator';

@InputType()
export class CuttingMaterialCreateDto {
  @Field()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  code: string;

  @Field()
  @IsString()
  @IsNotEmpty()
  name: string;

  @Field(() => Int)
  @IsInt()
  @Min(0)
  pricePerUnit: number;

  @Field(() => AreaUnit)
  @IsEnum(AreaUnit)
  areaUnit: AreaUnit;
}
