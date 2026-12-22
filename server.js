const express = require("express");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json());

const BOT_TOKEN = (process.env.BOT_TOKEN || "").trim();
const ADMIN_CHAT_ID = (process.env.ADMIN_CHAT_ID || "").trim();

let config = { token: BOT_TOKEN, chatId: ADMIN_CHAT_ID };
let latestState = {};
let commands = [];
let nextCmdId = 1;
let lastNotifiedOrderKey = "";

async function sendTelegramMessage(chatId, text) {
  const token = (config.token || BOT_TOKEN || "").trim();
  const target = String(chatId || "").trim();

  if (!token || !target) {
    return { ok: false, error: "BOT_TOKEN or ADMIN_CHAT_ID is missing" };
  }

  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: target, text })
  });

  const data = await res.json().catch(() => ({}));
  return { httpStatus: res.status, ...data };
}

app.get("/", (req, res) => {
  res.json({ ok: true, service: "nexus-bot-bridge" });
});

app.post("/api/config", (req, res) => {
  const body = req.body || {};
  const nextToken = String(body.token || "").trim();
  const nextChatId = String(body.chatId || "").trim();

  config = {
    token: nextToken || config.token || BOT_TOKEN,
    chatId: nextChatId || config.chatId || ADMIN_CHAT_ID
  };

  res.json({ ok: true, hasToken: Boolean(config.token), chatId: config.chatId });
});

app.post("/api/state", async (req, res) => {
  latestState = req.body || {};
  const orders = Array.isArray(latestState.orders) ? latestState.orders : [];
  const latestOrder = orders[0];
  const targetChatId = config.chatId || ADMIN_CHAT_ID;

  let telegramResult = null;
  if (latestOrder) {
    const orderKey = `${latestOrder.id || ""}_${latestOrder.status || ""}`;
    if (orderKey && orderKey !== lastNotifiedOrderKey) {
      lastNotifiedOrderKey = orderKey;
      const text = [
        `سفارش جدید #${latestOrder.id || "-"}`,
        `وضعیت: ${latestOrder.status || "-"}`,
        `آیتم: ${latestOrder.title || latestOrder.item || "-"}`
      ].join("\n");

      try {
        telegramResult = await sendTelegramMessage(targetChatId, text);
      } catch (err) {
        telegramResult = { ok: false, error: err.message };
      }
    }
  }

  res.json({ ok: true, telegram: telegramResult });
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

  try {
    telegramResult = await sendTelegramMessage(targetChatId, text);
  } catch (err) {
    telegramResult = { ok: false, error: err.message };
  }

  res.json({ ok: true, command: item, telegram: telegramResult });
});

const PORT = process.env.PORT || 8080;
app.listen(PORT, () => console.log(`Bridge running on ${PORT}`));
