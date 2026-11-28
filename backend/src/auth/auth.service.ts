import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { DatabaseService } from '../database/database.service.js';

const OTP_TTL_MS = 5 * 60 * 1000;
const DEV_OTP = '123456';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  // TODO: chuyển sang Redis khi chạy nhiều instance
  private readonly otps = new Map<string, { code: string; expiresAt: number }>();
  private readonly isDev: boolean;

  constructor(
    private readonly db: DatabaseService,
    private readonly jwt: JwtService,
    config: ConfigService,
  ) {
    this.isDev = config.get('NODE_ENV') !== 'production';
  }

  requestOtp(phone: string) {
    const code = this.isDev ? DEV_OTP : String(Math.floor(100000 + Math.random() * 900000));
    this.otps.set(phone, { code, expiresAt: Date.now() + OTP_TTL_MS });
    if (this.isDev) {
      this.logger.log(`OTP cho ${phone}: ${code}`);
    } else {
      // TODO: gửi SMS qua nhà cung cấp (eSMS, SpeedSMS, Twilio, Firebase Auth...)
    }
    return { sent: true };
  }

  async verifyOtp(phone: string, code: string) {
    const entry = this.otps.get(phone);
    if (!entry || entry.expiresAt < Date.now() || entry.code !== code) {
      throw new UnauthorizedException('Mã OTP không đúng hoặc đã hết hạn');
    }
    this.otps.delete(phone);

    const user = await this.db.one<{ id: string; name: string | null }>(
      `INSERT INTO users (phone) VALUES ($1)
       ON CONFLICT (phone) DO UPDATE SET last_active = now()
       RETURNING id, name`,
      [phone],
    );
    const accessToken = await this.jwt.signAsync({ sub: user!.id });
    return { accessToken, userId: user!.id, needsOnboarding: !user!.name };
  }
}
