/**
 * OS autostart （开机自启）, via tauri-plugin-autostart.
 * Returns null outside Tauri (browser dev) so the settings UI can
 * disable the toggle instead of pretending it works.
 */
export async function getAutostart(): Promise<boolean | null> {
  try {
    const m = await import("@tauri-apps/plugin-autostart");
    return await m.isEnabled();
  } catch {
    return null;
  }
}

export async function setAutostart(on: boolean): Promise<boolean> {
  try {
    const m = await import("@tauri-apps/plugin-autostart");
    if (on) await m.enable();
    else await m.disable();
    return true;
  } catch {
    return false;
  }
}
