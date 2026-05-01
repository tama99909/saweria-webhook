// ============================================
// Saweria Webhook Backend
// Created for: msstore.mkz.my.id replacement
// Deploy ke: Railway / Render (gratis)
// ============================================

const express = require("express");
const axios = require("axios");
const crypto = require("crypto");
const app = express();

app.use(express.json());

// ============================================
// KONFIGURASI - Isi sesuai milikmu
// ============================================
const CONFIG = {
  // Dari Saweria Dashboard > Webhook > Secret Key
  SAWERIA_WEBHOOK_SECRET: process.env.SAWERIA_WEBHOOK_SECRET || "ISI_SECRET_WEBHOOK_SAWERIA",

  // Dari Roblox Creator Dashboard > Credentials > API Key
  ROBLOX_API_KEY: process.env.ROBLOX_API_KEY || "ISI_ROBLOX_API_KEY",

  // Universe ID game Roblox kamu (ada di URL game)
  ROBLOX_UNIVERSE_ID: process.env.ROBLOX_UNIVERSE_ID || "ISI_UNIVERSE_ID",

  // Topic MessagingService (harus sama dengan script Roblox)
  ROBLOX_TOPIC: "SaweriaWebhook",

  PORT: process.env.PORT || 3000,
};

// ============================================
// VERIFIKASI SIGNATURE SAWERIA
// ============================================
function verifyWebhookSignature(rawBody, signature) {
  if (!CONFIG.SAWERIA_WEBHOOK_SECRET || CONFIG.SAWERIA_WEBHOOK_SECRET === "ISI_SECRET_WEBHOOK_SAWERIA") {
    console.warn("⚠️  SAWERIA_WEBHOOK_SECRET belum diisi, skip verifikasi");
    return true;
  }

  try {
    const hmac = crypto.createHmac("sha256", CONFIG.SAWERIA_WEBHOOK_SECRET);
    hmac.update(rawBody);
    const expected = hmac.digest("hex");
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
  } catch (e) {
    return false;
  }
}

// ============================================
// KIRIM KE ROBLOX via MessagingService API
// ============================================
async function pushToRoblox(donationData) {
  const url = `https://apis.roblox.com/messaging-service/v1/universes/${CONFIG.ROBLOX_UNIVERSE_ID}/topics/${CONFIG.ROBLOX_TOPIC}`;

  const payload = {
    donor_name: donationData.donator_name || donationData.donor_name || "Anonymous",
    amount: donationData.amount_raw || donationData.amount || 0,
    message: donationData.message || "",
    id: donationData.id || Date.now().toString(),
    created_at: donationData.created_at || new Date().toISOString(),
  };

  console.log("📤 Push ke Roblox:", payload);

  const response = await axios.post(
    url,
    { message: JSON.stringify(payload) },
    {
      headers: {
        "x-api-key": CONFIG.ROBLOX_API_KEY,
        "Content-Type": "application/json",
      },
    }
  );

  console.log("✅ Roblox response:", response.status);
  return response.data;
}

// ============================================
// MIDDLEWARE: simpan raw body untuk verifikasi
// ============================================
app.use(
  express.json({
    verify: (req, res, buf) => {
      req.rawBody = buf.toString();
    },
  })
);

// ============================================
// ENDPOINT HEALTH CHECK
// ============================================
app.get("/", (req, res) => {
  res.json({ status: "ok", message: "Saweria Webhook Server aktif ✅" });
});

app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});

// ============================================
// ENDPOINT WEBHOOK SAWERIA
// ============================================
app.post("/webhook/saweria", async (req, res) => {
  console.log("📥 Webhook masuk dari Saweria");

  // Verifikasi signature (jika ada)
  const signature = req.headers["x-saweria-signature"] || req.headers["x-signature"] || "";
  if (signature && !verifyWebhookSignature(req.rawBody, signature)) {
    console.warn("❌ Signature tidak valid!");
    return res.status(401).json({ error: "Invalid signature" });
  }

  const body = req.body;

  // Validasi data donasi
  if (!body || !body.amount) {
    console.warn("⚠️  Data donasi tidak lengkap:", body);
    return res.status(400).json({ error: "Invalid payload" });
  }

  console.log("💰 Donasi diterima:", {
    nama: body.donator_name,
    amount: body.amount_raw || body.amount,
    message: body.message,
  });

  try {
    await pushToRoblox(body);
    res.json({ success: true, message: "Donasi diteruskan ke Roblox" });
  } catch (err) {
    console.error("❌ Gagal push ke Roblox:", err.response?.data || err.message);
    // Tetap kirim 200 ke Saweria agar tidak retry terus
    res.json({ success: false, error: "Gagal kirim ke Roblox" });
  }
});

// ============================================
// START SERVER
// ============================================
app.listen(CONFIG.PORT, () => {
  console.log(`🚀 Server berjalan di port ${CONFIG.PORT}`);
  console.log(`📡 Webhook URL: http://localhost:${CONFIG.PORT}/webhook/saweria`);
  console.log(`🎮 Roblox Universe: ${CONFIG.ROBLOX_UNIVERSE_ID}`);
});
