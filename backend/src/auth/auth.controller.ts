import { Body, Controller, Post } from '@nestjs/common';
import { z } from 'zod';
import { ZodPipe } from '../common/zod.pipe.js';
import { AuthService } from './auth.service.js';

const phoneSchema = z.string().regex(/^0\d{9}$/, 'Số điện thoại không hợp lệ');
const requestSchema = z.object({ phone: phoneSchema });
const verifySchema = z.object({ phone: phoneSchema, code: z.string().length(6) });

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('otp/request')
  request(@Body(new ZodPipe(requestSchema)) body: z.infer<typeof requestSchema>) {
    return this.auth.requestOtp(body.phone);
  }

  @Post('otp/verify')
  verify(@Body(new ZodPipe(verifySchema)) body: z.infer<typeof verifySchema>) {
    return this.auth.verifyOtp(body.phone, body.code);
  }
}
