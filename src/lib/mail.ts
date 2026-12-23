import "server-only";
import nodemailer from "nodemailer";

/**
 * Sends the 6-digit login code (spec §9).
 * Without SMTP_HOST or SMTP_PASS (development) the code is printed to the server log instead.
 */
export async function sendLoginCode(to: string, code: string) {
  const host = process.env.SMTP_HOST;
  if (!host || !process.env.SMTP_PASS) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("SMTP_HOST or SMTP_PASS is not configured");
    }
    console.info(`[dev] login code for ${to}: ${code}`);
    return;
  }

  const port = Number(process.env.SMTP_PORT || 465);
  const transport = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    // Other ports start unencrypted: never send the password unless the connection turns secure.
    requireTLS: port !== 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });

  await transport.sendMail({
    from: process.env.MAIL_FROM,
    to,
    // Sent before we know the reader's language, so English first with an Arabic line.
    subject: `${code} — Digitiva OS sign-in code`,
    text: `Your sign-in code: ${code}\nValid for 10 minutes. If you didn't ask for it, ignore this email.\n\nكود الدخول: ${code} — صالح لمدة 10 دقايق.`,
    html: `<div style="font-family:Arial,Tahoma,sans-serif;background:#0d1426;color:#fbfbfb;padding:28px;border-radius:16px">
      <p style="margin:0 0 12px;color:#9aa6c1">Your Digitiva OS sign-in code</p>
      <p style="margin:0 0 16px;font-size:34px;letter-spacing:8px;font-weight:700">${code}</p>
      <p style="margin:0;color:#9aa6c1;font-size:13px">Valid for 10 minutes. If you didn't ask for it, ignore this email.</p>
      <p dir="rtl" style="margin:16px 0 0;color:#9aa6c1;font-size:13px">كود الدخول لـ Digitiva OS — صالح لمدة 10 دقايق.</p>
    </div>`,
  });
}
