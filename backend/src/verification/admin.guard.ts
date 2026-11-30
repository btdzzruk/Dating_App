import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, timingSafeEqual } from 'node:crypto';

const sha = (s: string) => createHash('sha256').update(s).digest();

/**
 * Bảo vệ trang duyệt bằng HTTP Basic Auth (user "admin", mật khẩu ADMIN_PASSWORD trong .env).
 * Trình duyệt tự hiện hộp đăng nhập và nhớ cho các request sau.
 * TODO: khi có nhiều người duyệt → tài khoản admin riêng + 2FA.
 */
@Injectable()
export class AdminGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(ctx: ExecutionContext): boolean {
    const password = this.config.get<string>('ADMIN_PASSWORD');
    if (!password) throw new ServiceUnavailableException('Trang admin đang tắt (chưa đặt ADMIN_PASSWORD)');

    const http = ctx.switchToHttp();
    const req = http.getRequest();
    // Trình duyệt tự gửi kèm mật khẩu Basic, kể cả khi trang web khác gửi form tới đây (CSRF). Form không gửi
    // được JSON, còn fetch JSON từ trang khác thì CORS chặn, nên bắt buộc JSON cho mọi thao tác thay đổi dữ liệu
    const isRead = req.method === 'GET' || req.method === 'HEAD';
    if (!isRead && !/^application\/json\s*(;|$)/i.test(req.headers['content-type'] ?? '')) {
      throw new ForbiddenException('Yêu cầu không hợp lệ');
    }

    const header: string = req.headers.authorization ?? '';
    const [type, encoded] = header.split(' ');
    if (type === 'Basic' && encoded) {
      const given = Buffer.from(encoded, 'base64').toString('utf8');
      if (timingSafeEqual(sha(given), sha(`admin:${password}`))) return true;
    }
    http.getResponse().setHeader('WWW-Authenticate', 'Basic realm="mo-admin", charset="UTF-8"');
    throw new UnauthorizedException();
  }
}
