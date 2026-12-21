const http = require('http');

// تنظیمات از متغیرهای محیطی (در پنل هاست ابری وارد می‌کنید)
const BOT_TOKEN = process.env.BOT_TOKEN || '';
const ADMIN_CHAT_ID = process.env.ADMIN_CHAT_ID || '';
const PORT = process.env.PORT || 3000;

if (!BOT_TOKEN) {
  console.error('❌ خطا: BOT_TOKEN تنظیم نشده است.');
}

// ارسال پیام به تلگرام
async function sendTelegramMessage(chatId, text) {
  const url = `https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text, parse_mode: 'HTML' }),
  });
  return res.json();
}

// گوش دادن به پیام‌های /start و دستورات ادمین (Long Polling)
let lastUpdateId = 0;
async function pollUpdates() {
  if (!BOT_TOKEN) return;
  try {
    const url = `https://api.telegram.org/bot${BOT_TOKEN}/getUpdates?offset=${lastUpdateId + 1}&timeout=25`;
    const res = await fetch(url);
    const data = await res.json();

    if (data.ok && Array.isArray(data.result)) {
      for (const update of data.result) {
        lastUpdateId = update.update_id;
        const msg = update.message;
        if (!msg || !msg.text) continue;

        const chatId = String(msg.chat.id);
        const text = msg.text.trim();

        if (text === '/start') {
          await sendTelegramMessage(
            chatId,
            `✅ ربات متصل است.\n\n<b>Chat ID شما:</b> <code>${chatId}</code>\nبرای دریافت اعلان سفارش‌ها، این عدد را در بخش ADMIN_CHAT_ID ثبت کنید.`
          );
        }
      }
    }
  } catch (err) {
    console.error('خطای Polling:', err.message);
  } finally {
    setTimeout(pollUpdates, 1500);
  }
}

// سرور HTTP برای ارتباط با سایت (index.html)
const server = http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  // چک سلامت سرور
  if (req.method === 'GET' && req.url === '/') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, status: 'Nexus Bot bridge is running' }));
    return;
  }

  // دریافت اعلان سفارش از سایت و ارسال به تلگرام ادمین
  if (req.method === 'POST' && req.url === '/notify') {
    let body = '';
    req.on('data', chunk => (body += chunk));
    req.on('end', async () => {
      try {
        const payload = JSON.parse(body || '{}');
        const targetChatId = payload.chatId || ADMIN_CHAT_ID;
        const message = payload.message || 'اعلان جدید از سایت';

        if (!BOT_TOKEN || !targetChatId) {
          res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ ok: false, error: 'BOT_TOKEN یا ADMIN_CHAT_ID تنظیم نشده' }));
          return;
        }

        const tgResult = await sendTelegramMessage(targetChatId, message);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: tgResult.ok, result: tgResult }));
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: e.message }));
      }
    });
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ ok: false, error: 'Not found' }));
});

server.listen(PORT, () => {
  console.log(`✅ سرور پل تلگرام روی پورت ${PORT} اجرا شد.`);
  pollUpdates();
});