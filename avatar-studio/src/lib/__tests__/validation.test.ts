import fs from "node:fs";
import path from "node:path";
import type { IkiModel } from "@ikijs/format";
import { describe, expect, it } from "vitest";
import { validateRig } from "../validation";

describe("validateRig", () => {
  it("passes a valid minimal model", () => {
    const valid: IkiModel = {
      version: 1,
      name: "Test Minimal",
      canvas: { width: 512, height: 512 },
      parameters: [
        { id: "ParamAngleX", name: "Angle X", min: -30, max: 30, default: 0 },
      ],
      parts: [
        {
          id: "face",
          color: [1, 0.9, 0.85, 1],
          width: 240,
          height: 280,
          transform: { x: 0, y: 0 },
          order: 0,
        },
      ],
    };

    const report = validateRig(valid);
    expect(report.passed).toBe(true);
    expect(report.checks.some((c) => c.id === "schema" && c.status === "pass")).toBe(true);
  });

  it("passes bundled stella.iki flagship model with no warnings", () => {
    const modelPath = path.resolve(
      process.cwd(),
      "public/models/stella.iki",
    );
    const stella = JSON.parse(fs.readFileSync(modelPath, "utf8")) as IkiModel;
    const report = validateRig(stella);
    expect(report.passed).toBe(true);
    expect(report.hasWarnings).toBe(false);
    expect(report.summary).toBe("Rig lolos semua pemeriksaan");
  }, 30_000);

  it("fails an invalid model missing required fields", () => {
    const bad = { version: 1, name: "Bad", parts: [] } as unknown as IkiModel;
    const report = validateRig(bad);
    expect(report.passed).toBe(false);
    expect(report.checks[0]?.status).toBe("fail");
  });
});
