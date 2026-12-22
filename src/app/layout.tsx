import type { Metadata, Viewport } from "next";
import { Cairo, Poppins } from "next/font/google";
import { ServiceWorker } from "@/components/service-worker";
import { getI18n } from "@/lib/i18n";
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

// Runs before the first paint: the intro plays once per app session (and never for
// anyone who asks for less motion), so later loads must hide it before it is drawn.
const introCheck = `try{if(sessionStorage.getItem("dgv-intro")||matchMedia("(prefers-reduced-motion: reduce)").matches)document.documentElement.dataset.intro="seen"}catch(e){}`;

// English (LTR) is the primary language; Arabic (RTL) is chosen per device in Settings.
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { lang, dir } = await getI18n();

  return (
    // suppressHydrationWarning: introCheck may add data-intro to <html> before React loads.
    <html lang={lang} dir={dir} className={`${poppins.variable} ${cairo.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: introCheck }} />
      </head>
      <body className="antialiased">
        {children}
        <ServiceWorker />
      </body>
    </html>
  );
}
