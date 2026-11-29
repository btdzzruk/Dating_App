import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { ChatModule } from '../chat/chat.module.js';
import { MatchingController } from './matching.controller.js';
import { MatchingService } from './matching.service.js';
import { SWIPE_THROTTLE } from './swipe-throttler.guard.js';

@Module({
  imports: [ChatModule, ThrottlerModule.forRoot(SWIPE_THROTTLE)],
  controllers: [MatchingController],
  providers: [MatchingService],
})
export class MatchingModule {}
