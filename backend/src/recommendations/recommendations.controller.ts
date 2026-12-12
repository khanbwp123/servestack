import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import { RecommendationsService } from './recommendations.service';
import { OptionalJwtAuthGuard } from '../common/guards/optional-jwt-auth.guard';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('Recommendations (Personalized & BERT)')
@Controller('recommendations')
export class RecommendationsController {
  constructor(
    private readonly recommendationsService: RecommendationsService,
  ) {}

  @Get()
  @ApiBearerAuth()
  @UseGuards(OptionalJwtAuthGuard)
  @ApiQuery({ name: 'limit', required: false, type: Number })
  getRecommendations(
    @CurrentUser() user?: AuthUser,
    @Query('limit') limit?: string,
  ) {
    const parsedLimit = limit ? Math.min(20, Math.max(1, parseInt(limit, 10))) : 6;
    return this.recommendationsService.getPersonalized(user?.id, parsedLimit);
  }
}
