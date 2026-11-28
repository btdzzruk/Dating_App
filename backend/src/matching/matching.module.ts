import { Module } from '@nestjs/common';
import { ChatModule } from '../chat/chat.module.js';
import { MatchingController } from './matching.controller.js';
import { MatchingService } from './matching.service.js';

@Module({
  imports: [ChatModule],
  controllers: [MatchingController],
  providers: [MatchingService],
})
export class MatchingModule {}
