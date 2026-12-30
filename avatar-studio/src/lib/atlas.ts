import type { AtlasLayout } from "@ikijs/editor";

export interface DecodedSource {
  id: string;
  name: string;
  bitmap: ImageBitmap;
  width: number;
  height: number;
}

export async function decodeImageFile(
  file: File,
  options?: ImageBitmapOptions,
): Promise<DecodedSource> {
  if (file.type !== "image/png" && file.type !== "image/webp") {
    throw new Error(
      `Format "${file.type || file.name}" tidak didukung. Gunakan file PNG atau WebP.`,
    );
  }
  const bitmap = await createImageBitmap(file, options);
  return {
    id: crypto.randomUUID(),
    name: file.name,
    bitmap,
    width: bitmap.width,
    height: bitmap.height,
  };
}

export function renderAtlas(
  decoded: DecodedSource[],
  layout: AtlasLayout,
): string {
  const canvas = document.createElement("canvas");
  canvas.width = layout.pageWidth;
  canvas.height = layout.pageHeight;

  const ctx = canvas.getContext("2d");
  if (ctx === null) {
    throw new Error("renderAtlas: gagal mendapatkan konteks canvas 2D");
  }

  ctx.clearRect(0, 0, layout.pageWidth, layout.pageHeight);

  const byId = new Map<string, DecodedSource>();
  for (const src of decoded) {
    byId.set(src.id, src);
  }

  const pad = layout.padding;

  for (const placement of layout.placements) {
    const src = byId.get(placement.id);
    if (!src) {
      throw new Error(
        `renderAtlas: sumber gambar tidak ditemukan untuk "${placement.id}"`,
      );
    }

    const { bitmap } = src;
    const { x, y, width: w, height: h } = placement;

    ctx.drawImage(bitmap, x, y, w, h);

    if (pad > 0) {
      ctx.drawImage(bitmap, w - 1, 0, 1, h, x + w, y, pad, h);
      ctx.drawImage(bitmap, 0, h - 1, w, 1, x, y + h, w, pad);
      ctx.drawImage(bitmap, w - 1, h - 1, 1, 1, x + w, y + h, pad, pad);
    }
  }

  const uri = canvas.toDataURL("image/png");
  if (!uri.startsWith("data:image/png")) {
    throw new Error(
      "renderAtlas: atlas gagal diekspor ke PNG (ukuran kanvas terlalu besar atau tidak valid).",
    );
  }
  return uri;
}
