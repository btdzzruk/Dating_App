import { Module } from '@nestjs/common';
import { ChatModule } from '../chat/chat.module.js';
import { UsersModule } from '../users/users.module.js';
import { AdminGuard } from '../verification/admin.guard.js';
import { ModerationController } from './moderation.controller.js';
import { ModerationService } from './moderation.service.js';

@Module({
  imports: [ChatModule, UsersModule],
  controllers: [ModerationController],
  providers: [ModerationService, AdminGuard],
})
export class ModerationModule {}
