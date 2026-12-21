// Builds every PWA/favicon size and the compressed logo from the brand files in public/brand.
// Run: npm run icons
import sharp from "sharp";
import { mkdir } from "node:fs/promises";

const NAVY = { r: 13, g: 20, b: 38, alpha: 1 };
const mark = "public/brand/mark-navy.jpg"; // full-colour hexagon on navy, square

await mkdir("public/icons", { recursive: true });

// The navy mark already has ~17% padding, which fits the maskable safe zone.
for (const [size, out] of [
  [192, "public/icons/icon-192.png"],
  [512, "public/icons/icon-512.png"],
  [512, "public/icons/maskable-512.png"],
  [180, "src/app/apple-icon.png"],
  [64, "src/app/icon.png"],
]) {
  await sharp(mark).resize(size, size).flatten({ background: NAVY }).png({ compressionLevel: 9 }).toFile(out);
}

// Wordmark for dark screens: 270 KB PNG → small WebP, keeping transparency.
await sharp("public/brand/logo-on-dark.png").resize({ width: 480 }).webp({ quality: 86 }).toFile("public/brand/logo-on-dark.webp");
await sharp("public/brand/logo-on-light.png").resize({ width: 480 }).webp({ quality: 86 }).toFile("public/brand/logo-on-light.webp");

console.log("icons and logos written");
