import { AuthGuard } from '@/guards/auth.guard';
import { RoleGuard } from '@/guards/role.guard';
import { Roles } from '@/guards/roles.decorator';
import { Material } from '@/models/material.model';
import { Role } from '@/models/role.enum';
import { ParseIntPipe, UseGuards } from '@nestjs/common';
import { Args, ID, Mutation, Query, Resolver } from '@nestjs/graphql';
import { MaterialCreateDto } from './dto/material-create.dto';
import { MaterialService } from './material.service';

@Resolver(() => Material)
export class MaterialResolver {
  constructor(private materialService: MaterialService) {}

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(Role.Planner)
  @Mutation(() => Material)
  createMaterial(@Args('data') data: MaterialCreateDto): Promise<Material> {
    return this.materialService.createMaterial(data);
  }

  @UseGuards(AuthGuard)
  @Query(() => [Material])
  getMaterials(): Promise<Material[]> {
    return this.materialService.getMaterials();
  }

  @UseGuards(AuthGuard)
  @Query(() => Material)
  getMaterial(
    @Args('id', { type: () => ID }, ParseIntPipe) id: number,
  ): Promise<Material> {
    return this.materialService.getMaterial(id);
  }

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(Role.Planner)
  @Mutation(() => Material)
  updateMaterial(
    @Args('id', { type: () => ID }, ParseIntPipe) id: number,
    @Args('data') data: MaterialCreateDto,
  ): Promise<Material> {
    return this.materialService.updateMaterial(id, data);
  }

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(Role.Planner)
  @Mutation(() => Boolean)
  deleteMaterial(
    @Args('id', { type: () => ID }, ParseIntPipe) id: number,
  ): Promise<boolean> {
    return this.materialService.deleteMaterial(id);
  }
}
