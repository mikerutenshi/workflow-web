import { Field, InputType } from '@nestjs/graphql';
import { Type } from 'class-transformer';
import { ArrayNotEmpty, IsDate, ValidateNested } from 'class-validator';
import { SaleItemCreateDto } from './sale-item-create.dto';

// The actor is taken from the authenticated context, never from the payload,
// so a client cannot claim to have acted as someone else.
@InputType()
export class SaleCreateDto {
  // No saleNo: the server assigns it on save (see SaleService.createSale).
  @Field(() => Date)
  @IsDate()
  date!: Date;

  @Field(() => [SaleItemCreateDto])
  @Type(() => SaleItemCreateDto)
  @ValidateNested({ each: true })
  @ArrayNotEmpty()
  saleItems!: SaleItemCreateDto[];
}
