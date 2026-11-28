import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { z } from 'zod';
import type { JwtPayload } from '../auth/auth.guard.js';
import { UsersService } from '../users/users.service.js';
import { ChatService } from './chat.service.js';

const sendSchema = z.object({ matchId: z.uuid(), content: z.string().trim().min(1).max(2000) });
const matchIdSchema = z.object({ matchId: z.uuid() });

/** Mỗi user join vào room "user:<id>" để nhận sự kiện realtime trên mọi thiết bị. */
const room = (userId: string) => `user:${userId}`;

/**
 * Sự kiện server → client:
 *   message:new   { message }
 *   message:read  { matchId, readerId }
 *   match:new     { matchId, user }
 *   like:new      { fromId }
 *   match:removed { matchId }
 */
@WebSocketGateway({ cors: { origin: '*' } })
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer() server: Server;
  private readonly logger = new Logger(ChatGateway.name);

  constructor(
    private readonly jwt: JwtService,
    private readonly chat: ChatService,
    private readonly users: UsersService,
  ) {}

  async handleConnection(client: Socket) {
    try {
      const token = client.handshake.auth?.token as string | undefined;
      const payload = await this.jwt.verifyAsync<JwtPayload>(token ?? '');
      client.data.userId = payload.sub;
      await client.join(room(payload.sub));
      await this.users.touch(payload.sub);
    } catch {
      client.disconnect(true);
    }
  }

  async handleDisconnect(client: Socket) {
    if (client.data.userId) await this.users.touch(client.data.userId);
  }

  @SubscribeMessage('message:send')
  async onSend(@ConnectedSocket() client: Socket, @MessageBody() body: unknown) {
    const parsed = sendSchema.safeParse(body);
    if (!parsed.success) return { error: 'invalid_payload' };
    try {
      const { message, recipientId } = await this.chat.send(client.data.userId, parsed.data.matchId, parsed.data.content);
      this.emitToUser(recipientId, 'message:new', { message });
      // Đồng bộ các thiết bị khác của người gửi
      client.to(room(client.data.userId)).emit('message:new', { message });
      // TODO: nếu người nhận offline → gửi push notification qua FCM
      return { message };
    } catch (err) {
      this.logger.warn(`message:send thất bại: ${(err as Error).message}`);
      return { error: 'forbidden' };
    }
  }

  @SubscribeMessage('message:read')
  async onRead(@ConnectedSocket() client: Socket, @MessageBody() body: unknown) {
    const parsed = matchIdSchema.safeParse(body);
    if (!parsed.success) return { error: 'invalid_payload' };
    try {
      const { otherId } = await this.chat.markRead(client.data.userId, parsed.data.matchId);
      this.emitToUser(otherId, 'message:read', { matchId: parsed.data.matchId, readerId: client.data.userId });
      return { ok: true };
    } catch {
      return { error: 'forbidden' };
    }
  }

  emitToUser(userId: string, event: string, payload: unknown) {
    this.server.to(room(userId)).emit(event, payload);
  }
}
