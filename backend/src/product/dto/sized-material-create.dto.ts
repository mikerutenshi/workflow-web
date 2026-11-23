import { Field, ID, InputType, Int } from '@nestjs/graphql';
import { Transform } from 'class-transformer';
import { IsArray, IsInt, IsNotEmpty, IsString, Min } from 'class-validator';

@InputType()
export class SizedMaterialCreateDto {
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
  pricePerPair: number;

  // Sizes the material is available in. Replaces the whole list on update.
  @Field(() => [ID])
  @Transform(({ value }) =>
    Array.isArray(value) ? value.map((v) => parseInt(v, 10)) : value,
  )
  @IsArray()
  @IsInt({ each: true })
  @Min(1, { each: true })
  sizeIds: number[];
}
