import { Logger, OnModuleDestroy } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { z } from 'zod';
import type { JwtPayload } from '../auth/auth.guard.js';
import { LocksService } from '../auth/locks.service.js';
import { preview, PushService, type PushMessage } from '../push/push.service.js';
import { ChatService, type Message } from './chat.service.js';
import { PresenceService, type PresenceChange } from './presence.service.js';

const TYPING_MIN_GAP_MS = 1000; // app gửi 3 giây một lần, dày hơn thì bỏ qua để không dồn truy vấn database
const HEARTBEAT_MS = 60_000; // phải ngắn hơn khoảng hết hạn trong ONLINE_SQL

const sendSchema = z.object({ matchId: z.uuid(), content: z.string().trim().min(1).max(2000) });
const matchIdSchema = z.object({ matchId: z.uuid() });

/** Mỗi user join vào room "user:<id>" để nhận sự kiện realtime trên mọi thiết bị. */
const room = (userId: string) => `user:${userId}`;

/**
 * Sự kiện server → client:
 *   message:new   { message }
 *   message:read  { matchId, readerId }
 *   typing        { matchId, userId } (người kia đang nhập, tự hết hạn trong app)
 *   match:new     { matchId, user }
 *   like:new      { fromId }
 *   match:removed { matchId }
 *   account:locked { message } (ngay sau đó server ngắt kết nối)
 *   presence      { userId, online, last_active } (chỉ gửi cho người đang tương hợp)
 */
@WebSocketGateway({ cors: { origin: '*' } })
export class ChatGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect, OnModuleDestroy {
  @WebSocketServer() server: Server;
  private readonly logger = new Logger(ChatGateway.name);
  private heartbeat?: NodeJS.Timeout;

  constructor(
    private readonly jwt: JwtService,
    private readonly chat: ChatService,
    private readonly presence: PresenceService,
    private readonly locks: LocksService,
    private readonly push: PushService,
  ) {}

  afterInit() {
    this.heartbeat = setInterval(() => void this.presence.heartbeat(), HEARTBEAT_MS);
  }

  onModuleDestroy() {
    clearInterval(this.heartbeat);
  }

  async handleConnection(client: Socket) {
    try {
      const token = client.handshake.auth?.token as string | undefined;
      const payload = await this.jwt.verifyAsync<JwtPayload>(token ?? '');
      await client.join(room(payload.sub));
      // Kiểm tra sau khi vào room: bị khoá đúng lúc này thì hoặc dòng dưới chặn, hoặc kickLocked ngắt.
      // Chỉ gán userId khi đã qua kiểm tra, vì các sự kiện khác dựa vào nó
      if (this.locks.messageFor(payload.sub)) throw new Error('locked');
      client.data.userId = payload.sub;
    } catch {
      client.disconnect(true);
      return;
    }
    // Có thể đã ngắt trong lúc kiểm tra token. Từ đây tới add() không có await nên không bị sót
    if (client.connected) await this.presence.add(client.data.userId, client.id, this.onPresence);
  }

  async handleDisconnect(client: Socket) {
    if (client.data.userId) await this.presence.remove(client.data.userId, client.id, this.onPresence);
  }

  private readonly onPresence = (p: PresenceChange) => {
    this.presence
      .matchedUserIds(p.userId)
      .then((ids) => ids.forEach((id) => this.emitToUser(id, 'presence', p)))
      .catch((e: Error) => this.logger.warn(`Không báo được trạng thái hoạt động: ${e.message}`));
  };

  @SubscribeMessage('message:send')
  async onSend(@ConnectedSocket() client: Socket, @MessageBody() body: unknown) {
    const parsed = sendSchema.safeParse(body);
    if (!parsed.success) return { error: 'invalid_payload' };
    try {
      const { message, recipientId } = await this.chat.send(client.data.userId, parsed.data.matchId, parsed.data.content);
      this.emitToUser(recipientId, 'message:new', { message });
      // Đồng bộ các thiết bị khác của người gửi
      client.to(room(client.data.userId)).emit('message:new', { message });
      this.pushMessage(message, recipientId);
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

  /** Không có ack và không lưu lại: lỡ một lần cũng không sao. */
  @SubscribeMessage('typing')
  async onTyping(@ConnectedSocket() client: Socket, @MessageBody() body: unknown) {
    const parsed = matchIdSchema.safeParse(body);
    const userId = client.data.userId as string | undefined;
    if (!parsed.success || !userId) return;
    const now = Date.now();
    if (now - (client.data.typingAt ?? 0) < TYPING_MIN_GAP_MS) return;
    client.data.typingAt = now;
    const { matchId } = parsed.data;
    try {
      const otherId = await this.chat.assertMember(userId, matchId);
      this.emitToUser(otherId, 'typing', { matchId, userId });
    } catch {
      // Không thuộc cuộc trò chuyện (hoặc database lỗi) → không báo gì
    }
  }

  /** Báo lý do rồi ngắt mọi thiết bị của người vừa bị khoá. */
  kickLocked(userId: string, message: string) {
    this.emitToUser(userId, 'account:locked', { message });
    this.server.in(room(userId)).disconnectSockets(true);
  }

  /**
   * Push chỉ khi người nhận không mở app: đang mở thì đã thấy qua socket rồi.
   * Chạy nền, không chờ: push chậm hay lỗi không làm chậm hành động chính.
   */
  pushIfOffline(userId: string, msg: PushMessage) {
    if (!this.presence.isOnline(userId)) void this.push.send(userId, msg);
  }

  /** Báo tin nhắn mới: tên người gửi + đoạn đầu nội dung. */
  pushMessage(message: Message, recipientId: string) {
    if (this.presence.isOnline(recipientId)) return;
    this.chat
      .pushProfile(message.sender_id)
      .then((sender) => {
        if (!sender) return;
        return this.push.send(recipientId, {
          title: sender.name,
          body: preview(message.content),
          data: { type: 'message', matchId: message.match_id, userId: message.sender_id, ...sender },
        });
      })
      .catch((e: Error) => this.logger.warn(`Không gửi được push tin nhắn: ${e.message}`));
  }

  emitToUser(userId: string, event: string, payload: unknown) {
    this.server.to(room(userId)).emit(event, payload);
  }
}
