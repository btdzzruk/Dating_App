import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { z } from 'zod';
import { AuthGuard, CurrentUser } from '../auth/auth.guard.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { ALLOWED_MIME, MAX_PHOTO_BYTES } from './photo-storage.js';
import { UsersService } from './users.service.js';

const updateSchema = z.object({
  name: z.string().trim().min(1).max(50).optional(),
  birthdate: z.iso.date().optional(),
  gender: z.enum(['male', 'female', 'other']).optional(),
  bio: z.string().max(500).optional(),
  job: z.string().max(100).optional(),
  city: z.string().max(100).optional(),
  intent: z.enum(['serious', 'casual', 'friends', 'unsure']).optional(),
  interests: z.array(z.string()).max(10).optional(),
  hidden: z.boolean().optional(),
  acceptTerms: z.literal(true).optional(),
});

const preferencesSchema = z
  .object({
    ageMin: z.number().int().min(18).max(99),
    ageMax: z.number().int().min(18).max(99),
    maxDistanceKm: z.number().int().min(1).max(200),
    showGender: z.array(z.enum(['male', 'female', 'other'])).optional(),
  })
  .refine((p) => p.ageMin <= p.ageMax, { message: 'Tuổi tối thiểu phải nhỏ hơn tuổi tối đa' });

const locationSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

const reportSchema = z.object({ reason: z.string().trim().min(1).max(500) });

@Controller()
@UseGuards(AuthGuard)
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get('users/me')
  me(@CurrentUser() userId: string) {
    return this.users.getMe(userId);
  }

  @Patch('users/me')
  update(@CurrentUser() userId: string, @Body(new ZodPipe(updateSchema)) body: z.infer<typeof updateSchema>) {
    return this.users.updateMe(userId, body);
  }

  @Put('users/me/preferences')
  preferences(
    @CurrentUser() userId: string,
    @Body(new ZodPipe(preferencesSchema)) body: z.infer<typeof preferencesSchema>,
  ) {
    return this.users.updatePreferences(userId, body);
  }

  @Put('users/me/location')
  location(@CurrentUser() userId: string, @Body(new ZodPipe(locationSchema)) body: z.infer<typeof locationSchema>) {
    return this.users.updateLocation(userId, body.lat, body.lng);
  }

  @Delete('users/me/location')
  clearLocation(@CurrentUser() userId: string) {
    return this.users.clearLocation(userId);
  }

  /** Upload ảnh (multipart/form-data, field "photo"). */
  @Post('users/me/photos')
  @UseInterceptors(FileInterceptor('photo', { limits: { fileSize: MAX_PHOTO_BYTES, files: 1 } }))
  addPhoto(@CurrentUser() userId: string, @UploadedFile() file?: { buffer: Buffer; mimetype: string }) {
    if (!file) throw new BadRequestException('Thiếu file ảnh (field "photo")');
    if (!ALLOWED_MIME.includes(file.mimetype)) throw new BadRequestException('Chỉ hỗ trợ ảnh JPG, PNG, WEBP, HEIC');
    return this.users.addPhoto(userId, file.buffer, file.mimetype);
  }

  @Delete('users/me/photos/:photoId')
  deletePhoto(@CurrentUser() userId: string, @Param('photoId', ParseUUIDPipe) photoId: string) {
    return this.users.deletePhoto(userId, photoId);
  }

  @Post('users/me/photos/:photoId/primary')
  primaryPhoto(@CurrentUser() userId: string, @Param('photoId', ParseUUIDPipe) photoId: string) {
    return this.users.makePrimaryPhoto(userId, photoId);
  }

  @Get('users/me/blocks')
  blocks(@CurrentUser() userId: string) {
    return this.users.listBlocked(userId);
  }

  @Get('users/:id')
  profile(@CurrentUser() userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.users.getPublicProfile(userId, id);
  }

  // POST users/:id/block và DELETE users/me nằm ở chat/safety.controller.ts (cần báo realtime)

  @Delete('users/:id/block')
  unblock(@CurrentUser() userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.users.unblock(userId, id);
  }

  @Post('users/:id/report')
  report(
    @CurrentUser() userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(reportSchema)) body: z.infer<typeof reportSchema>,
  ) {
    if (id === userId) throw new BadRequestException('Không thể tự báo cáo chính mình');
    return this.users.report(userId, id, body.reason);
  }

  @Get('discover')
  async discover(@CurrentUser() userId: string, @Query('limit') limit?: string) {
    await this.users.touch(userId);
    return this.users.discover(userId, Math.min(Number(limit) || 20, 50));
  }
}
