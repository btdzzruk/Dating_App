import type { INestApplication } from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { LocksService } from '../auth/locks.service.js';
import { MatchingController } from './matching.controller.js';
import { MatchingService } from './matching.service.js';
import { SWIPE_THROTTLE } from './swipe-throttler.guard.js';

const TARGET = '00000000-0000-4000-8000-000000000002';

describe('Giới hạn vuốt nhanh', () => {
  let app: INestApplication<App>;
  const matching = { swipe: vi.fn(), likesReceived: vi.fn() };

  beforeEach(async () => {
    vi.clearAllMocks();
    matching.swipe.mockResolvedValue({ matched: false });
    matching.likesReceived.mockResolvedValue([]);
    const mod = await Test.createTestingModule({
      imports: [JwtModule.register({ global: true, secret: 'test' }), ThrottlerModule.forRoot(SWIPE_THROTTLE)],
      controllers: [MatchingController],
      providers: [
        { provide: MatchingService, useValue: matching },
        { provide: LocksService, useValue: { messageFor: () => null } },
      ],
    }).compile();
    app = mod.createNestApplication();
    await app.init();
  });

  afterEach(() => app.close());

  const auth = (userId: string) => `Bearer ${app.get(JwtService).sign({ sub: userId })}`;
  const swipe = (userId: string) =>
    request(app.getHttpServer())
      .post('/swipes')
      .set('Authorization', auth(userId))
      .send({ targetId: TARGET, type: 'like' });

  it('cho 15 lượt, lượt thứ 16 trả về 429 và không ghi nhận', async () => {
    for (let i = 0; i < 15; i++) await swipe('a').expect(201);
    const res = await swipe('a').expect(429);
    expect(res.body.message).toContain('Bạn ấn quá nhanh');
    expect(matching.swipe).toHaveBeenCalledTimes(15);
  });

  it('đếm riêng từng tài khoản dù chung IP, và không chặn route khác', async () => {
    for (let i = 0; i < 15; i++) await swipe('a').expect(201);
    await swipe('a').expect(429);
    await swipe('b').expect(201);
    await request(app.getHttpServer()).get('/likes').set('Authorization', auth('a')).expect(200);
  });

  it('chưa đăng nhập thì trả về 401', async () => {
    await request(app.getHttpServer()).post('/swipes').send({ targetId: TARGET, type: 'like' }).expect(401);
  });
});
