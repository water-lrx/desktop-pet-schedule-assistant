/**
 * Normalize dropped files into one shape, from either source:
 * - Tauri native drag-drop gives file *paths* -> the Rust command
 *   `read_dropped_files` reads them (text for .txt/.md/.ics,
 *   data URL for images).
 * - Browser dev / panel file picker gives File objects -> read here.
 */
export interface NormalizedDrop {
  name: string;
  kind: "text" | "ics" | "image" | "unsupported";
  text?: string;
  dataUrl?: string;
  error?: string;
}

interface RustDroppedFile {
  name: string;
  kind: string;
  text: string | null;
  data_url: string | null;
  error: string | null;
}

export async function fromTauriPaths(paths: string[]): Promise<NormalizedDrop[]> {
  const { invoke } = await import("@tauri-apps/api/core");
  const raw = await invoke<RustDroppedFile[]>("read_dropped_files", { paths });
  return raw.map((f) => ({
    name: f.name,
    kind: (["text", "ics", "image"].includes(f.kind) ? f.kind : "unsupported") as NormalizedDrop["kind"],
    text: f.text ?? undefined,
    dataUrl: f.data_url ?? undefined,
    error: f.error ?? undefined,
  }));
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}

export async function fromBrowserFile(file: File): Promise<NormalizedDrop> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".txt") || lower.endsWith(".md")) {
    return { name: file.name, kind: "text", text: await file.text() };
  }
  if (lower.endsWith(".ics")) {
    return { name: file.name, kind: "ics", text: await file.text() };
  }
  if (file.type.startsWith("image/")) {
    return { name: file.name, kind: "image", dataUrl: await fileToDataUrl(file) };
  }
  return { name: file.name, kind: "unsupported", error: `暂不支持 ${file.name}` };
}
