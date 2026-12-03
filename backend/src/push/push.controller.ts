import { Body, Controller, Delete, Put, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { AuthGuard, CurrentUser } from '../auth/auth.guard.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { isExpoPushToken, PushService } from './push.service.js';

const tokenSchema = z.object({
  token: z.string().max(200).refine(isExpoPushToken, { message: 'Mã push không hợp lệ' }),
  platform: z.enum(['ios', 'android']),
});
const removeSchema = z.object({ token: z.string().max(200) });

@Controller('users/me/push-token')
@UseGuards(AuthGuard)
export class PushController {
  constructor(private readonly push: PushService) {}

  /** App gọi mỗi lần mở (mã có thể đổi). */
  @Put()
  register(@CurrentUser() userId: string, @Body(new ZodPipe(tokenSchema)) body: z.infer<typeof tokenSchema>) {
    return this.push.register(userId, body.token, body.platform);
  }

  /** Gọi trước khi đăng xuất, để máy này thôi nhận thông báo của tài khoản. */
  @Delete()
  remove(@CurrentUser() userId: string, @Body(new ZodPipe(removeSchema)) body: z.infer<typeof removeSchema>) {
    return this.push.unregister(userId, body.token);
  }
}
