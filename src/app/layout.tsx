import type { Metadata, Viewport } from "next";
import { Cairo, Poppins } from "next/font/google";
import { ServiceWorker } from "@/components/service-worker";
import "./globals.css";

// Brand fonts (spec §7.1): Poppins for Latin and numbers, Cairo for Arabic.
// next/font self-hosts them at build time — no request to Google from the phone.
const poppins = Poppins({
  subsets: ["latin"],
  weight: ["400", "600", "700"],
  variable: "--font-poppins",
  display: "swap",
});
const cairo = Cairo({
  subsets: ["arabic", "latin"],
  weight: ["400", "600", "700"],
  variable: "--font-cairo",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Digitiva OS", template: "%s · Digitiva OS" },
  applicationName: "Digitiva OS",
  robots: { index: false, follow: false },
  appleWebApp: {
    capable: true,
    title: "Digitiva",
    statusBarStyle: "black-translucent",
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#0d1426",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" className={`${poppins.variable} ${cairo.variable}`}>
      <body className="antialiased">
        {children}
        <ServiceWorker />
      </body>
    </html>
  );
}
