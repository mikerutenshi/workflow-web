import { AuthGuard } from '@/guards/auth.guard';
import { RoleGuard } from '@/guards/role.guard';
import { Roles } from '@/guards/roles.decorator';
import { CuttingMaterial } from '@/models/cutting-material.model';
import { Role } from '@/models/role.enum';
import { ParseIntPipe, UseGuards } from '@nestjs/common';
import { Args, ID, Mutation, Query, Resolver } from '@nestjs/graphql';
import { CuttingMaterialService } from './cutting-material.service';
import { CuttingMaterialCreateDto } from './dto/cutting-material-create.dto';

@Resolver(() => CuttingMaterial)
export class CuttingMaterialResolver {
  constructor(private cuttingMaterialService: CuttingMaterialService) {}

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(Role.Planner)
  @Mutation(() => CuttingMaterial)
  createCuttingMaterial(
    @Args('data') data: CuttingMaterialCreateDto,
  ): Promise<CuttingMaterial> {
    return this.cuttingMaterialService.createCuttingMaterial(data);
  }

  @UseGuards(AuthGuard)
  @Query(() => [CuttingMaterial])
  getCuttingMaterials(): Promise<CuttingMaterial[]> {
    return this.cuttingMaterialService.getCuttingMaterials();
  }

  @UseGuards(AuthGuard)
  @Query(() => CuttingMaterial)
  getCuttingMaterial(
    @Args('id', { type: () => ID }, ParseIntPipe) id: number,
  ): Promise<CuttingMaterial> {
    return this.cuttingMaterialService.getCuttingMaterial(id);
  }

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(Role.Planner)
  @Mutation(() => CuttingMaterial)
  updateCuttingMaterial(
    @Args('id', { type: () => ID }, ParseIntPipe) id: number,
    @Args('data') data: CuttingMaterialCreateDto,
  ): Promise<CuttingMaterial> {
    return this.cuttingMaterialService.updateCuttingMaterial(id, data);
  }

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(Role.Planner)
  @Mutation(() => Boolean)
  deleteCuttingMaterial(
    @Args('id', { type: () => ID }, ParseIntPipe) id: number,
  ): Promise<boolean> {
    return this.cuttingMaterialService.deleteCuttingMaterial(id);
  }
}
