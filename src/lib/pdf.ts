import "server-only";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { Browser } from "playwright-core";

// PDFs (spec §4.12): HTML rendered by headless Chromium, with Cairo and Poppins embedded so
// Arabic is shaped correctly. Documents are light (paper), unlike the app (§7.1).
// The browser comes from CHROMIUM_PATH, or a Chrome/Edge/Chromium already on the machine.

const CANDIDATES = [
  process.env.CHROMIUM_PATH,
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "/usr/bin/google-chrome",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].filter(Boolean) as string[];

export function chromiumPath() {
  return CANDIDATES.find((p) => existsSync(p)) ?? null;
}

let browserPromise: Promise<Browser> | null = null;

async function browser() {
  const exe = chromiumPath();
  if (!exe) throw new Error("No Chromium found. Set CHROMIUM_PATH.");
  if (!browserPromise) {
    const { chromium } = await import("playwright-core");
    browserPromise = chromium.launch({ executablePath: exe, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
    browserPromise.then((b) => b.on("disconnected", () => (browserPromise = null))).catch(() => (browserPromise = null));
  }
  return browserPromise;
}

// ───────── fonts, embedded once per process ─────────

let fontCss: string | null = null;

function fontFace(family: string, file: string, weight: number, range?: string) {
  const p = path.join(process.cwd(), "node_modules", "@fontsource", family.toLowerCase(), "files", file);
  if (!existsSync(p)) return "";
  const b64 = readFileSync(p).toString("base64");
  return `@font-face{font-family:'${family}';font-weight:${weight};font-style:normal;src:url(data:font/woff2;base64,${b64}) format('woff2');${range ? `unicode-range:${range};` : ""}}`;
}

export function embeddedFonts() {
  if (fontCss !== null) return fontCss;
  const arabic = "U+0600-06FF,U+0750-077F,U+0870-08FF,U+FB50-FDFF,U+FE70-FEFF,U+200C-200E";
  fontCss = [
    fontFace("Poppins", "poppins-latin-400-normal.woff2", 400),
    fontFace("Poppins", "poppins-latin-600-normal.woff2", 600),
    fontFace("Poppins", "poppins-latin-700-normal.woff2", 700),
    fontFace("Cairo", "cairo-arabic-400-normal.woff2", 400, arabic),
    fontFace("Cairo", "cairo-arabic-700-normal.woff2", 700, arabic),
    fontFace("Cairo", "cairo-latin-400-normal.woff2", 400),
    fontFace("Cairo", "cairo-latin-700-normal.woff2", 700),
  ].join("\n");
  return fontCss;
}

/** The Digitiva logo for light paper, as a data URL. */
export function logoDataUrl() {
  const p = path.join(process.cwd(), "public", "brand", "logo-on-light.webp");
  return existsSync(p) ? `data:image/webp;base64,${readFileSync(p).toString("base64")}` : "";
}

/** Printed at the bottom of every page of an Arabic contract: both signatures and the page number. */
const signedFooter = () => `<style>${embeddedFonts()}</style>
<div dir="rtl" style="width:100%;margin:0 14mm;padding-top:4px;border-top:1px solid #E3E8EF;display:flex;justify-content:space-between;font-family:'Cairo','Poppins',sans-serif;font-size:8px;color:#4a5468">
<span>توقيع الطرف الأول: ............</span><span>صفحة <span class="pageNumber"></span> من <span class="totalPages"></span></span><span>توقيع الطرف الثاني: ............</span></div>`;

/** HTML document → PDF bytes (A4). */
export async function renderPdf(html: string) {
  const signed = html.includes('<html lang="ar"') && html.includes('<div class="contract">');
  const b = await browser();
  const page = await b.newPage();
  try {
    // No network: everything (fonts, logo) is inline, and a template can't fetch anything.
    await page.route("**/*", (route) => (route.request().url().startsWith("data:") ? route.continue() : route.abort()));
    await page.setContent(html, { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);
    const footer = signed ? { displayHeaderFooter: true, headerTemplate: "<span></span>", footerTemplate: signedFooter() } : {};
    return await page.pdf({ ...footer, format: "A4", printBackground: true, margin: { top: html.includes('<div class="compact">') ? "9mm" : "16mm", bottom: "16mm", left: "14mm", right: "14mm" } });
  } finally {
    await page.close();
  }
}

export function pdfResponse(bytes: Uint8Array, filename: string, inline = true) {
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${filename.replace(/[^\w.-]/g, "_")}"`,
      "Cache-Control": "private, no-store",
    },
  });
}

export const escapeHtml = (s: unknown) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
