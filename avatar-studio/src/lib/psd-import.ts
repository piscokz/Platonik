import { readPsd } from "ag-psd";

export const MAX_PSD_MEGAPIXELS = 64;
export const MAX_PSD_TOTAL_MEGAPIXELS = 256;

export interface PsdHeader {
  version: number;
  channels: number;
  width: number;
  height: number;
  bitsPerChannel: number;
  colorMode: number;
}

export interface PsdLayerLike {
  name?: string;
  left?: number;
  top?: number;
  right?: number;
  bottom?: number;
  hidden?: boolean;
  children?: PsdLayerLike[];
  imageData?: {
    width: number;
    height: number;
    data: Uint8ClampedArray | Uint8Array | Uint16Array | Float32Array;
  };
}

const COLOR_MODE_NAMES: Record<number, string> = {
  0: "Bitmap",
  1: "Grayscale",
  2: "Indexed",
  3: "RGB",
  4: "CMYK",
  7: "Multichannel",
  8: "Duotone",
  9: "Lab",
};

export function compositeLayerPixels(
  layerData: Uint8ClampedArray | Uint8Array,
  layerW: number,
  layerH: number,
  left: number,
  top: number,
  docW: number,
  docH: number,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(docW * docH * 4);
  if (layerW === 0 || layerH === 0) return out;

  const dxStart = Math.max(0, left);
  const dyStart = Math.max(0, top);
  const dxEnd = Math.min(docW, left + layerW);
  const dyEnd = Math.min(docH, top + layerH);

  if (dxEnd <= dxStart || dyEnd <= dyStart) return out;

  const sxOffset = dxStart - left;
  const syOffset = dyStart - top;
  const copyW = dxEnd - dxStart;

  for (let row = 0; row < dyEnd - dyStart; row++) {
    const sy = syOffset + row;
    const dy = dyStart + row;
    const srcRowStart = (sy * layerW + sxOffset) * 4;
    const dstRowStart = (dy * docW + dxStart) * 4;
    out.set(
      layerData.subarray(srcRowStart, srcRowStart + copyW * 4),
      dstRowStart,
    );
  }

  return out;
}

export function parsePsdHeader(buffer: ArrayBuffer): PsdHeader {
  if (buffer.byteLength < 26) {
    throw new Error(
      `psd import: file terlalu kecil (${buffer.byteLength} bytes, minimal 26 bytes)`,
    );
  }
  const view = new DataView(buffer);
  const sig = String.fromCharCode(
    view.getUint8(0),
    view.getUint8(1),
    view.getUint8(2),
    view.getUint8(3),
  );
  if (sig !== "8BPS") {
    throw new Error(`psd import: bukan file PSD valid (signature "${sig}")`);
  }
  return {
    version: view.getUint16(4, false),
    channels: view.getUint16(12, false),
    height: view.getUint32(14, false),
    width: view.getUint32(18, false),
    bitsPerChannel: view.getUint16(22, false),
    colorMode: view.getUint16(24, false),
  };
}

export function validatePsdHeader(header: Omit<PsdHeader, "channels">): void {
  if (header.version !== 1) {
    throw new Error(
      `psd import: versi PSD ${header.version} tidak didukung; gunakan PSD v1 (bukan PSB).`,
    );
  }
  if (header.colorMode !== 3) {
    const label = COLOR_MODE_NAMES[header.colorMode] ?? String(header.colorMode);
    throw new Error(
      `psd import: mode warna ${label} tidak didukung; gunakan mode RGB.`,
    );
  }
  if (header.bitsPerChannel !== 8) {
    throw new Error(
      `psd import: kedalaman warna ${header.bitsPerChannel}-bit tidak didukung; gunakan 8-bit.`,
    );
  }
  if (header.width * header.height > MAX_PSD_MEGAPIXELS * 1_000_000) {
    throw new Error(
      `psd import: ukuran ${header.width}x${header.height} melebihi batas ${MAX_PSD_MEGAPIXELS} MP.`,
    );
  }
}

function flattenVisibleLayers(layers: PsdLayerLike[]): PsdLayerLike[] {
  const result: PsdLayerLike[] = [];
  for (const layer of layers) {
    if (layer.hidden) continue;
    if (layer.children && layer.children.length > 0) {
      result.push(...flattenVisibleLayers(layer.children));
    } else {
      result.push(layer);
    }
  }
  return result;
}

export async function decodePsdLayers(
  file: File,
): Promise<{ fileName: string; bitmap: ImageBitmap }[]> {
  try {
    const buffer = await file.arrayBuffer();
    const header = parsePsdHeader(buffer);
    validatePsdHeader(header);

    // Quick preflight check without decoding pixels
    const preview = readPsd(buffer, {
      skipLayerImageData: true,
      skipCompositeImageData: true,
      skipThumbnail: true,
    });
    const previewLayers = flattenVisibleLayers(preview.children ?? []);
    if (previewLayers.length === 0) {
      throw new Error("psd import: tidak ada layer terlihat di dalam file PSD.");
    }
    const totalPixels = previewLayers.length * header.width * header.height;
    if (totalPixels > MAX_PSD_TOTAL_MEGAPIXELS * 1_000_000) {
      throw new Error(
        `psd import: total piksel (${Math.round(totalPixels / 1_000_000)} MP) melebihi batas ${MAX_PSD_TOTAL_MEGAPIXELS} MP.`,
      );
    }

    const psd = readPsd(buffer, {
      useImageData: true,
      skipCompositeImageData: true,
      skipThumbnail: true,
    });

    const visibleLayers = flattenVisibleLayers(psd.children ?? []);
    const out: { fileName: string; bitmap: ImageBitmap }[] = [];

    try {
      for (const layer of visibleLayers) {
        const rawName = (layer.name ?? "").trim();
        if (!rawName || !layer.imageData) continue;

        const fileName = rawName.toLowerCase().endsWith(".png")
          ? rawName
          : `${rawName}.png`;

        const imgData = layer.imageData;
        const data8 = imgData.data as Uint8ClampedArray | Uint8Array;
        const full = compositeLayerPixels(
          data8,
          imgData.width,
          imgData.height,
          layer.left ?? 0,
          layer.top ?? 0,
          psd.width,
          psd.height,
        );

        const imageData = new ImageData(
          new Uint8ClampedArray(
            full.buffer as ArrayBuffer,
            full.byteOffset,
            full.length,
          ),
          psd.width,
          psd.height,
        );

        const bitmap = await createImageBitmap(imageData, {
          premultiplyAlpha: "none",
          imageOrientation: "none",
        });
        out.push({ fileName, bitmap });
      }
    } catch (err) {
      for (const item of out) {
        item.bitmap.close();
      }
      throw err;
    }

    if (out.length === 0) {
      throw new Error(
        "psd import: tidak ada layer berisi piksel yang dapat dibaca.",
      );
    }

    return out;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.startsWith("psd import:")) throw err;
    throw new Error(`psd import: ${msg}`);
  }
}
