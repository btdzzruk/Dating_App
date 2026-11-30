import { ForbiddenException, HttpException, HttpStatus, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { DatabaseService } from '../database/database.service.js';
import { lockedMessage } from './locks.service.js';
import { TestLogins } from './test-logins.js';

const OTP_TTL_MS = 5 * 60 * 1000;
const DEV_OTP = '123456';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  // TODO: chuyển sang Redis khi chạy nhiều instance
  private readonly otps = new Map<string, { code: string; expiresAt: number }>();
  private readonly isDev: boolean;
  private readonly testLogins: TestLogins | null;

  constructor(
    private readonly db: DatabaseService,
    private readonly jwt: JwtService,
    config: ConfigService,
  ) {
    this.isDev = config.get('NODE_ENV') !== 'production';
    const testLogins = config.get<string>('TEST_LOGINS')?.trim();
    this.testLogins = testLogins ? new TestLogins(testLogins) : null;
  }

  /** Đang chỉ cho đăng nhập bằng mã riêng (TEST_LOGINS), không dùng OTP chung. */
  get privateLogin() {
    return this.testLogins !== null;
  }

  requestOtp(phone: string) {
    // Trả lời giống nhau với mọi số, để không lộ số nào đăng nhập được
    if (this.testLogins) return { sent: true };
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
    if (this.testLogins) {
      const result = this.testLogins.verify(phone, code);
      if (result === 'blocked') {
        throw new HttpException('Nhập sai quá nhiều lần, thử lại sau 15 phút nhé', HttpStatus.TOO_MANY_REQUESTS);
      }
      if (result === 'wrong') throw new UnauthorizedException('Số điện thoại hoặc mã không đúng');
    } else {
      const entry = this.otps.get(phone);
      if (!entry || entry.expiresAt < Date.now() || entry.code !== code) {
        throw new UnauthorizedException('Mã OTP không đúng hoặc đã hết hạn');
      }
      this.otps.delete(phone);
    }

    const user = await this.db.one<{ id: string; name: string | null; locked_at: string | null; lock_reason: string | null }>(
      `INSERT INTO users (phone) VALUES ($1)
       ON CONFLICT (phone) DO UPDATE SET last_active = now()
       RETURNING id, name, locked_at, lock_reason`,
      [phone],
    );
    // Kiểm tra sau OTP, để người khác nhập số này không biết tài khoản có bị khoá hay không
    if (user!.locked_at) throw new ForbiddenException(lockedMessage(user!.lock_reason));
    const accessToken = await this.jwt.signAsync({ sub: user!.id });
    return { accessToken, userId: user!.id, needsOnboarding: !user!.name };
  }
}
