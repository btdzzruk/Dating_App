import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';

// Cần Postgres đang chạy (docker compose up -d) và file .env
describe('App (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  it('/health (GET)', () => {
    return request(app.getHttpServer()).get('/health').expect(200).expect((res) => expect(res.body.status).toBe('ok'));
  });

  it('chặn truy cập khi chưa đăng nhập', () => {
    return request(app.getHttpServer()).get('/discover').expect(401);
  });

  afterEach(async () => {
    await app.close();
  });
});
