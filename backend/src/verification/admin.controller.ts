import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { createReadStream } from 'node:fs';
import { z } from 'zod';
import { ChatGateway } from '../chat/chat.gateway.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { AdminGuard } from './admin.guard.js';
import { ADMIN_PAGE } from './admin-page.js';
import { VerificationService } from './verification.service.js';

const rejectSchema = z.object({ reason: z.string().trim().min(1).max(200) });
const statusSchema = z.enum(['pending', 'approved', 'rejected']).catch('pending');

@Controller('admin')
@UseGuards(AdminGuard)
export class AdminController {
  constructor(
    private readonly verification: VerificationService,
    private readonly gateway: ChatGateway,
  ) {}

  /** Trang duyệt xác minh: http://<máy chủ>:3000/admin */
  @Get()
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'no-store')
  page() {
    return ADMIN_PAGE;
  }

  @Get('api/verifications')
  list(@Query('status') status?: string) {
    return this.verification.list(statusSchema.parse(status));
  }

  @Get('api/verifications/:id/selfie')
  @Header('Cache-Control', 'no-store')
  async selfie(@Param('id', ParseUUIDPipe) id: string) {
    const path = await this.verification.selfiePath(id);
    return new StreamableFile(createReadStream(path), { type: path.endsWith('.png') ? 'image/png' : 'image/jpeg' });
  }

  @Post('api/verifications/:id/approve')
  async approve(@Param('id', ParseUUIDPipe) id: string) {
    const r = await this.verification.review(id, true);
    this.gateway.emitToUser(r.userId, 'verification:updated', { status: r.status });
    this.gateway.pushIfOffline(r.userId, {
      title: 'Đã xác minh ✔',
      body: 'Hồ sơ của bạn đã có tích xanh.',
      data: { type: 'verification' },
    });
    return r;
  }

  @Post('api/verifications/:id/reject')
  async reject(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(rejectSchema)) body: z.infer<typeof rejectSchema>,
  ) {
    const r = await this.verification.review(id, false, body.reason);
    this.gateway.emitToUser(r.userId, 'verification:updated', { status: r.status, rejectReason: r.rejectReason });
    this.gateway.pushIfOffline(r.userId, {
      title: 'Chưa xác minh được',
      body: r.rejectReason ?? 'Ảnh selfie chưa khớp yêu cầu. Bạn thử gửi lại nhé.',
      data: { type: 'verification' },
    });
    return r;
  }
}
