import { BadRequestException, Controller, Delete, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { AuthGuard, CurrentUser } from '../auth/auth.guard.js';
import { UsersService } from '../users/users.service.js';
import { ChatGateway } from './chat.gateway.js';

/**
 * Các hành động làm mất cuộc trò chuyện (chặn, xoá tài khoản).
 * Nằm trong ChatModule để báo realtime "match:removed" cho người còn lại.
 */
@Controller('users')
@UseGuards(AuthGuard)
export class SafetyController {
  constructor(
    private readonly users: UsersService,
    private readonly gateway: ChatGateway,
  ) {}

  @Post(':id/block')
  async block(@CurrentUser() userId: string, @Param('id', ParseUUIDPipe) id: string) {
    if (id === userId) throw new BadRequestException('Không thể tự chặn chính mình');
    const { matchId } = await this.users.block(userId, id);
    if (matchId) this.gateway.emitToUser(id, 'match:removed', { matchId });
    return { ok: true };
  }

  @Delete('me')
  async deleteAccount(@CurrentUser() userId: string) {
    const others = await this.users.deleteAccount(userId);
    for (const o of others) this.gateway.emitToUser(o.other_id, 'match:removed', { matchId: o.match_id });
    return { ok: true };
  }
}
