import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { LocksService } from './locks.service.js';

export interface JwtPayload {
  sub: string;
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly locks: LocksService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest();
    const [type, token] = (req.headers.authorization ?? '').split(' ');
    if (type !== 'Bearer' || !token) throw new UnauthorizedException();
    let userId: string;
    try {
      userId = (await this.jwt.verifyAsync<JwtPayload>(token)).sub;
    } catch {
      throw new UnauthorizedException();
    }
    // 401 để app tự đăng xuất, code để app biết đây là bị khoá chứ không phải hết phiên
    const message = this.locks.messageFor(userId);
    if (message) throw new UnauthorizedException({ statusCode: 401, code: 'ACCOUNT_LOCKED', message });
    req.userId = userId;
    return true;
  }
}

/** Lấy id người dùng đang đăng nhập (sau AuthGuard). */
export const CurrentUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): string => ctx.switchToHttp().getRequest().userId,
);
