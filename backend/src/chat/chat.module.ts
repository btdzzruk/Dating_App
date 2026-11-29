import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module.js';
import { ChatController } from './chat.controller.js';
import { ChatGateway } from './chat.gateway.js';
import { ChatService } from './chat.service.js';
import { PresenceService } from './presence.service.js';
import { SafetyController } from './safety.controller.js';

@Module({
  imports: [UsersModule],
  controllers: [ChatController, SafetyController],
  providers: [ChatService, PresenceService, ChatGateway],
  exports: [ChatGateway],
})
export class ChatModule {}
