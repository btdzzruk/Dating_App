import { Controller, Get, Post, UseGuards } from '@nestjs/common';
import { AuthGuard, CurrentUser } from '../auth/auth.guard.js';
import { NotificationsService } from './notifications.service.js';

@Controller('notifications')
@UseGuards(AuthGuard)
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  list(@CurrentUser() userId: string) {
    return this.notifications.list(userId);
  }

  @Get('unread')
  unread(@CurrentUser() userId: string) {
    return this.notifications.unreadCount(userId);
  }

  @Post('read')
  read(@CurrentUser() userId: string) {
    return this.notifications.markAllRead(userId);
  }
}
