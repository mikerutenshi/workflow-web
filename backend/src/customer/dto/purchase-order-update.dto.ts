import { InputType, PartialType } from '@nestjs/graphql';
import { PurchaseOrderCreateDto } from './purchase-order-create.dto';

// Omitted fields stay. Given items replace the order's lines: lines are
// matched by product, so a kept line keeps its price and its work orders.
@InputType()
export class PurchaseOrderUpdateDto extends PartialType(
  PurchaseOrderCreateDto,
) {}
