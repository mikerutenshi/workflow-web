import { Field, InputType, PartialType } from '@nestjs/graphql';
import { IsBoolean, IsOptional } from 'class-validator';
import { CustomerCreateDto } from './customer-create.dto';

// Omitted fields stay as they are.
@InputType()
export class CustomerUpdateDto extends PartialType(CustomerCreateDto) {
  // Archived customers are hidden from pickers; their orders stay.
  @Field(() => Boolean, { nullable: true })
  @IsOptional()
  @IsBoolean()
  archived?: boolean;
}
