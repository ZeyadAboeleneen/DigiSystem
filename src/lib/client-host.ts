// The clients' pages live on their own address (CLIENT_URL), apart from the app's (APP_URL).
// Used by the proxy too, so nothing here may touch the database.

/** The clients' address, or null while it isn't set (or is wrongly the app's own address). */
export function clientOrigin(): URL | null {
  try {
    const url = new URL(process.env.CLIENT_URL ?? "");
    if (process.env.APP_URL && new URL(process.env.APP_URL).host === url.host) return null;
    return url;
  } catch {
    return null;
  }
}
