import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { UPLOAD_DIR, UPLOAD_PREFIX } from './users/photo-storage.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.enableCors();
  // Ảnh người dùng upload (dev). Khi deploy chuyển sang S3/R2 + CDN.
  app.useStaticAssets(UPLOAD_DIR, { prefix: UPLOAD_PREFIX, maxAge: '7d', index: false });
  // 0.0.0.0 để điện thoại thật trong cùng mạng Wi-Fi gọi được API
  await app.listen(process.env.PORT ?? 3000, '0.0.0.0');
}
await bootstrap();
