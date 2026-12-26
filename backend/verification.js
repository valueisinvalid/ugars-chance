import {
  createHmac,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from "node:crypto";
import { isIP } from "node:net";

export function resend(env = process.env, send = fetch) {
  const { RESEND_API_KEY: key, MAIL_FROM: from } = env;
  if (!key || !from) return null;
  return async (to, code) => {
    const response = await send("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
      },
      redirect: "error",
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify({
        from,
        to: [to],
        subject: "Ugar’s Chance · E-posta doğrulama",
        text:
          "Hesabını oluşturmak için şu kodu gir\n\n" +
          code +
          "\n\nKod 10 dakika geçerlidir. Kimseyle paylaşma. Hesap açmayı sen istemediysen bu mesajı yok say.",
      }),
    });
    if (!response.ok) throw new Error("Mail delivery failed");
  };
}

export function clientAddress(req) {
  const ip = req.headers["cf-connecting-ip"];
  // Only enable in the deployment bound to loopback behind cloudflared.
  return process.env.TRUST_CLOUDFLARE === "1" &&
    typeof ip === "string" &&
    isIP(ip)
    ? ip
    : req.socket.remoteAddress;
}

function fail(status, message) {
  throw Object.assign(Error(message), { status });
}

// Single-process SQLite deployment. Restarting invalidates pending challenges.
// No passwords or verification codes are stored for unconfirmed accounts.
export function verification(deliver, rate, now = Date.now) {
  const secret = randomBytes(32);
  const pending = new Map();
  const digest = (id, code) =>
    createHmac("sha256", secret)
      .update(id + ":" + code)
      .digest();
  async function issue(input, ip) {
    if (!deliver)
      fail(503, "Email verification is unavailable. Please try again later.");
    const email = typeof input === "string" ? input.trim().toLowerCase() : "";
    if (
      email.length > 254 ||
      !/^[a-z0-9_+.-]{1,64}@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(email) ||
      email.includes("..") ||
      email.startsWith(".") ||
      email.includes(".@")
    )
      fail(400, "Enter a valid email address.");
    rate("mail-ip:" + ip, 5);
    rate("mail:" + email, 1);
    rate("mail-total", 30);
    rate("mail-daily:" + email, 10, 86400000);
    for (const [key, entry] of pending)
      if (entry.expires <= now()) pending.delete(key);
    const id = randomBytes(24).toString("hex");
    const code = String(randomInt(100000000)).padStart(8, "0");
    try {
      await deliver(email, code);
    } catch {
      fail(503, "Could not send the email. Try again in a minute.");
    }
    for (const [key, entry] of pending)
      if (entry.email === email) pending.delete(key);
    pending.set(id, {
      email,
      value: digest(id, code),
      expires: now() + 600000,
      left: 5,
    });
    return { challenge: id };
  }
  function check(id, code) {
    const entry = pending.get(id);
    if (entry && entry.expires > now()) {
      if (--entry.left <= 0) pending.delete(id);
      if (
        typeof code === "string" &&
        /^\d{8}$/.test(code) &&
        timingSafeEqual(entry.value, digest(id, code))
      ) {
        pending.delete(id);
        return entry.email;
      }
    }
    fail(
      400,
      "Invalid or expired code. Check the latest email or request another code.",
    );
  }
  return { issue, check };
}
