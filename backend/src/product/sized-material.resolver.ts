import { AuthGuard } from '@/guards/auth.guard';
import { RoleGuard } from '@/guards/role.guard';
import { Roles } from '@/guards/roles.decorator';
import { SizedMaterial } from '@/models/sized-material.model';
import { Role } from '@/models/role.enum';
import { ParseIntPipe, UseGuards } from '@nestjs/common';
import { Args, ID, Mutation, Query, Resolver } from '@nestjs/graphql';
import { SizedMaterialService } from './sized-material.service';
import { SizedMaterialCreateDto } from './dto/sized-material-create.dto';

@Resolver(() => SizedMaterial)
export class SizedMaterialResolver {
  constructor(private sizedMaterialService: SizedMaterialService) {}

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(Role.Planner)
  @Mutation(() => SizedMaterial)
  createSizedMaterial(
    @Args('data') data: SizedMaterialCreateDto,
  ): Promise<SizedMaterial> {
    return this.sizedMaterialService.createSizedMaterial(data);
  }

  @UseGuards(AuthGuard)
  @Query(() => [SizedMaterial])
  getSizedMaterials(): Promise<SizedMaterial[]> {
    return this.sizedMaterialService.getSizedMaterials();
  }

  @UseGuards(AuthGuard)
  @Query(() => SizedMaterial)
  getSizedMaterial(
    @Args('id', { type: () => ID }, ParseIntPipe) id: number,
  ): Promise<SizedMaterial> {
    return this.sizedMaterialService.getSizedMaterial(id);
  }

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(Role.Planner)
  @Mutation(() => SizedMaterial)
  updateSizedMaterial(
    @Args('id', { type: () => ID }, ParseIntPipe) id: number,
    @Args('data') data: SizedMaterialCreateDto,
  ): Promise<SizedMaterial> {
    return this.sizedMaterialService.updateSizedMaterial(id, data);
  }

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(Role.Planner)
  @Mutation(() => Boolean)
  deleteSizedMaterial(
    @Args('id', { type: () => ID }, ParseIntPipe) id: number,
  ): Promise<boolean> {
    return this.sizedMaterialService.deleteSizedMaterial(id);
  }
}
