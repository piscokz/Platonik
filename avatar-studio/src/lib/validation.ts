import { checkFolds, checkPhysics } from "@ikijs/engine";
import { IkiFormatError, parseIkiModel, type IkiModel } from "@ikijs/format";

export interface ValidationCheckItem {
  id: string;
  label: string;
  status: "pass" | "warn" | "fail";
  detail: string;
}

export interface RigValidationReport {
  passed: boolean;
  hasWarnings: boolean;
  summary: string;
  checks: ValidationCheckItem[];
}

export function validateRig(rawModel: IkiModel): RigValidationReport {
  const checks: ValidationCheckItem[] = [];
  let parsed: IkiModel | null = null;

  // 1. Format schema check
  try {
    parsed = parseIkiModel(rawModel);
    checks.push({
      id: "schema",
      label: "Skema format .iki",
      status: "pass",
      detail: `Versi ${parsed.version} valid (${parsed.parts.length} part, ${parsed.parameters.length} parameter)`,
    });
  } catch (err) {
    const message =
      err instanceof IkiFormatError
        ? err.message
        : err instanceof Error
          ? err.message
          : String(err);
    checks.push({
      id: "schema",
      label: "Skema format .iki",
      status: "fail",
      detail: message,
    });
    return {
      passed: false,
      hasWarnings: false,
      summary: "Skema rig belum valid",
      checks,
    };
  }

  // 2. Texture integrity check
  const textures = parsed.textures ?? [];
  const invalidTex = textures.filter(
    (t) => !t.source || !t.source.startsWith("data:image/"),
  );
  const brokenRefs = parsed.parts.filter(
    (p) =>
      p.texture !== undefined &&
      (p.texture.index < 0 || p.texture.index >= textures.length),
  );
  if (invalidTex.length > 0 || brokenRefs.length > 0) {
    checks.push({
      id: "textures",
      label: "Tekstur & atlas",
      status: "fail",
      detail: `${invalidTex.length} URI tidak valid, ${brokenRefs.length} referensi putus`,
    });
  } else if (textures.length === 0) {
    checks.push({
      id: "textures",
      label: "Tekstur & atlas",
      status: "warn",
      detail: "Model vektor tanpa gambar atlas",
    });
  } else {
    checks.push({
      id: "textures",
      label: "Tekstur & atlas",
      status: "pass",
      detail: `${textures.length} atlas tertanam siap pakai`,
    });
  }

  // 3. Mesh & deformer fold check
  // Exclude intentional closures (shut eyes/eyelids at EyeOpen <= 0.05, closed/pursed mouth parts).
  try {
    const foldReport = checkFolds(parsed, {
      expected: (target, _pose, value) => {
        if (target.kind !== "part") return false;
        const id = target.id.toLowerCase();
        if (
          (id === "eye_l" || id.includes("lash_l") || id.includes("lash_lower_l") || id.includes("lid_l")) &&
          value("ParamEyeLOpen") <= 0.05
        ) {
          return true;
        }
        if (
          (id === "eye_r" || id.includes("lash_r") || id.includes("lash_lower_r") || id.includes("lid_r")) &&
          value("ParamEyeROpen") <= 0.05
        ) {
          return true;
        }
        if (
          id === "mouth_inner" &&
          (value("ParamMouthOpenY") <= 0.35 || value("ParamMouthWidth") <= -0.8)
        ) {
          return true;
        }
        if (
          (id.includes("mouth") || id.includes("lip")) &&
          (value("ParamMouthOpenY") <= 0.15 || value("ParamMouthWidth") <= -0.8)
        ) {
          return true;
        }
        return false;
      },
    });
    if (foldReport.offenders.length === 0) {
      checks.push({
        id: "folds",
        label: "Integritas mesh & lipatan",
        status: "pass",
        detail: `${foldReport.poses} pose ekstrem aman`,
      });
    } else {
      const flips = foldReport.offenders.filter((o) => o.kind === "flip").length;
      const collapses = foldReport.offenders.filter(
        (o) => o.kind === "collapse",
      ).length;
      checks.push({
        id: "folds",
        label: "Integritas mesh & lipatan",
        status: flips > 0 ? "fail" : "warn",
        detail: `${flips} lipatan terbalik, ${collapses} area menyempit`,
      });
    }
  } catch (err) {
    checks.push({
      id: "folds",
      label: "Integritas mesh & lipatan",
      status: "warn",
      detail: err instanceof Error ? err.message : "Tidak dapat diperiksa",
    });
  }

  // 4. Physics stability & response check
  const hasPhysics =
    (parsed.physics?.length ?? 0) > 0 ||
    (parsed.physicsChains?.length ?? 0) > 0;
  if (!hasPhysics) {
    checks.push({
      id: "physics",
      label: "Fisika rambut & aksesori",
      status: "pass",
      detail: "Belum ada rig fisika tambahan",
    });
  } else {
    try {
      const physicsReport = checkPhysics(parsed);
      if (physicsReport.offenders.length === 0) {
        checks.push({
          id: "physics",
          label: "Fisika rambut & aksesori",
          status: "pass",
          detail: `${physicsReport.targets.length} rantai fisika stabil & responsif`,
        });
      } else {
        const unstable = physicsReport.offenders.filter(
          (o) => o.kind === "unstable",
        ).length;
        const frozen = physicsReport.offenders.filter(
          (o) => o.kind === "frozen",
        ).length;
        checks.push({
          id: "physics",
          label: "Fisika rambut & aksesori",
          status: unstable > 0 ? "fail" : "warn",
          detail: `${unstable} tidak stabil, ${frozen} statis`,
        });
      }
    } catch (err) {
      checks.push({
        id: "physics",
        label: "Fisika rambut & aksesori",
        status: "warn",
        detail: err instanceof Error ? err.message : "Tidak dapat diperiksa",
      });
    }
  }

  const hasFail = checks.some((c) => c.status === "fail");
  const hasWarnings = checks.some((c) => c.status === "warn");

  let summary = "Rig lolos semua pemeriksaan";
  if (hasFail) {
    summary = "Ada masalah kritis pada rig";
  } else if (hasWarnings) {
    summary = "Rig valid dengan catatan ringan";
  }

  return {
    passed: !hasFail,
    hasWarnings,
    summary,
    checks,
  };
}
