/**
 * Auto-update via Tauri Updater + GitHub Releases.
 *
 * The update manifest (latest.json) and its signature are produced by
 * CI (see .github/workflows/release.yml and RELEASE.md). Until the
 * publisher fills in `plugins.updater.pubkey` in tauri.conf.json,
 * check() fails — the settings UI reports that honestly instead of
 * pretending to check.
 */
export interface UpdateInfo {
  version: string;
  notes?: string;
}

export async function getAppVersion(): Promise<string | null> {
  try {
    const { getVersion } = await import("@tauri-apps/api/app");
    return await getVersion();
  } catch {
    return null;
  }
}

export async function checkForUpdate(): Promise<UpdateInfo | null> {
  const { check } = await import("@tauri-apps/plugin-updater");
  const update = await check();
  if (!update) return null;
  return { version: update.version, notes: update.body ?? undefined };
}

export async function installUpdate(onProgress: (pct: number) => void): Promise<void> {
  const { check } = await import("@tauri-apps/plugin-updater");
  const update = await check();
  if (!update) return;
  let total = 0;
  let done = 0;
  await update.downloadAndInstall((e) => {
    if (e.event === "Started") total = e.data.contentLength ?? 0;
    if (e.event === "Progress") {
      done += e.data.chunkLength;
      if (total > 0) onProgress(Math.round((done / total) * 100));
    }
  });
  const { relaunch } = await import("@tauri-apps/plugin-process");
  await relaunch();
}
