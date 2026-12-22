const express = require("express");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json());

const BOT_TOKEN = process.env.BOT_TOKEN || "";
const ADMIN_CHAT_ID = process.env.ADMIN_CHAT_ID || "";

let config = { token: BOT_TOKEN, chatId: ADMIN_CHAT_ID };
let latestState = {};
let commands = [];
let nextCmdId = 1;

async function sendTelegramMessage(chatId, text) {
  const token = config.token || BOT_TOKEN;
  if (!token || !chatId) {
    return { ok: false, error: "BOT_TOKEN یا ADMIN_CHAT_ID تنظیم نشده" };
  }
  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text })
  });
  return res.json();
}

app.get("/", (req, res) => {
  res.json({ ok: true, service: "nexus-bot-bridge" });
});

app.post("/api/config", (req, res) => {
  config = { ...config, ...req.body };
  res.json({ ok: true });
});

app.post("/api/state", (req, res) => {
  latestState = req.body || {};
  res.json({ ok: true });
});

app.get("/api/commands", (req, res) => {
  const after = Number(req.query.after || 0);
  res.json({
    ok: true,
    commands: commands.filter((c) => c.id > after)
  });
});

app.post("/api/commands", async (req, res) => {
  const payload = req.body || {};
  const text = String(payload.text || payload.message || "").trim();
  if (!text) {
    return res.status(400).json({ ok: false, error: "Empty command" });
  }

  const item = { id: nextCmdId++, text };
  commands.push(item);

  const targetChatId = payload.chatId || config.chatId || ADMIN_CHAT_ID;
  let telegramResult = null;
  if (targetChatId && (config.token || BOT_TOKEN)) {
    try {
      telegramResult = await sendTelegramMessage(targetChatId, text);
    } catch (err) {
      telegramResult = { ok: false, error: err.message };
    }
  }

  res.json({ ok: true, command: item, telegram: telegramResult });
});

const PORT = process.env.PORT || 8080;
app.listen(PORT, () => console.log(`Bridge running on ${PORT}`));
