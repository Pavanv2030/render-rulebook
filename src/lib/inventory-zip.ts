import JSZip from "jszip";

export interface SessionFile { id: string; file_name: string; file_path: string }

export async function createInventoryZip(
  files: SessionFile[],
  getUrl: (path: string) => Promise<string>,
  onProgress: (completed: number, total: number) => void,
) {
  if (files.length === 0) throw new Error("Select at least one session file.");
  const zip = new JSZip();
  const names = new Set<string>();
  for (const [index, file] of files.entries()) {
    const url = await getUrl(file.file_path);
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Could not download ${file.file_name}. Please try again.`);
    const bytes = await response.arrayBuffer();
    if (!bytes.byteLength) throw new Error(`${file.file_name} is empty. ZIP download cancelled.`);
    const base = file.file_name.split(/[\\/]/).pop() || "account.session";
    let name = base;
    let suffix = 2;
    while (names.has(name)) { name = `${base.replace(/\.session$/i, "")}_${suffix++}.session`; }
    names.add(name);
    zip.file(name, bytes);
    onProgress(index + 1, files.length);
  }
  return zip.generateAsync({ type: "blob", compression: "STORE" });
}

export function saveInventoryZip(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}