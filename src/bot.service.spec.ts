import { ConfigService } from '@nestjs/config';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BotService } from './bot.service.js';
import { User } from './user.schema.js';

const botMock = vi.hoisted(() => ({
  command: vi.fn(),
  on: vi.fn(),
  catch: vi.fn(),
  init: vi.fn().mockResolvedValue(undefined),
  startPolling: vi.fn().mockResolvedValue(undefined),
  stop: vi.fn(),
  close: vi.fn().mockResolvedValue(undefined),
  api: { setMyCommands: vi.fn().mockResolvedValue(true) },
}));

vi.mock('node-telegram-bot-api', () => ({
  Bot: vi.fn(function () {
    return botMock;
  }),
}));

describe('BotService', () => {
  let service: BotService;

  beforeEach(async () => {
    vi.clearAllMocks();

    const moduleRef = await Test.createTestingModule({
      providers: [
        BotService,
        {
          provide: ConfigService,
          useValue: {
            getOrThrow: vi.fn(() => 'test-token'),
            get: vi.fn(() => '12345'),
          },
        },
        { provide: getModelToken(User.name), useValue: {} },
      ],
    }).compile();

    service = moduleRef.get(BotService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('starts polling on init', async () => {
    await service.onModuleInit();

    expect(botMock.startPolling).toHaveBeenCalled();
  });

  it('stops the bot on destroy', async () => {
    await service.onModuleDestroy();

    expect(botMock.stop).toHaveBeenCalled();
  });
});
