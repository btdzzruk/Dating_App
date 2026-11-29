import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { AuthGuard, CurrentUser } from '../auth/auth.guard.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { MatchingService } from './matching.service.js';
import { SwipeThrottlerGuard } from './swipe-throttler.guard.js';

const swipeSchema = z.object({
  targetId: z.uuid(),
  type: z.enum(['like', 'pass', 'super']),
});

@Controller()
@UseGuards(AuthGuard)
export class MatchingController {
  constructor(private readonly matching: MatchingService) {}

  @Post('swipes')
  @UseGuards(SwipeThrottlerGuard)
  swipe(@CurrentUser() userId: string, @Body(new ZodPipe(swipeSchema)) body: z.infer<typeof swipeSchema>) {
    return this.matching.swipe(userId, body.targetId, body.type);
  }

  /** Số lượt thích còn lại hôm nay. */
  @Get('swipes/quota')
  quota(@CurrentUser() userId: string) {
    return this.matching.quota(userId);
  }

  @Get('likes')
  likes(@CurrentUser() userId: string, @Query('sort') sort?: string) {
    return this.matching.likesReceived(userId, sort === 'nearby' ? 'nearby' : 'recent');
  }

  @Post('likes/seen')
  seen(@CurrentUser() userId: string) {
    return this.matching.markLikesSeen(userId);
  }
}
