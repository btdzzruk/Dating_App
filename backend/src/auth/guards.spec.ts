import { Controller, Get, Post, UseGuards, type INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DatabaseService } from '../database/database.service.js';
import { AdminGuard } from '../verification/admin.guard.js';
import { AuthGuard } from './auth.guard.js';
import { LocksService } from './locks.service.js';

@Controller()
class TestController {
  @Get('me')
  @UseGuards(AuthGuard)
  me() {
    return { ok: true };
  }

  @Get('admin')
  @UseGuards(AdminGuard)
  read() {
    return { ok: true };
  }

  @Post('admin')
  @UseGuards(AdminGuard)
  write() {
    return { ok: true };
  }
}

describe('Khoá tài khoản và bảo vệ trang admin', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const mod = await Test.createTestingModule({
      imports: [JwtModule.register({ global: true, secret: 'test' })],
      controllers: [TestController],
      providers: [
        LocksService,
        { provide: DatabaseService, useValue: { query: vi.fn().mockResolvedValue([{ id: 'cu', lock_reason: 'Spam' }]) } },
        { provide: ConfigService, useValue: { get: () => 'mat-khau' } },
      ],
    }).compile();
    app = mod.createNestApplication();
    await app.init();
  });

  afterEach(() => app.close());

  const me = (userId: string) =>
    request(app.getHttpServer())
      .get('/me')
      .set('Authorization', `Bearer ${app.get(JwtService).sign({ sub: userId })}`);

  it('tài khoản bị khoá từ trước khi server khởi động vẫn bị chặn, kèm lý do', async () => {
    const res = await me('cu').expect(401);
    expect(res.body.code).toBe('ACCOUNT_LOCKED');
    expect(res.body.message).toContain('Spam');
  });

  it('khoá và mở khoá có hiệu lực ngay với token đang dùng, không ảnh hưởng người khác', async () => {
    await me('a').expect(200);
    app.get(LocksService).add('a', 'Quấy rối');
    await me('a').expect(401);
    await me('b').expect(200);
    app.get(LocksService).remove('a');
    await me('a').expect(200);
  });

  it('admin: chỉ nhận thao tác thay đổi dữ liệu dạng JSON, kể cả khi đúng mật khẩu', async () => {
    const http = request(app.getHttpServer());
    await http.get('/admin').auth('admin', 'mat-khau').expect(200);
    await http.post('/admin').auth('admin', 'mat-khau').send({}).expect(201);
    await http.post('/admin').auth('admin', 'mat-khau').expect(403);
    await http.post('/admin').auth('admin', 'mat-khau').type('form').send({ reason: 'x' }).expect(403);
    await http.post('/admin').auth('admin', 'mat-khau').set('Content-Type', 'text/plain').send('{}').expect(403);
    await http.post('/admin').auth('admin', 'sai').send({}).expect(401);
  });
});
