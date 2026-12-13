import { AuthGuard } from '@/guards/auth.guard';
import { CurrentUser } from '@/guards/current-user.decorator';
import { RoleGuard } from '@/guards/role.guard';
import { Roles } from '@/guards/roles.decorator';
import { Role } from '@/models/role.enum';
import { User } from '@/models/user.model';
import { ParseIntPipe, UseGuards } from '@nestjs/common';
import { Args, ID, Mutation, Query, Resolver } from '@nestjs/graphql';
import { CustomerService } from './customer.service';
import { CustomerCreateDto } from './dto/customer-create.dto';
import { CustomerUpdateDto } from './dto/customer-update.dto';
import { CustomerDto } from './dto/customer.dto';

// Customers belong to the purchase order area: Finance and up.
@Resolver(() => CustomerDto)
export class CustomerResolver {
  constructor(private customerService: CustomerService) {}

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(Role.Finance)
  @Mutation(() => CustomerDto)
  createCustomer(
    @Args('data') data: CustomerCreateDto,
    @CurrentUser() user: User,
  ): Promise<CustomerDto> {
    return this.customerService.createCustomer(data, user);
  }

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(Role.Finance)
  @Mutation(() => CustomerDto)
  updateCustomer(
    @Args('id', { type: () => ID }, ParseIntPipe) id: number,
    @Args('data') data: CustomerUpdateDto,
    @CurrentUser() user: User,
  ): Promise<CustomerDto> {
    return this.customerService.updateCustomer(id, data, user);
  }

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(Role.Finance)
  @Query(() => [CustomerDto])
  getCustomers(
    @Args('includeArchived', { type: () => Boolean, defaultValue: false })
    includeArchived: boolean,
  ): Promise<CustomerDto[]> {
    return this.customerService.getCustomers(includeArchived);
  }

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(Role.Finance)
  @Query(() => CustomerDto)
  getCustomer(
    @Args('id', { type: () => ID }, ParseIntPipe) id: number,
  ): Promise<CustomerDto> {
    return this.customerService.getCustomer(id);
  }

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(Role.Finance)
  @Mutation(() => Boolean)
  deleteCustomer(
    @Args('id', { type: () => ID }, ParseIntPipe) id: number,
  ): Promise<boolean> {
    return this.customerService.deleteCustomer(id);
  }
}
