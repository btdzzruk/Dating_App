import { Module } from '@nestjs/common';
import { ChatModule } from '../chat/chat.module.js';
import { AdminController } from './admin.controller.js';
import { AdminGuard } from './admin.guard.js';
import { VerificationController } from './verification.controller.js';
import { VerificationService } from './verification.service.js';

@Module({
  imports: [ChatModule],
  controllers: [VerificationController, AdminController],
  providers: [VerificationService, AdminGuard],
})
export class VerificationModule {}
