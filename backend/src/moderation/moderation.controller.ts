import { Body, Controller, Get, Header, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { ZodPipe } from '../common/zod.pipe.js';
import { AdminGuard } from '../verification/admin.guard.js';
import { ModerationService, USER_FILTERS, USER_SORTS } from './moderation.service.js';

const dismissSchema = z.object({ reportIds: z.array(z.uuid()).min(1).max(50) });
const lockSchema = z.object({ reason: z.string().trim().min(1).max(200) });
const usersQuerySchema = z.object({
  q: z.string().max(100).optional(),
  filter: z.enum(USER_FILTERS).catch('all'),
  sort: z.enum(USER_SORTS).catch('recent'),
  offset: z.coerce.number().int().min(0).max(100_000).catch(0),
});

/** API cho các tab Tổng quan, Người dùng, Báo cáo và Đã khoá trên trang /admin (giao diện ở verification/admin-page.ts). */
@Controller('admin/api')
@UseGuards(AdminGuard)
export class ModerationController {
  constructor(private readonly moderation: ModerationService) {}

  @Get('stats')
  @Header('Cache-Control', 'no-store')
  stats() {
    return this.moderation.stats();
  }

  @Get('users')
  @Header('Cache-Control', 'no-store')
  users(@Query(new ZodPipe(usersQuerySchema)) query: z.infer<typeof usersQuerySchema>) {
    return this.moderation.users(query);
  }

  @Post('users/:id/photos/:photoId/delete')
  deletePhoto(@Param('id', ParseUUIDPipe) id: string, @Param('photoId', ParseUUIDPipe) photoId: string) {
    return this.moderation.deletePhoto(id, photoId);
  }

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
