import "server-only";
import nodemailer from "nodemailer";

/**
 * Sends the 6-digit login code (spec §9).
 * Without SMTP_HOST (development) the code is printed to the server log instead.
 */
export async function sendLoginCode(to: string, code: string) {
  const host = process.env.SMTP_HOST;
  if (!host) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("SMTP_HOST is not configured");
    }
    console.info(`[dev] login code for ${to}: ${code}`);
    return;
  }

  const port = Number(process.env.SMTP_PORT || 465);
  const transport = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });

  await transport.sendMail({
    from: process.env.MAIL_FROM,
    to,
    subject: `${code} — كود الدخول لـ Digitiva OS`,
    text: `كود الدخول: ${code}\nصالح لمدة 10 دقايق. لو مش انت اللي طلبته، تجاهل الرسالة.`,
    html: `<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;background:#0d1426;color:#fbfbfb;padding:28px;border-radius:16px">
      <p style="margin:0 0 12px;color:#9aa6c1">كود الدخول لـ Digitiva OS</p>
      <p style="margin:0 0 16px;font-size:34px;letter-spacing:8px;font-weight:700">${code}</p>
      <p style="margin:0;color:#9aa6c1;font-size:13px">صالح لمدة 10 دقايق. لو مش انت اللي طلبته، تجاهل الرسالة.</p>
    </div>`,
  });
}
