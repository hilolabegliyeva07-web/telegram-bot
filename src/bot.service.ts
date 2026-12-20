import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  Bot,
  Context,
  createSession,
  MemorySessionStorage,
  ReplyKeyboardBuilder,
} from 'node-telegram-bot-api';
import { User } from './user.schema.js';

@Injectable()
export class BotService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(BotService.name);
  private readonly bot: Bot;
  private readonly adminId: number;

  private readonly messageLinks = new Map<
    number,
    { useChatId: number; useMessageId: number }
  >();

  constructor(
    config: ConfigService,
    @InjectModel(User.name) private readonly users: Model<User>,
  ) {
    this.bot = new Bot(config.getOrThrow<string>('BOT_TOKEN'), {});
    this.adminId = Number(config.getOrThrow<string>('ADMIN_ID'));
  }

  async onModuleInit() {
    this.bot.use((ctx: Context, next) =>
      ctx.chat?.type === 'private' ? next() : undefined,
    );
    this.bot.use(createSession({ store: new MemorySessionStorage() }));

    this.bot.command('start', (ctx: Context) => this.onStart(ctx));
    this.bot.command('users', (ctx: Context) =>
      this.isAdmin(ctx) ? this.showUsers(ctx) : undefined,
    );

    this.bot.on('message', (ctx: Context) =>
      this.isAdmin(ctx) ? this.onAdminMessage(ctx) : this.onUserMessage(ctx),
    );

    await this.bot.init();
    this.bot.startPolling().catch((error) => this.logger.error(error));
  }

  async onModuleDestroy() {
    this.bot.stop();
  }

  private isAdmin(ctx: Context) {
    return ctx.from?.id === this.adminId;
  }

  private formatProfile(ctx: Context, phone?: string) {
    const from = ctx.from;
    return [
      '👤 Murojaat egasi',
      `Ism: ${from?.first_name ?? '-'} ${from?.last_name ?? ''}`.trim(),
      `Username: ${from?.username ? '@' + from.username : '-'}`,
      `Telefon: ${phone ?? '-'}`,
      `Telegram ID: ${from?.id ?? '-'}`,
    ].join('\n');
  }

  private async onStart(ctx: Context) {
    if (this.isAdmin(ctx)) {
      await ctx.reply("Siz adminsiz \n userslar ro'yhati uchun: /users");
      return;
    }

    const chat_id = ctx.chat?.id;
    if (!ctx.from || chat_id === undefined) return;

    const foundUser = await this.users.findOne({ telegramId: chat_id });
    if (foundUser) {
      await ctx.reply('Murojaat qilishingiz mumkin');
      return;
    }

    const keyboard = new ReplyKeyboardBuilder()
      .requestContact("Ro'yhatdan o'tish uchun telefon raqamingizni ulashing")
      .build({ resize_keyboard: true, one_time_keyboard: true });

    await ctx.reply('Telefon raqamingizni ulashing', {
      reply_markup: keyboard,
    });
  }

  private async onUserMessage(ctx: Context) {
    const messageId = ctx.message?.message_id;
    const chatId = ctx.chat?.id;
    if (!messageId || chatId === undefined) return;

    if (ctx.message?.contact) {
      await this.users.updateOne(
        { telegramId: ctx.from?.id },
        {
          telegramId: ctx.from?.id,
          fullName: ctx.from?.first_name,
          phone: ctx.message.contact.phone_number,
        },
        { upsert: true },
      );
      await ctx.reply("Ro'yhatdan o'tdingiz, murojaat qoldirishingiz mumkin");
      return;
    }

    const dbUser = await this.users.findOne({ telegramId: ctx.from?.id });

    const profileMsg = await this.bot.api.sendMessage({
      chat_id: this.adminId,
      text: this.formatProfile(ctx, dbUser?.phone),
    });

    const copied = await this.bot.api.copyMessage({
      chat_id: this.adminId,
      from_chat_id: chatId,
      message_id: messageId,
    });

    const link = { useChatId: chatId, useMessageId: messageId };
    this.messageLinks.set(profileMsg.message_id, link);
    this.messageLinks.set(copied.message_id, link);
  }

  private async onAdminMessage(ctx: Context) {
    const repliedId = ctx.message?.reply_to_message?.message_id;
    const adminMessageId = ctx.message?.message_id;
    if (!repliedId || !adminMessageId || !ctx.chat?.id) return;

    const target = this.messageLinks.get(repliedId);
    if (!target) return;


    await this.bot.api.copyMessage({
      chat_id: target.useChatId,
      from_chat_id: ctx.chat.id,
      message_id: adminMessageId,
      reply_parameters: {
        message_id: target.useMessageId,
        allow_sending_without_reply: true,
      },
    });
  }

  private async showUsers(ctx: Context) {
    const all = await this.users.find().lean();
    if (!all.length) {
      await ctx.reply("Hozircha foydalanuvchilar yo'q");
      return;
    }

    const text = all
      .map(
        (u: any, i: number) =>
          `${i + 1}. ${u.fullName ?? '-'}\n   📞 ${u.phone ?? '-'}\n   🆔 ${u.telegramId}`,
      )
      .join('\n\n');

    await ctx.reply(`Foydalanuvchilar (${all.length}):\n\n${text}`);
  }
}