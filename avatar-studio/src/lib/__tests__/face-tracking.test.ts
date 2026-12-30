import { StandardParameter } from "@ikijs/format";
import { describe, expect, it } from "vitest";
import {
  OneEuroFilter,
  mapFaceResultToIkiParams,
  matrixToHeadEuler,
} from "../face-tracking";

describe("OneEuroFilter", () => {
  it("passes first sample unchanged and smooths jitter", () => {
    const filter = new OneEuroFilter(1.2, 0.05, 1.0);
    expect(filter.filter(10, 0)).toBe(10);

    const noisy = [10, 14, 6, 15, 5, 14, 6];
    const outputs = noisy.map((v, i) => filter.filter(v, (i + 1) * 0.033));
    const maxDiff = Math.max(...outputs.map((v) => Math.abs(v - 10)));
    expect(maxDiff).toBeLessThan(3.5);
  });

  it("resets cleanly", () => {
    const filter = new OneEuroFilter();
    filter.filter(50, 0);
    filter.reset();
    expect(filter.filter(-12, 1)).toBe(-12);
  });
});

describe("matrixToHeadEuler", () => {
  it("returns zero angles for identity matrix", () => {
    const identity = [
      1, 0, 0, 0,
      0, 1, 0, 0,
      0, 0, 1, 0,
      0, 0, 0, 1,
    ];
    const euler = matrixToHeadEuler(identity);
    expect(euler.yawDeg).toBeCloseTo(0, 4);
    expect(euler.pitchDeg).toBeCloseTo(0, 4);
    expect(euler.rollDeg).toBeCloseTo(0, 4);
  });

  it("extracts yaw rotation accurately from column-major matrix", () => {
    const rad = (20 * Math.PI) / 180;
    const c = Math.cos(rad);
    const s = Math.sin(rad);
    // Rotation around Y axis
    const mat = [
      c, 0, -s, 0,
      0, 1, 0, 0,
      s, 0, c, 0,
      0, 0, 0, 1,
    ];
    const euler = matrixToHeadEuler(mat);
    expect(euler.yawDeg).toBeCloseTo(20, 2);
    expect(euler.pitchDeg).toBeCloseTo(0, 2);
    expect(euler.rollDeg).toBeCloseTo(0, 2);
  });
});

describe("mapFaceResultToIkiParams", () => {
  it("maps blink, jaw, smile, and clamps extreme angles", () => {
    const params = mapFaceResultToIkiParams(
      {
        eyeBlinkLeft: 1,
        eyeBlinkRight: 0,
        jawOpen: 0.9,
        mouthSmileLeft: 0.7,
        mouthSmileRight: 0.7,
      },
      { yawDeg: 45, pitchDeg: -40, rollDeg: 10 },
      {
        mirror: true,
        sensitivity: 1.0,
        neutralOffset: { yawDeg: 0, pitchDeg: 0, rollDeg: 0 },
      },
    );

    expect(params[StandardParameter.AngleX]).toBe(-30);
    expect(params[StandardParameter.AngleY]).toBe(-30);
    expect(params[StandardParameter.AngleZ]).toBe(-10);
    expect(params[StandardParameter.EyeOpenLeft]).toBe(0);
    expect(params[StandardParameter.EyeOpenRight]).toBe(1);
    expect(params[StandardParameter.MouthOpen]).toBe(1);
    expect(params[StandardParameter.MouthForm]).toBeGreaterThan(0.8);
  });

  it("swaps left/right eyes when mirror is disabled", () => {
    const params = mapFaceResultToIkiParams(
      { eyeBlinkLeft: 1, eyeBlinkRight: 0 },
      { yawDeg: 0, pitchDeg: 0, rollDeg: 0 },
      {
        mirror: false,
        sensitivity: 1.0,
        neutralOffset: { yawDeg: 0, pitchDeg: 0, rollDeg: 0 },
      },
    );
    expect(params[StandardParameter.EyeOpenLeft]).toBe(1);
    expect(params[StandardParameter.EyeOpenRight]).toBe(0);
  });
});
