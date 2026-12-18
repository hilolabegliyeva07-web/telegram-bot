import 'dotenv/config';
import fs from 'node:fs';
import { Bot } from 'node-telegram-bot-api';
import type { Context } from 'node-telegram-bot-api';
import type { Message } from 'node-telegram-bot-api/types';
import { run } from 'node-telegram-bot-api/node';

const token = process.env.BOT_TOKEN?.trim();
if (!token) {
  console.error('BOT_TOKEN .env faylda topilmadi');
  process.exit(1);
}

// ADMIN_ID bo'sh yoki noto'g'ri bo'lsa, null bo'ladi
const adminRaw = process.env.ADMIN_ID?.trim();
const ADMIN_ID: number | null =
  adminRaw && Number.isFinite(Number(adminRaw)) ? Number(adminRaw) : null;
if (adminRaw && ADMIN_ID === null) {
  console.warn("ADMIN_ID raqam bo'lishi kerak (masalan 123456789). Hozir u e'tiborsiz qoldirildi.");
}

const bot = new Bot(token);

// ---------- Murojaat raqami (bot qayta ishga tushsa ham davom etadi) ----------
const COUNTER_FILE = './counter.json';

function nextNumber(): number {
  let n = 0;
  try {
    n = JSON.parse(fs.readFileSync(COUNTER_FILE, 'utf8')).n;
  } catch {
    // fayl hali yo'q: 0 dan boshlaymiz
  }
  n += 1;
  fs.writeFileSync(COUNTER_FILE, JSON.stringify({ n }));
  return n;
}

const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err));

// ---------- Buyruqlar ----------
bot.command('start', (ctx) =>
  ctx.reply(
    `Assalomu alaykum, ${ctx.from?.first_name ?? "do'stim"}! 👋\n\n` +
      `"Murojaat bot"ga xush kelibsiz.\n` +
      `Savol, taklif yoki shikoyatingizni shu yerga yozing. Biz ko'rib chiqib, javob beramiz.`,
  ),
);

bot.command('help', (ctx) =>
  ctx.reply(
    `Murojaat yuborish uchun xabaringizni yozing. Matn, rasm yoki fayl yuborishingiz mumkin.\n` +
      `Javob shu chatga keladi.`,
  ),
);

// Admin o'z ID sini bilib olishi uchun
bot.command('id', (ctx) => ctx.reply(`Bu chatning ID raqami: ${ctx.chat?.id}`));

// ---------- Asosiy qism ----------
bot.on('message', async (ctx) => {
  const msg = ctx.message;
  if (!msg || !ctx.chat) return;
  if (msg.text?.startsWith('/')) return; // buyruqlar yuqorida ishlanadi

  // 1) Admin javob yozyapti
  if (ADMIN_ID !== null && ctx.chat.id === ADMIN_ID) {
    return handleAdmin(ctx, msg, ADMIN_ID);
  }

  // 2) Foydalanuvchi murojaat yuboryapti (faqat shaxsiy chatda)
  if (ctx.chat.type !== 'private') return;
  return handleUser(ctx, msg, ADMIN_ID);
});

async function handleUser(ctx: Context, msg: Message, adminId: number | null) {
  if (adminId === null) {
    await ctx.reply("Bot hali sozlanmagan. Keyinroq urinib ko'ring.");
    return;
  }

  const user = ctx.from;
  if (!user) return;

  const supported = msg.text || msg.photo || msg.document || msg.voice || msg.video;
  if (!supported) {
    await ctx.reply('Iltimos, matn, rasm yoki fayl yuboring.');
    return;
  }

  const n = nextNumber();
  const name = [user.first_name, user.last_name].filter(Boolean).join(' ');
  const username = user.username ? ` (@${user.username})` : '';

  // ID qatori birinchi turadi: admin javob berganda aynan shu yerdan o'qiladi
  const header = `🆔 ID: ${user.id}\n📩 Murojaat №${n}\n👤 ${name}${username}`;

  try {
    if (msg.text) {
      await bot.api.sendMessage({
        chat_id: adminId,
        text: `${header}\n\n${msg.text.slice(0, 3800)}`,
      });
    } else {
      const caption = `${header}${msg.caption ? '\n\n' + msg.caption : ''}`.slice(0, 1000);
      await bot.api.copyMessage({
        chat_id: adminId,
        from_chat_id: msg.chat.id,
        message_id: msg.message_id,
        caption,
      });
    }
    await ctx.reply(`✅ Murojaatingiz qabul qilindi (№${n}). Tez orada javob beramiz.`);
  } catch (err) {
    console.error('Yuborishda xato:', err);
    await ctx.reply("Xatolik yuz berdi. Keyinroq qayta urinib ko'ring.");
  }
}

async function handleAdmin(ctx: Context, msg: Message, adminId: number) {
  const replied = msg.reply_to_message;
  if (!replied) return; // oddiy yozishmalarga javob bermaymiz (guruhda xalaqit bermaslik uchun)

  const source = replied.text || replied.caption || '';
  const match = source.match(/^🆔 ID: (\d+)/);
  if (!match) {
    await ctx.reply('Foydalanuvchini aniqlab bo\'lmadi. Aynan murojaat xabariga "Reply" qiling.');
    return;
  }

  const userId = Number(match[1]);
  try {
    if (msg.text) {
      await bot.api.sendMessage({
        chat_id: userId,
        text: `📩 Murojaatingizga javob:\n\n${msg.text}`,
      });
    } else {
      await bot.api.copyMessage({
        chat_id: userId,
        from_chat_id: adminId,
        message_id: msg.message_id,
      });
    }
    await ctx.reply('✅ Javob yuborildi.');
  } catch (err) {
    await ctx.reply(`❌ Yuborib bo'lmadi: ${errorText(err)}`);
  }
}

bot.catch((err) => console.error('Xato:', err));

// ---------- Ishga tushirish ----------
await bot.api.setMyCommands({
  commands: [
    { command: 'start', description: 'Botni boshlash' },
    { command: 'help', description: 'Yordam' },
  ],
});

console.log(
  ADMIN_ID !== null
    ? 'Murojaat bot ishga tushdi ✅'
    : "Bot ishga tushdi, lekin ADMIN_ID yo'q. Botga /id yozib ID ni oling.",
);

await run(bot); // Ctrl+C bosilganda botni toza to'xtatadi