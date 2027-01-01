export const MAX_RECEIPTS = 3;
const MAX_LENGTH = 300_000;
const prefix = "data:image/jpeg;base64,";

export function validReceipts(values: unknown): values is string[] {
  return Array.isArray(values) && values.length <= MAX_RECEIPTS && values.every(value => {
    if (typeof value !== "string" || value.length > MAX_LENGTH || !value.startsWith(prefix + "/9j/")) return false;
    const encoded = value.slice(prefix.length);
    if (encoded.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) return false;
    return atob(encoded.slice(-8)).endsWith("\xff\xd9");
  });
}

export async function compressReceipt(file: File): Promise<string> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 15 * 1024 * 1024)
    throw new Error("اختر صورة JPG أو PNG أو WebP بحجم لا يتجاوز 15 ميجابايت.");
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx || !bitmap.width || !bitmap.height) throw new Error();
    for (const edge of [1600, 1280, 1024, 800, 640]) {
      const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const result = canvas.toDataURL("image/jpeg", edge >= 1280 ? 0.83 : 0.75);
      if (validReceipts([result])) return result;
    }
    throw new Error();
  } finally {
    bitmap.close();
  }
}
