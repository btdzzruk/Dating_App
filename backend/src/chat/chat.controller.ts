import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { AuthGuard, CurrentUser } from '../auth/auth.guard.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { ChatGateway } from './chat.gateway.js';
import { ChatService } from './chat.service.js';

const sendSchema = z.object({ content: z.string().trim().min(1).max(2000) });

@Controller('matches')
@UseGuards(AuthGuard)
export class ChatController {
  constructor(
    private readonly chat: ChatService,
    private readonly gateway: ChatGateway,
  ) {}

  @Get()
  list(@CurrentUser() userId: string) {
    return this.chat.listMatches(userId);
  }

  @Get(':id/presence')
  presence(@CurrentUser() userId: string, @Param('id', ParseUUIDPipe) matchId: string) {
    return this.chat.presence(userId, matchId);
  }

  @Get(':id/messages')
  messages(
    @CurrentUser() userId: string,
    @Param('id', ParseUUIDPipe) matchId: string,
    @Query('before', new ParseUUIDPipe({ optional: true })) before?: string,
  ) {
    return this.chat.listMessages(userId, matchId, before);
  }

  /** REST fallback khi không dùng được WebSocket. */
  @Post(':id/messages')
  async send(
    @CurrentUser() userId: string,
    @Param('id', ParseUUIDPipe) matchId: string,
    @Body(new ZodPipe(sendSchema)) body: z.infer<typeof sendSchema>,
  ) {
    const { message, recipientId } = await this.chat.send(userId, matchId, body.content);
    this.gateway.emitToUser(recipientId, 'message:new', { message });
    this.gateway.pushMessage(message, recipientId);
    return message;
  }

  @Post(':id/read')
  async read(@CurrentUser() userId: string, @Param('id', ParseUUIDPipe) matchId: string) {
    const { otherId } = await this.chat.markRead(userId, matchId);
    this.gateway.emitToUser(otherId, 'message:read', { matchId, readerId: userId });
    return { ok: true };
  }

  @Delete(':id')
  async unmatch(@CurrentUser() userId: string, @Param('id', ParseUUIDPipe) matchId: string) {
    const { otherId } = await this.chat.unmatch(userId, matchId);
    this.gateway.emitToUser(otherId, 'match:removed', { matchId });
    return { ok: true };
  }
}
