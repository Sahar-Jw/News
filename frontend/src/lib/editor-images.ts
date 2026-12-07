/**
 * Pictures put into a rich text are NOT uploaded when they are chosen / dropped / pasted: the editor shows them from the browser (a blob: address)
 * and they are uploaded when the form is submitted (api.ts calls resolveEditorImages on every request), their blob: address is then replaced by
 * the real one. A picture removed from the text before saving is never uploaded.
 */
const pending = new Map<string, File>(); // blob: address -> the chosen file, not uploaded yet
const uploaded = new Map<string, string>(); // blob: address -> real address (kept: a failed save can be repeated without uploading twice)

/** The editor's upload adapter calls this: remember the file, give back the address to show. */
export function holdEditorImage(file: File): string {
  const url = URL.createObjectURL(file);
  pending.set(url, file);
  return url;
}

const BLOB_RE = /blob:[^\s"'<>)\\]+/g;

export const hasEditorImages = (): boolean => pending.size > 0 || uploaded.size > 0;

/** Replaces every held picture inside `text` (HTML or JSON) with its uploaded address, uploading it first when needed. */
export async function resolveEditorImages(text: string, send: (file: File) => Promise<string>): Promise<string> {
  const found = [...new Set(text.match(BLOB_RE) ?? [])].filter((u) => pending.has(u) || uploaded.has(u));
  if (!found.length) return text;
  let out = text;
  for (const u of found) {
    let real = uploaded.get(u);
    if (!real) {
      real = await send(pending.get(u)!); // a failure stops the save with its message; the other pictures stay held
      uploaded.set(u, real);
      pending.delete(u);
    }
    out = out.split(u).join(real);
  }
  return out;
}
