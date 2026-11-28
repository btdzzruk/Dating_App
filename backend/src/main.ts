import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableCors();
  // 0.0.0.0 để điện thoại thật trong cùng mạng Wi-Fi gọi được API
  await app.listen(process.env.PORT ?? 3000, '0.0.0.0');
}
await bootstrap();
