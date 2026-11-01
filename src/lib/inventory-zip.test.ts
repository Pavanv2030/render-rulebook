import { describe, it, expect, vi, afterEach } from "vitest";
import JSZip from "jszip";
import { createInventoryZip } from "./inventory-zip";

afterEach(() => vi.unstubAllGlobals());

function readBlob(blob: Blob): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => reader.result instanceof ArrayBuffer ? resolve(reader.result) : reject(new Error("Invalid ZIP bytes"));
    reader.onerror = reject;
    reader.readAsArrayBuffer(blob);
  });
}

describe("selected session ZIP", () => {
  it("includes all eight selected session files and reports eight completed", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer }));
    const files = Array.from({ length: 8 }, (_, i) => ({ id: String(i), file_name: `${i}.session`, file_path: `inventory/${i}.session` }));
    const progress = vi.fn();
    const blob = await createInventoryZip(files, async path => path, progress);
    const zip = await JSZip.loadAsync(await readBlob(blob));
    expect(Object.keys(zip.files)).toEqual(files.map(f => f.file_name));
    expect(progress).toHaveBeenLastCalledWith(8, 8);
  });
  it("preserves both files when their names match", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => new Uint8Array([7]).buffer }));
    const blob = await createInventoryZip(["IN", "US"].map(id => ({ id, file_name: "same.session", file_path: id })), async path => path, vi.fn());
    const zip = await JSZip.loadAsync(await readBlob(blob));
    expect(Object.keys(zip.files)).toEqual(["same.session", "same_2.session"]);
  });
  it("does not return a partial ZIP when a file download fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));
    await expect(createInventoryZip([{ id: "1", file_name: "1.session", file_path: "1" }], async path => path, vi.fn())).rejects.toThrow("Could not download");
  });
});