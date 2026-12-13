import { PoStatus } from '@/generated/prisma/client';
import { AuthGuard } from '@/guards/auth.guard';
import { CurrentUser } from '@/guards/current-user.decorator';
import { RoleGuard } from '@/guards/role.guard';
import { Roles } from '@/guards/roles.decorator';
import { PurchaseOrderLinePrice } from '@/models/purchase-order-line-price.model';
import { PurchaseOrderDetail } from '@/models/purchase-order.model';
import { Role } from '@/models/role.enum';
import { User } from '@/models/user.model';
import { ParseIntPipe, UseGuards } from '@nestjs/common';
import { Args, ID, Mutation, Query, Resolver } from '@nestjs/graphql';
import { PurchaseOrderCreateDto } from './dto/purchase-order-create.dto';
import { PurchaseOrderPricePreviewDto } from './dto/purchase-order-price-preview.dto';
import { PurchaseOrderUpdateDto } from './dto/purchase-order-update.dto';
import { PurchaseOrderService } from './purchase-order.service';

@Resolver(() => PurchaseOrderDetail)
export class PurchaseOrderResolver {
  constructor(private purchaseOrderService: PurchaseOrderService) {}

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(Role.Finance)
  @Mutation(() => PurchaseOrderDetail)
  createPurchaseOrder(
    @Args('data') data: PurchaseOrderCreateDto,
    @CurrentUser() user: User,
  ): Promise<PurchaseOrderDetail> {
    return this.purchaseOrderService.createPurchaseOrder(data, user);
  }

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(Role.Finance)
  @Mutation(() => PurchaseOrderDetail)
  updatePurchaseOrder(
    @Args('id', { type: () => ID }, ParseIntPipe) id: number,
    @Args('data') data: PurchaseOrderUpdateDto,
    @CurrentUser() user: User,
  ): Promise<PurchaseOrderDetail> {
    return this.purchaseOrderService.updatePurchaseOrder(id, data, user);
  }

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(Role.Finance)
  @Mutation(() => PurchaseOrderDetail)
  setPurchaseOrderStatus(
    @Args('id', { type: () => ID }, ParseIntPipe) id: number,
    @Args('status', { type: () => PoStatus }) status: PoStatus,
    @CurrentUser() user: User,
    // Required to close an order before every pair is produced.
    @Args('reason', { type: () => String, nullable: true })
    reason?: string | null,
  ): Promise<PurchaseOrderDetail> {
    return this.purchaseOrderService.setPurchaseOrderStatus(
      id,
      status,
      user,
      reason,
    );
  }

  // Planners read the list to link a work order to an open PO line; the rest
  // of the purchase order area is Finance and up.
  @UseGuards(AuthGuard, RoleGuard)
  @Roles(Role.Planner)
  @Query(() => [PurchaseOrderDetail])
  getPurchaseOrders(
    @Args('customerId', { type: () => ID, nullable: true })
    customerId?: string | null,
    @Args('status', { type: () => PoStatus, nullable: true })
    status?: PoStatus | null,
    @Args('startDate', { type: () => Date, nullable: true })
    startDate?: Date | null,
    @Args('endDate', { type: () => Date, nullable: true })
    endDate?: Date | null,
  ): Promise<PurchaseOrderDetail[]> {
    return this.purchaseOrderService.getPurchaseOrders({
      customerId: customerId != null ? parseInt(customerId, 10) : null,
      status,
      startDate,
      endDate,
    });
  }

  // The next PO number for a date, shown on a new order; the save assigns
  // the real one.
  @UseGuards(AuthGuard, RoleGuard)
  @Roles(Role.Finance)
  @Query(() => String)
  generatePoNo(
    @Args('date', { type: () => Date }) date: Date,
  ): Promise<string> {
    return this.purchaseOrderService.generatePoNo(date);
  }

  // Prices new lines would get, shown before saving.
  @UseGuards(AuthGuard, RoleGuard)
  @Roles(Role.Finance)
  @Query(() => [PurchaseOrderLinePrice])
  previewPurchaseOrderPrices(
    @Args('data') data: PurchaseOrderPricePreviewDto,
  ): Promise<PurchaseOrderLinePrice[]> {
    return this.purchaseOrderService.previewPurchaseOrderPrices(data);
  }

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(Role.Finance)
  @Query(() => PurchaseOrderDetail)
  getPurchaseOrder(
    @Args('id', { type: () => ID }, ParseIntPipe) id: number,
  ): Promise<PurchaseOrderDetail> {
    return this.purchaseOrderService.getPurchaseOrder(id);
  }

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(Role.Finance)
  @Mutation(() => Boolean)
  deletePurchaseOrder(
    @Args('id', { type: () => ID }, ParseIntPipe) id: number,
  ): Promise<boolean> {
    return this.purchaseOrderService.deletePurchaseOrder(id);
  }
}
