import { NestFactory } from '@nestjs/core';
import { BotModule } from './app.module.js';
import { Logger } from '@nestjs/common';

async function bootstrap() {
  // Botda HTTP server kerak emas, shuning uchun faqat application context
  const app = await NestFactory.createApplicationContext(BotModule);
  app.enableShutdownHooks(); // Ctrl+C bosilganda onModuleDestroy ishlaydi

  Logger.log (
    'Ilova ishga tushdi. Botni Telegramda sinab ko\'ring',
    'Bootstrap',
  );
}

void bootstrap();
