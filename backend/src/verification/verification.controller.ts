import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AuthGuard, CurrentUser } from '../auth/auth.guard.js';
import { MAX_PHOTO_BYTES } from '../users/photo-storage.js';
import { VerificationService } from './verification.service.js';

const SELFIE_MIME = ['image/jpeg', 'image/png'];

@Controller('verification')
@UseGuards(AuthGuard)
export class VerificationController {
  constructor(private readonly verification: VerificationService) {}

  @Get()
  status(@CurrentUser() userId: string) {
    return this.verification.status(userId);
  }

  /** multipart/form-data: selfie (file) + pose (id tư thế lấy từ GET /verification). */
  @Post()
  @UseInterceptors(FileInterceptor('selfie', { limits: { fileSize: MAX_PHOTO_BYTES, files: 1 } }))
  submit(
    @CurrentUser() userId: string,
    @UploadedFile() file: { buffer: Buffer; mimetype: string } | undefined,
    @Body('pose') pose: unknown,
  ) {
    if (!file) throw new BadRequestException('Thiếu ảnh selfie (field "selfie")');
    if (!SELFIE_MIME.includes(file.mimetype)) throw new BadRequestException('Selfie phải là ảnh JPG hoặc PNG');
    if (typeof pose !== 'string') throw new BadRequestException('Thiếu tư thế (field "pose")');
    return this.verification.submit(userId, file.buffer, file.mimetype, pose);
  }
}
