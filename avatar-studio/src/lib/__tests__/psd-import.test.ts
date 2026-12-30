import { describe, expect, it } from "vitest";
import {
  compositeLayerPixels,
  parsePsdHeader,
  validatePsdHeader,
} from "../psd-import";

function buildPsdHeaderBuffer(opts: {
  sig?: string;
  version?: number;
  channels?: number;
  height?: number;
  width?: number;
  bits?: number;
  colorMode?: number;
}): ArrayBuffer {
  const buf = new ArrayBuffer(26);
  const view = new DataView(buf);
  const sig = opts.sig ?? "8BPS";
  for (let i = 0; i < 4; i++) view.setUint8(i, sig.charCodeAt(i));
  view.setUint16(4, opts.version ?? 1, false);
  view.setUint16(12, opts.channels ?? 4, false);
  view.setUint32(14, opts.height ?? 1024, false);
  view.setUint32(18, opts.width ?? 1024, false);
  view.setUint16(22, opts.bits ?? 8, false);
  view.setUint16(24, opts.colorMode ?? 3, false);
  return buf;
}

describe("psd-import", () => {
  it("parses and validates a standard 8-bit RGB PSD header", () => {
    const header = parsePsdHeader(buildPsdHeaderBuffer({}));
    expect(header.width).toBe(1024);
    expect(header.height).toBe(1024);
    expect(() => validatePsdHeader(header)).not.toThrow();
  });

  it("rejects PSB, CMYK, and 16-bit PSD headers", () => {
    expect(() =>
      validatePsdHeader(parsePsdHeader(buildPsdHeaderBuffer({ version: 2 }))),
    ).toThrow(/PSB|versi/i);
    expect(() =>
      validatePsdHeader(parsePsdHeader(buildPsdHeaderBuffer({ colorMode: 4 }))),
    ).toThrow(/CMYK|RGB/i);
    expect(() =>
      validatePsdHeader(parsePsdHeader(buildPsdHeaderBuffer({ bits: 16 }))),
    ).toThrow(/16-bit|8-bit/i);
  });

  it("composites offset layer pixels accurately onto full canvas", () => {
    const layer = new Uint8ClampedArray([
      255, 0, 0, 255,
      0, 255, 0, 255,
    ]); // 2x1
    const out = compositeLayerPixels(layer, 2, 1, 1, 2, 4, 4);
    const idx = (2 * 4 + 1) * 4;
    expect(out[idx]).toBe(255);
    expect(out[idx + 3]).toBe(255);
    expect(out[idx + 4 + 1]).toBe(255);
    expect(out[0]).toBe(0);
    expect(out[3]).toBe(0);
  });
});
