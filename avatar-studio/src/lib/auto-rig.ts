import {
  EDITOR_VERSION,
  EditorDocument,
  createLayerSetMeasurer,
  generateIkiFromLayerSet,
  packAtlas,
  parseLayerRoles,
  partIdsOfRole,
  uvRectFor,
  type AtlasAssignment,
  type AtlasSource,
  type LayerSetMeasurement,
} from "@ikijs/editor";
import type { IkiModel } from "@ikijs/format";
import { renderAtlas, type DecodedSource } from "./atlas";
import { decodePsdLayers } from "./psd-import";

export const MAX_PNG_LAYERS = 64;
export const MAX_PNG_LAYER_DIM = 4096;
export const MAX_PNG_TOTAL_MEGAPIXELS = 256;

export interface DecodedLayerEntry {
  fileName: string;
  bitmap: ImageBitmap;
}

function bitmapRgba(bitmap: ImageBitmap): Uint8ClampedArray {
  const { width, height } = bitmap;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("auto-rig: konteks canvas 2D tidak tersedia.");
  }
  ctx.drawImage(bitmap, 0, 0);
  return ctx.getImageData(0, 0, width, height).data;
}

async function cropBitmap(
  bitmap: ImageBitmap,
  bbox: { x: number; y: number; w: number; h: number },
): Promise<ImageBitmap> {
  return createImageBitmap(bitmap, bbox.x, bbox.y, bbox.w, bbox.h, {
    premultiplyAlpha: "none",
    imageOrientation: "none",
  });
}

function buildLayerInputs(decoded: DecodedLayerEntry[]): LayerSetMeasurement {
  if (decoded.length === 0) {
    throw new Error("Pilih minimal 4 layer dasar (face, eye_L, eye_R, mouth).");
  }

  const canvasW = decoded[0].bitmap.width;
  const canvasH = decoded[0].bitmap.height;

  for (const { fileName, bitmap } of decoded) {
    if (bitmap.width !== canvasW || bitmap.height !== canvasH) {
      throw new Error(
        `Ukuran layer "${fileName}" (${bitmap.width}×${bitmap.height}) berbeda dengan kanvas (${canvasW}×${canvasH}). Semua layer wajib berukuran sama.`,
      );
    }
  }

  const rolePairs = parseLayerRoles(decoded.map((d) => d.fileName));
  const roleByFileName = new Map<string, string>(
    rolePairs.map(({ role, fileName }) => [fileName, role]),
  );

  const measurer = createLayerSetMeasurer({ width: canvasW, height: canvasH });
  for (const { fileName, bitmap } of decoded) {
    const role = roleByFileName.get(fileName)!;
    if (measurer.add({ role, fileName, rgba: bitmapRgba(bitmap) }) === null) {
      throw new Error(
        `Layer "${fileName}" (peran: ${role}) kosong setelah pengecekan transparansi.`,
      );
    }
  }

  return measurer.finish();
}

function toAtlasSource(src: DecodedSource): AtlasSource {
  return { id: src.id, width: src.width, height: src.height };
}

export async function autoRigFromDecodedLayers(
  decodedList: DecodedLayerEntry[],
  modelName: string,
): Promise<{ model: IkiModel; roleCount: number }> {
  const cropBitmaps: ImageBitmap[] = [];
  try {
    const { layers, turnOptions } = buildLayerInputs(decodedList);

    const decodedByName = new Map(
      decodedList.map((d) => [d.fileName, d.bitmap]),
    );

    const crops: DecodedSource[] = [];
    for (const layer of layers) {
      const src = decodedByName.get(layer.fileName);
      if (!src) {
        throw new Error(`Bitmap untuk "${layer.fileName}" tidak ditemukan.`);
      }
      for (const partId of partIdsOfRole(layer.role)) {
        const cropped = await cropBitmap(src, layer.bbox);
        cropBitmaps.push(cropped);
        crops.push({
          id: partId,
          name: layer.fileName,
          bitmap: cropped,
          width: layer.cropW,
          height: layer.cropH,
        });
      }
    }

    const model = generateIkiFromLayerSet(
      layers,
      { width: layers[0].canvasW, height: layers[0].canvasH },
      turnOptions,
    );
    model.name = modelName.trim() || "Avatar Baru";
    model.generator = {
      tool: "platonik-avatar-studio@1.0.0",
      rigger: `@ikijs/editor@${EDITOR_VERSION}`,
    };

    const doc = new EditorDocument(model);
    const layout = packAtlas(crops.map(toAtlasSource));
    const dataUri = renderAtlas(crops, layout);

    const partTextureAssignments: AtlasAssignment[] = [];
    for (const crop of crops) {
      const placement = layout.placements.find((p) => p.id === crop.id);
      if (!placement) {
        throw new Error(`Atlas placement untuk part "${crop.id}" tidak ditemukan.`);
      }
      partTextureAssignments.push({
        partId: crop.id,
        uv: uvRectFor(placement, {
          width: layout.pageWidth,
          height: layout.pageHeight,
        }),
      });
    }

    doc.applyAtlas({
      textures: [{ source: dataUri }],
      partTextureAssignments,
    });

    return {
      model: doc.toIkiModel(),
      roleCount: layers.length,
    };
  } finally {
    for (const bmp of cropBitmaps) {
      bmp.close();
    }
    for (const entry of decodedList) {
      entry.bitmap.close();
    }
  }
}

export async function autoRigFromFiles(
  files: File[],
  modelName?: string,
): Promise<{ model: IkiModel; roleCount: number }> {
  if (files.length === 0) {
    throw new Error("Belum ada file yang dipilih.");
  }

  // PSD single-file path
  if (files.length === 1 && files[0].name.toLowerCase().endsWith(".psd")) {
    const decoded = await decodePsdLayers(files[0]);
    const derivedName =
      modelName?.trim() || files[0].name.replace(/\.psd$/i, "") || "Avatar PSD";
    return autoRigFromDecodedLayers(decoded, derivedName);
  }

  // Multi-PNG/WebP layer set path
  if (files.length > MAX_PNG_LAYERS) {
    throw new Error(
      `Terlalu banyak layer (${files.length}). Maksimal ${MAX_PNG_LAYERS} file.`,
    );
  }

  const decoded: DecodedLayerEntry[] = [];
  let totalPixels = 0;

  try {
    for (const file of files) {
      const lower = file.name.toLowerCase();
      if (!lower.endsWith(".png") && !lower.endsWith(".webp")) {
        throw new Error(
          `File "${file.name}" tidak didukung. Unggah satu .psd atau kumpulan .png/.webp.`,
        );
      }
      const bitmap = await createImageBitmap(file, {
        premultiplyAlpha: "none",
        imageOrientation: "none",
      });
      if (
        bitmap.width > MAX_PNG_LAYER_DIM ||
        bitmap.height > MAX_PNG_LAYER_DIM
      ) {
        bitmap.close();
        throw new Error(
          `Resolusi "${file.name}" (${bitmap.width}×${bitmap.height}) melebihi batas ${MAX_PNG_LAYER_DIM} px.`,
        );
      }
      totalPixels += bitmap.width * bitmap.height;
      if (totalPixels > MAX_PNG_TOTAL_MEGAPIXELS * 1_000_000) {
        bitmap.close();
        throw new Error(
          `Total ukuran piksel melebihi batas ${MAX_PNG_TOTAL_MEGAPIXELS} MP.`,
        );
      }
      decoded.push({ fileName: file.name, bitmap });
    }
  } catch (err) {
    for (const entry of decoded) {
      entry.bitmap.close();
    }
    throw err;
  }

  return autoRigFromDecodedLayers(decoded, modelName?.trim() || "Avatar Kustom");
}

export const SAMPLE_LAYER_FILES = [
  "face.png",
  "eye_L.png",
  "eye_R.png",
  "mouth.png",
  "hair_back.png",
] as const;

export async function autoRigFromSampleLayers(): Promise<{
  model: IkiModel;
  roleCount: number;
}> {
  const decoded: DecodedLayerEntry[] = [];
  try {
    for (const fileName of SAMPLE_LAYER_FILES) {
      const url = `${import.meta.env.BASE_URL}sample-layers/${fileName}`;
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error(`Gagal memuat layer sampel "${fileName}" (${res.status}).`);
      }
      const blob = await res.blob();
      const bitmap = await createImageBitmap(blob, {
        premultiplyAlpha: "none",
        imageOrientation: "none",
      });
      decoded.push({ fileName, bitmap });
    }
  } catch (err) {
    for (const entry of decoded) {
      entry.bitmap.close();
    }
    throw err;
  }

  return autoRigFromDecodedLayers(decoded, "Sampel Auto-Rig");
}
