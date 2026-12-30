import type { IkiView } from "@ikijs/engine";
import type { IkiModel } from "@ikijs/format";

export type FramingMode = "bust" | "full";

const FULL_BODY_VIEW_WIDTH = 2.4;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function computeAvatarView(
  model: IkiModel,
  contentBounds: IkiView | undefined,
  canvasWidth: number,
  canvasHeight: number,
  framing: FramingMode,
  zoom = 1,
): IkiView {
  const safeZoom = clamp(zoom || 1, 0.5, 2.5);
  const { width: modelW, height: modelH } = model.canvas;
  const aspect = canvasHeight > 0 ? canvasWidth / canvasHeight : 1;

  let baseW: number;
  let baseH: number;
  let centerX = 0;
  let centerY = 0;

  if (framing === "full" || modelH > modelW * 1.35) {
    baseW = Math.max(modelW * FULL_BODY_VIEW_WIDTH, modelW * 1.15);
    baseH = modelH * 1.08;
    if (contentBounds) {
      centerX = contentBounds.x;
      centerY = contentBounds.y;
    }
  } else {
    const top = contentBounds
      ? contentBounds.y + contentBounds.height / 2
      : modelH / 2;
    const extra = Math.max(0, top + 0.1 * modelH - modelH / 2);
    baseW = modelW * 1.12;
    baseH = modelH * 1.14 + extra;
    centerY = extra / 2;
    if (contentBounds) {
      centerX = contentBounds.x;
      const bottomEdge = contentBounds.y - contentBounds.height / 2;
      const topEdge = contentBounds.y + contentBounds.height / 2;
      const boundsH = Math.max(1, topEdge - bottomEdge);
      // Reserve subtle vertical padding so auto-rigged sample circles clear the bottom mode pill.
      centerY = (topEdge + bottomEdge) / 2 - boundsH * 0.04;
      if (boundsH < modelH * 0.92 && extra === 0) {
        baseH = Math.max(modelH * 1.12, boundsH * 1.32);
      }
    }
  }

  // Fit base box into canvas aspect ratio without stretching.
  let viewW = baseW;
  let viewH = baseH;
  if (viewW / viewH < aspect) {
    viewW = viewH * aspect;
  } else {
    viewH = viewW / aspect;
  }

  return {
    x: centerX,
    y: centerY,
    width: viewW / safeZoom,
    height: viewH / safeZoom,
  };
}

export function computeFaceCenter(
  model: IkiModel,
  view: IkiView,
): { x: number; y: number } {
  const irises = model.parts.filter((p) => /^iris_[LR]$/.test(p.id));
  if (irises.length !== 2) return { x: 0.5, y: 0.4 };
  const mid = (axis: "x" | "y") =>
    (irises[0].transform[axis] + irises[1].transform[axis]) / 2;
  return {
    x: 0.5 + (mid("x") - view.x) / view.width,
    y: 0.5 - (mid("y") - view.y) / view.height,
  };
}

export function computeGazeTarget(
  point: { x: number; y: number },
  face: { x: number; y: number },
  canvasRect: DOMRect,
  stageRect: DOMRect,
): { x: number; y: number } {
  const halfW = Math.max(1, stageRect.width / 2);
  const halfH = Math.max(1, stageRect.height / 2);
  return {
    x: clamp(
      (point.x - canvasRect.left - canvasRect.width * face.x) / halfW,
      -1,
      1,
    ),
    y: clamp(
      (canvasRect.top + canvasRect.height * face.y - point.y) / halfH,
      -1,
      1,
    ),
  };
}
