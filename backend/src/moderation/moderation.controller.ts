import { Body, Controller, Get, Header, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { ZodPipe } from '../common/zod.pipe.js';
import { AdminGuard } from '../verification/admin.guard.js';
import { ModerationService } from './moderation.service.js';

const dismissSchema = z.object({ reportIds: z.array(z.uuid()).min(1).max(50) });
const lockSchema = z.object({ reason: z.string().trim().min(1).max(200) });

/** API cho tab Báo cáo và Đã khoá trên trang /admin (giao diện ở verification/admin-page.ts). */
@Controller('admin/api')
@UseGuards(AdminGuard)
export class ModerationController {
  constructor(private readonly moderation: ModerationService) {}

  @Get('reports')
  @Header('Cache-Control', 'no-store')
  reports() {
    return this.moderation.openReports();
  }

  @Post('reports/dismiss')
  dismiss(@Body(new ZodPipe(dismissSchema)) body: z.infer<typeof dismissSchema>) {
    return this.moderation.dismiss(body.reportIds);
  }

  @Get('locked-users')
  @Header('Cache-Control', 'no-store')
  lockedUsers() {
    return this.moderation.lockedUsers();
  }

  @Post('users/:id/lock')
  lock(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(lockSchema)) body: z.infer<typeof lockSchema>) {
    return this.moderation.lock(id, body.reason);
  }

  @Post('users/:id/unlock')
  unlock(@Param('id', ParseUUIDPipe) id: string) {
    return this.moderation.unlock(id);
  }
}
