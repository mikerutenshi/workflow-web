import { MaterialUnit } from '@/generated/prisma/client';
import { Field, ID, Int, ObjectType } from '@nestjs/graphql';
import { Part } from './part.model';

@ObjectType()
export class Material {
  @Field(() => ID)
  id: number;
  // Unique; identifies the material.
  @Field()
  name: string;
  // How it is measured: area, length, count, weight, volume or a package unit.
  @Field(() => MaterialUnit)
  unit: MaterialUnit;
  // Rupiah per one `unit`; null = not set yet.
  @Field(() => Int, { nullable: true })
  pricePerUnit: number | null;
  // Bought, stocked and used per shoe size (outsole, heel, last); always PAIR.
  @Field()
  isPerSize: boolean;
  // Parts it is used for; filters the material dropdowns.
  @Field(() => [Part])
  parts: Part[];
}
