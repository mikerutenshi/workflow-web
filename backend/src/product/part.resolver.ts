import { AuthGuard } from '@/guards/auth.guard';
import { RoleGuard } from '@/guards/role.guard';
import { Roles } from '@/guards/roles.decorator';
import { Part } from '@/models/part.model';
import { Role } from '@/models/role.enum';
import { ParseIntPipe, UseGuards } from '@nestjs/common';
import { Args, ID, Mutation, Query, Resolver } from '@nestjs/graphql';
import { PartService } from './part.service';
import { PartCreateDto } from './dto/part-create.dto';

@Resolver(() => Part)
export class PartResolver {
  constructor(private partService: PartService) {}

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(Role.Planner)
  @Mutation(() => Part)
  createPart(@Args('data') data: PartCreateDto): Promise<Part> {
    return this.partService.createPart(data);
  }

  @UseGuards(AuthGuard)
  @Query(() => [Part])
  getParts(): Promise<Part[]> {
    return this.partService.getParts();
  }

  @UseGuards(AuthGuard)
  @Query(() => Part)
  getPart(
    @Args('id', { type: () => ID }, ParseIntPipe) id: number,
  ): Promise<Part> {
    return this.partService.getPart(id);
  }

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(Role.Planner)
  @Mutation(() => Part)
  updatePart(
    @Args('id', { type: () => ID }, ParseIntPipe) id: number,
    @Args('data') data: PartCreateDto,
  ): Promise<Part> {
    return this.partService.updatePart(id, data);
  }

  @UseGuards(AuthGuard, RoleGuard)
  @Roles(Role.Planner)
  @Mutation(() => Boolean)
  deletePart(
    @Args('id', { type: () => ID }, ParseIntPipe) id: number,
  ): Promise<boolean> {
    return this.partService.deletePart(id);
  }
}
