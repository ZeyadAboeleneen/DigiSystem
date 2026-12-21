import type { MetadataRoute } from "next";

// Spec §1/§10: installable from Safari, full screen, own icon, dark navy chrome.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Digitiva OS",
    short_name: "Digitiva",
    description: "Digitiva's internal operating system",
    lang: "en",
    dir: "ltr",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0d1426",
    theme_color: "#0d1426",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
