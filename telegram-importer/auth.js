import 'dotenv/config';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { TelegramClient } from 'telegram';
import { StringSession } from 'telegram/sessions/index.js';

const rl = readline.createInterface({ input, output });
const ask = (q) => rl.question(q);
try {
  const apiId = Number(process.env.TG_API_ID || await ask('Telegram API ID: '));
  const apiHash = process.env.TG_API_HASH || await ask('Telegram API Hash: ');
  const session = new StringSession(process.env.TG_SESSION || '');
  const client = new TelegramClient(session, apiId, apiHash, { connectionRetries: 5 });
  await client.start({
    phoneNumber: async () => ask('Số điện thoại Telegram (có mã quốc gia): '),
    password: async () => ask('Mật khẩu xác minh 2 bước (nếu có): '),
    phoneCode: async () => ask('Mã đăng nhập Telegram: '),
    onError: (err) => console.error(err.message)
  });
  console.log('\nĐăng nhập thành công. Lưu chuỗi bên dưới vào biến TG_SESSION trên máy chủ importer:');
  console.log(client.session.save());
  await client.disconnect();
} catch (e) {
  console.error('Không thể đăng nhập:', e.message);
  process.exitCode = 1;
} finally {
  rl.close();
}
