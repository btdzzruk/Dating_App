import { Controller, Get, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from './auth/auth.module.js';
import { AuthService } from './auth/auth.service.js';
import { ChatModule } from './chat/chat.module.js';
import { DatabaseModule } from './database/database.module.js';
import { MatchingModule } from './matching/matching.module.js';
import { ModerationModule } from './moderation/moderation.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { PushModule } from './push/push.module.js';
import { UsersModule } from './users/users.module.js';
import { VerificationModule } from './verification/verification.module.js';

@Controller()
class HealthController {
  constructor(private readonly auth: AuthService) {}

  @Get('health')
  health() {
    // share/start.mjs dựa vào privateLogin để quyết định có cho đăng nhập từ xa không
    return { status: 'ok', privateLogin: this.auth.privateLogin };
  }
}

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    DatabaseModule,
    PushModule,
    AuthModule,
    UsersModule,
    ChatModule,
    MatchingModule,
    VerificationModule,
    NotificationsModule,
    ModerationModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
