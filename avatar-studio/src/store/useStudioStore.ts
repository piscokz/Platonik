import {
  EditorDocument,
  SetPartColor,
  SetPartOrder,
  SetPhysicsRig,
} from "@ikijs/editor";
import {
  StandardParameter,
  parseIkiModel,
  type IkiModel,
  type IkiPhysics,
} from "@ikijs/format";
import { create } from "zustand";
import { autoRigFromFiles, autoRigFromSampleLayers } from "../lib/auto-rig";
import type {
  CameraTrackerStatus,
  FaceTrackingSnapshot,
} from "../lib/face-tracking";
import { formatBytes } from "../lib/rig-metadata";
import {
  clearSavedCharacters,
  deleteCharacterRecord,
  listSavedCharacters,
  saveCharacterRecord,
  type SavedCharacterRecord,
} from "../lib/storage";
import { validateRig, type RigValidationReport } from "../lib/validation";
import type { FramingMode } from "../lib/view-framing";

export type StudioView =
  | "dashboard"
  | "playground"
  | "karakter"
  | "rigging"
  | "kamera"
  | "pengaturan";

export type InspectorTab = "gerak" | "part" | "rambut" | "reaksi";

export type DriveMode = "pointer" | "autoplay" | "manual" | "camera";

export type StageBackground = "studio" | "checker" | "green" | "blue" | "cream";

export interface BuiltinCharacterMeta {
  id: string;
  name: string;
  subtitle: string;
  file: string;
  source: "builtin";
  description: string;
}

export interface ChannelConfig {
  enabled: boolean;
  gain: number;
  inverted: boolean;
}

export const BUILTIN_CHARACTERS: readonly BuiltinCharacterMeta[] = [
  {
    id: "stella",
    name: "Stella",
    subtitle: "Live 2D · Potret",
    file: "stella.iki",
    source: "builtin",
    description: "Avatar potret lengkap dengan ekspresi, gerakan, dan fisika rambut.",
  },
  {
    id: "kuro",
    name: "Kuro",
    subtitle: "Live 2D · Telinga Kucing",
    file: "kuro.iki",
    source: "builtin",
    description: "Avatar bertelinga kucing dengan ayunan telinga dan poni dinamis.",
  },
];

const VALID_VIEWS: readonly StudioView[] = [
  "dashboard",
  "playground",
  "karakter",
  "rigging",
  "kamera",
  "pengaturan",
];

function parseInitialView(): StudioView {
  if (typeof window === "undefined") return "rigging";
  const hash = window.location.hash.replace(/^#\/?/, "").toLowerCase();
  if ((VALID_VIEWS as readonly string[]).includes(hash)) {
    return hash as StudioView;
  }
  return "rigging";
}

function defaultChannelConfig(): ChannelConfig {
  return { enabled: true, gain: 1, inverted: false };
}

function buildDefaultParamValues(model: IkiModel): Record<string, number> {
  const values: Record<string, number> = {};
  for (const p of model.parameters) {
    values[p.id] = p.default;
  }
  return values;
}

function buildDefaultChannelConfigs(
  model: IkiModel,
): Record<string, ChannelConfig> {
  const cfg: Record<string, ChannelConfig> = {};
  for (const p of model.parameters) {
    cfg[p.id] = defaultChannelConfig();
  }
  return cfg;
}

export interface EngineCallbacks {
  setParam: (id: string, value: number) => void;
  playExpression: (id: string) => void;
  stopExpression: () => void;
  playMotion: (group: string, index?: number) => void;
  setLoop: (group: string) => void;
  nudgePhysics: () => void;
  captureThumbnail: () => string | null;
}

let engineCallbacks: EngineCallbacks | null = null;
export function registerEngineCallbacks(cb: EngineCallbacks | null): void {
  engineCallbacks = cb;
}

export function getEngineCallbacks(): EngineCallbacks | null {
  return engineCallbacks;
}

const modelCache = new Map<string, IkiModel>();

export interface StudioState {
  activeView: StudioView;
  inspectorTab: InspectorTab;
  driveMode: DriveMode;
  framing: FramingMode;
  zoom: number;
  stageBackground: StageBackground;
  mobileNavOpen: boolean;

  activeCharacterId: string;
  activeCharacterName: string;
  activeCharacterSubtitle: string;
  activeCharacterSource: "builtin" | "imported" | "autorig";
  activeCharacterThumb: string | null;

  doc: EditorDocument | null;
  model: IkiModel | null;
  modelRevision: number;
  canUndo: boolean;
  canRedo: boolean;
  selectedPartId: string | null;

  isLoadingModel: boolean;
  loadError: string | null;

  paramValues: Record<string, number>;
  channelConfigs: Record<string, ChannelConfig>;
  validation: RigValidationReport | null;

  activeExpressionId: string | null;
  activeLoopGroup: string | null;

  libraryCharacters: SavedCharacterRecord[];
  autoRigOpen: boolean;
  autoRigBusy: boolean;
  autoRigError: string | null;
  commandPaletteOpen: boolean;

  // Camera tracking state
  cameraStatus: CameraTrackerStatus;
  cameraError: string | null;
  mirrorCamera: boolean;
  cameraSensitivity: number;
  cameraSmoothing: number;
  lastTrackingSnapshot: FaceTrackingSnapshot | null;
  cameraToggleRequest: number;
  cameraStopRequest: number;
  cameraCalibrateRequest: number;

  // Mic lip-sync state
  micActive: boolean;
  setMicActive: (active: boolean) => void;

  // Notifications
  toastMessage: string | null;
  showToast: (message: string) => void;
  clearToast: () => void;

  // Navigation & layout actions
  setView: (view: StudioView) => void;
  setInspectorTab: (tab: InspectorTab) => void;
  setDriveMode: (mode: DriveMode) => void;
  setFraming: (framing: FramingMode) => void;
  setZoom: (zoom: number) => void;
  setStageBackground: (bg: StageBackground) => void;
  setMobileNavOpen: (open: boolean) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setAutoRigOpen: (open: boolean) => void;
  setSelectedPartId: (id: string | null) => void;

  // Model & editor actions
  hydrateLibrary: () => Promise<void>;
  loadBuiltinCharacter: (id: string) => Promise<void>;
  loadSavedCharacter: (id: string) => Promise<void>;
  importIkiFile: (file: File) => Promise<void>;
  runAutoRigFromFiles: (files: File[], name?: string) => Promise<boolean>;
  runSampleAutoRig: () => Promise<boolean>;
  applyModel: (
    rawModel: IkiModel,
    meta: {
      id: string;
      name: string;
      subtitle: string;
      source: "builtin" | "imported" | "autorig";
      thumbnail?: string | null;
    },
  ) => void;
  revalidate: () => void;
  downloadCurrentIki: () => void;
  saveCurrentToLibrary: () => Promise<void>;
  deleteLibraryCharacter: (id: string) => Promise<void>;
  clearLocalData: () => Promise<void>;

  // Live parameter control
  setParameterValue: (
    id: string,
    value: number,
    options?: { fromUser?: boolean; syncEngine?: boolean },
  ) => void;
  syncParameterSnapshot: (values: Record<string, number>) => void;
  resetPose: () => void;
  setChannelConfig: (id: string, patch: Partial<ChannelConfig>) => void;

  // EditorDocument edits (Undo/Redo supported)
  undo: () => void;
  redo: () => void;
  setPartOpacity: (partId: string, opacity: number) => void;
  shiftPartOrder: (partId: string, delta: number) => void;
  updatePhysicsRig: (rig: IkiPhysics) => void;
  nudgeHairPhysics: () => void;

  // Expressions & motions
  triggerExpression: (id: string) => void;
  clearExpression: () => void;
  triggerMotion: (group: string, index?: number) => void;
  selectLoop: (group: string) => void;

  // Camera actions
  setCameraStatus: (status: CameraTrackerStatus, error?: string | null) => void;
  setCameraOptions: (opts: {
    mirror?: boolean;
    sensitivity?: number;
    smoothing?: number;
  }) => void;
  setLastTrackingSnapshot: (snapshot: FaceTrackingSnapshot | null) => void;
  requestToggleCamera: () => void;
  requestStopCamera: () => void;
  requestCalibrateCamera: () => void;
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;

export const useStudioStore = create<StudioState>((set, get) => ({
  activeView: parseInitialView(),
  inspectorTab: "gerak",
  driveMode: "pointer",
  framing: "bust",
  zoom: 1,
  stageBackground: "studio",
  mobileNavOpen: false,

  activeCharacterId: "stella",
  activeCharacterName: "Stella",
  activeCharacterSubtitle: "Live 2D · Potret",
  activeCharacterSource: "builtin",
  activeCharacterThumb: null,

  doc: null,
  model: null,
  modelRevision: 0,
  canUndo: false,
  canRedo: false,
  selectedPartId: null,

  isLoadingModel: false,
  loadError: null,

  paramValues: {},
  channelConfigs: {},
  validation: null,

  activeExpressionId: null,
  activeLoopGroup: null,

  libraryCharacters: [],
  autoRigOpen: false,
  autoRigBusy: false,
  autoRigError: null,
  commandPaletteOpen: false,

  cameraStatus: "idle",
  cameraError: null,
  mirrorCamera: true,
  cameraSensitivity: 1.15,
  cameraSmoothing: 0.55,
  lastTrackingSnapshot: null,
  cameraToggleRequest: 0,
  cameraStopRequest: 0,
  cameraCalibrateRequest: 0,

  micActive: false,
  setMicActive: (active) => set({ micActive: active }),

  toastMessage: null,
  showToast: (message) => {
    if (toastTimer) clearTimeout(toastTimer);
    set({ toastMessage: message });
    toastTimer = setTimeout(() => {
      set({ toastMessage: null });
    }, 3200);
  },
  clearToast: () => set({ toastMessage: null }),

  setView: (view) => {
    if (typeof window !== "undefined") {
      window.location.hash = `#${view}`;
    }
    set({ activeView: view, mobileNavOpen: false });
  },
  setInspectorTab: (tab) => set({ inspectorTab: tab }),
  setDriveMode: (mode) => set({ driveMode: mode }),
  setFraming: (framing) => set({ framing }),
  setZoom: (zoom) => set({ zoom: Math.max(0.6, Math.min(2.2, zoom)) }),
  setStageBackground: (bg) => set({ stageBackground: bg }),
  setMobileNavOpen: (open) => set({ mobileNavOpen: open }),
  setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),
  setAutoRigOpen: (open) => set({ autoRigOpen: open, autoRigError: null }),
  setSelectedPartId: (id) => set({ selectedPartId: id }),

  hydrateLibrary: async () => {
    const records = await listSavedCharacters();
    set({ libraryCharacters: records });
  },

  applyModel: (rawModel, meta) => {
    const parsed = parseIkiModel(rawModel);
    const doc = new EditorDocument(parsed);
    const exported = doc.toIkiModel();
    const validation = validateRig(exported);
    const defaultLoop = exported.loops
      ? Object.keys(exported.loops)[0] ?? null
      : null;

    set((s) => ({
      doc,
      model: exported,
      modelRevision: s.modelRevision + 1,
      canUndo: doc.canUndo(),
      canRedo: doc.canRedo(),
      activeCharacterId: meta.id,
      activeCharacterName: meta.name,
      activeCharacterSubtitle: meta.subtitle,
      activeCharacterSource: meta.source,
      activeCharacterThumb: meta.thumbnail ?? null,
      paramValues: buildDefaultParamValues(exported),
      channelConfigs: buildDefaultChannelConfigs(exported),
      validation,
      selectedPartId: null,
      activeExpressionId: null,
      activeLoopGroup: defaultLoop,
      loadError: null,
      isLoadingModel: false,
      framing: exported.canvas.height > exported.canvas.width * 1.35 ? "full" : "bust",
    }));
  },

  loadBuiltinCharacter: async (id) => {
    const meta =
      BUILTIN_CHARACTERS.find((c) => c.id === id) ?? BUILTIN_CHARACTERS[0];
    set({ isLoadingModel: true, loadError: null });
    try {
      let model = modelCache.get(meta.id);
      if (!model) {
        const res = await fetch(`${import.meta.env.BASE_URL}models/${meta.file}`);
        if (!res.ok) {
          throw new Error(`Gagal memuat ${meta.file} (${res.status}).`);
        }
        const raw = await res.json();
        model = parseIkiModel(raw);
        modelCache.set(meta.id, model);
      }
      get().applyModel(model, {
        id: meta.id,
        name: meta.name,
        subtitle: meta.subtitle,
        source: "builtin",
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      set({ isLoadingModel: false, loadError: msg });
      get().showToast(`Gagal memuat ${meta.name}: ${msg}`);
    }
  },

  loadSavedCharacter: async (id) => {
    const rec = get().libraryCharacters.find((r) => r.id === id);
    if (!rec) return;
    set({ isLoadingModel: true, loadError: null });
    try {
      const raw = JSON.parse(rec.modelJson) as IkiModel;
      get().applyModel(raw, {
        id: rec.id,
        name: rec.name,
        subtitle: rec.subtitle,
        source: rec.source,
        thumbnail: rec.thumbnailDataUrl,
      });
      get().showToast(`Karakter "${rec.name}" dimuat.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      set({ isLoadingModel: false, loadError: msg });
      get().showToast(`Gagal membaca model: ${msg}`);
    }
  },

  importIkiFile: async (file) => {
    set({ isLoadingModel: true, loadError: null });
    try {
      const text = await file.text();
      const raw = JSON.parse(text);
      const parsed = parseIkiModel(raw);
      const cleanName =
        parsed.name?.trim() || file.name.replace(/\.(iki|json)$/i, "") || "Avatar";
      const id = `local-${crypto.randomUUID()}`;
      get().applyModel(parsed, {
        id,
        name: cleanName,
        subtitle: "Impor · .iki",
        source: "imported",
      });

      // Persist to IndexedDB
      const serialized = JSON.stringify(parsed);
      const record: SavedCharacterRecord = {
        id,
        name: cleanName,
        subtitle: "Impor · .iki",
        source: "imported",
        updatedAt: Date.now(),
        partCount: parsed.parts.length,
        parameterCount: parsed.parameters.length,
        fileSizeBytes: new Blob([serialized]).size,
        thumbnailDataUrl: null,
        modelJson: serialized,
      };
      await saveCharacterRecord(record);
      await get().hydrateLibrary();
      get().showToast(`Berhasil mengimpor "${cleanName}".`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      set({ isLoadingModel: false, loadError: msg });
      get().showToast(`File .iki tidak valid: ${msg}`);
    }
  },

  runAutoRigFromFiles: async (files, name) => {
    set({ autoRigBusy: true, autoRigError: null });
    try {
      const { model, roleCount } = await autoRigFromFiles(files, name);
      const id = `autorig-${crypto.randomUUID()}`;
      get().applyModel(model, {
        id,
        name: model.name,
        subtitle: `Auto-Rig · ${roleCount} layer`,
        source: "autorig",
      });

      const serialized = JSON.stringify(model);
      await saveCharacterRecord({
        id,
        name: model.name,
        subtitle: `Auto-Rig · ${roleCount} layer`,
        source: "autorig",
        updatedAt: Date.now(),
        partCount: model.parts.length,
        parameterCount: model.parameters.length,
        fileSizeBytes: new Blob([serialized]).size,
        thumbnailDataUrl: null,
        modelJson: serialized,
      });
      await get().hydrateLibrary();

      set({ autoRigBusy: false, autoRigOpen: false, activeView: "rigging" });
      get().showToast(`Auto-rig selesai: ${model.parts.length} part dibuat.`);
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      set({ autoRigBusy: false, autoRigError: msg });
      return false;
    }
  },

  runSampleAutoRig: async () => {
    set({ autoRigBusy: true, autoRigError: null });
    try {
      const { model, roleCount } = await autoRigFromSampleLayers();
      const id = `autorig-sample-${Date.now()}`;
      get().applyModel(model, {
        id,
        name: model.name,
        subtitle: `Sampel · ${roleCount} layer`,
        source: "autorig",
      });
      set({ autoRigBusy: false, autoRigOpen: false, activeView: "rigging" });
      get().showToast("Layer sampel berhasil di-rig otomatis.");
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      set({ autoRigBusy: false, autoRigError: msg });
      return false;
    }
  },

  revalidate: () => {
    const model = get().model;
    if (!model) return;
    const report = validateRig(model);
    set({ validation: report });
    get().showToast(
      report.passed
        ? "Pemeriksaan selesai: rig lolos semua cek."
        : "Pemeriksaan selesai: ada peringatan/masalah pada rig.",
    );
  },

  downloadCurrentIki: () => {
    const { doc, model, activeCharacterName } = get();
    const target = doc ? doc.toIkiModel() : model;
    if (!target) return;
    const json = JSON.stringify(target, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const slug = (activeCharacterName || target.name || "avatar")
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, "-")
      .replace(/^-+|-+$/g, "");
    const a = document.createElement("a");
    a.href = url;
    a.download = `${slug || "avatar"}.iki`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    get().showToast(`Mengunduh ${slug || "avatar"}.iki (${formatBytes(blob.size)})`);
  },

  saveCurrentToLibrary: async () => {
    const {
      doc,
      model,
      activeCharacterId,
      activeCharacterName,
      activeCharacterSubtitle,
      activeCharacterSource,
    } = get();
    const target = doc ? doc.toIkiModel() : model;
    if (!target) return;
    try {
      const serialized = JSON.stringify(target);
      const id =
        activeCharacterSource === "builtin"
          ? `copy-${activeCharacterId}-${Date.now()}`
          : activeCharacterId;
      const thumb = engineCallbacks?.captureThumbnail() ?? null;
      const record: SavedCharacterRecord = {
        id,
        name:
          activeCharacterSource === "builtin"
            ? `${activeCharacterName} (Salinan)`
            : activeCharacterName,
        subtitle:
          activeCharacterSource === "builtin"
            ? "Kustom · Disimpan"
            : activeCharacterSubtitle,
        source:
          activeCharacterSource === "autorig" ? "autorig" : "imported",
        updatedAt: Date.now(),
        partCount: target.parts.length,
        parameterCount: target.parameters.length,
        fileSizeBytes: new Blob([serialized]).size,
        thumbnailDataUrl: thumb,
        modelJson: serialized,
      };
      await saveCharacterRecord(record);
      await get().hydrateLibrary();
      if (thumb) {
        set({ activeCharacterThumb: thumb });
      }
      get().showToast(`"${record.name}" tersimpan di browser.`);
    } catch (err) {
      get().showToast(
        err instanceof Error ? err.message : "Gagal menyimpan karakter.",
      );
    }
  },

  deleteLibraryCharacter: async (id) => {
    await deleteCharacterRecord(id);
    await get().hydrateLibrary();
    get().showToast("Karakter dihapus dari penyimpanan lokal.");
  },

  clearLocalData: async () => {
    await clearSavedCharacters();
    set({ libraryCharacters: [] });
    get().showToast("Cache karakter lokal dibersihkan.");
  },

  setParameterValue: (id, value, options) => {
    const { model, channelConfigs } = get();
    const param = model?.parameters.find((p) => p.id === id);
    const clamped = param
      ? Math.max(param.min, Math.min(param.max, value))
      : value;

    const fromUser = options?.fromUser ?? true;
    const syncEngine = options?.syncEngine ?? true;

    if (fromUser && get().driveMode !== "manual") {
      set({ driveMode: "manual", activeExpressionId: null });
    }

    set((s) => ({
      paramValues: { ...s.paramValues, [id]: clamped },
    }));

    if (syncEngine && engineCallbacks) {
      const cfg = channelConfigs[id];
      if (!cfg || cfg.enabled) {
        const applied = cfg
          ? param
            ? Math.max(
                param.min,
                Math.min(param.max, clamped * cfg.gain * (cfg.inverted ? -1 : 1)),
              )
            : clamped * cfg.gain * (cfg.inverted ? -1 : 1)
          : clamped;
        engineCallbacks.setParam(id, applied);
      }
    }
  },

  syncParameterSnapshot: (values) => {
    set((s) => ({
      paramValues: { ...s.paramValues, ...values },
    }));
  },

  resetPose: () => {
    const { model } = get();
    if (!model) return;
    const defaults = buildDefaultParamValues(model);
    set({
      paramValues: defaults,
      activeExpressionId: null,
    });
    engineCallbacks?.stopExpression();
    for (const [id, val] of Object.entries(defaults)) {
      engineCallbacks?.setParam(id, val);
    }
    get().showToast("Pose dikembalikan ke posisi netral.");
  },

  setChannelConfig: (id, patch) => {
    set((s) => {
      const prev = s.channelConfigs[id] ?? defaultChannelConfig();
      const next = { ...prev, ...patch };
      if (!next.enabled) {
        const param = s.model?.parameters.find((p) => p.id === id);
        if (param) {
          engineCallbacks?.setParam(id, param.default);
        }
      }
      return {
        channelConfigs: { ...s.channelConfigs, [id]: next },
      };
    });
  },

  undo: () => {
    const { doc } = get();
    if (!doc || !doc.canUndo()) return;
    doc.undo();
    const nextModel = doc.toIkiModel();
    set((s) => ({
      model: nextModel,
      modelRevision: s.modelRevision + 1,
      canUndo: doc.canUndo(),
      canRedo: doc.canRedo(),
      validation: validateRig(nextModel),
    }));
  },

  redo: () => {
    const { doc } = get();
    if (!doc || !doc.canRedo()) return;
    doc.redo();
    const nextModel = doc.toIkiModel();
    set((s) => ({
      model: nextModel,
      modelRevision: s.modelRevision + 1,
      canUndo: doc.canUndo(),
      canRedo: doc.canRedo(),
      validation: validateRig(nextModel),
    }));
  },

  setPartOpacity: (partId, opacity) => {
    const { doc } = get();
    if (!doc) return;
    const part = doc.getModel().parts.find((p) => p.id === partId);
    if (!part) return;
    const nextColor: [number, number, number, number] = [
      part.color[0],
      part.color[1],
      part.color[2],
      Math.max(0, Math.min(1, opacity)),
    ];
    doc.execute(new SetPartColor(partId, nextColor));
    const nextModel = doc.toIkiModel();
    set((s) => ({
      model: nextModel,
      modelRevision: s.modelRevision + 1,
      canUndo: doc.canUndo(),
      canRedo: doc.canRedo(),
    }));
  },

  shiftPartOrder: (partId, delta) => {
    const { doc } = get();
    if (!doc) return;
    const part = doc.getModel().parts.find((p) => p.id === partId);
    if (!part) return;
    doc.execute(new SetPartOrder(partId, part.order + delta));
    const nextModel = doc.toIkiModel();
    set((s) => ({
      model: nextModel,
      modelRevision: s.modelRevision + 1,
      canUndo: doc.canUndo(),
      canRedo: doc.canRedo(),
    }));
  },

  updatePhysicsRig: (rig) => {
    const { doc } = get();
    if (!doc) return;
    doc.execute(new SetPhysicsRig(rig.id, rig));
    const nextModel = doc.toIkiModel();
    set((s) => ({
      model: nextModel,
      modelRevision: s.modelRevision + 1,
      canUndo: doc.canUndo(),
      canRedo: doc.canRedo(),
      validation: validateRig(nextModel),
    }));
  },

  nudgeHairPhysics: () => {
    const { model } = get();
    if (!model) return;
    // Brief head sway impulse so spring-mass physics bounces visibly
    const seq = [
      { x: 24, z: 12, t: 0 },
      { x: -20, z: -10, t: 180 },
      { x: 0, z: 0, t: 380 },
    ];
    for (const step of seq) {
      setTimeout(() => {
        engineCallbacks?.setParam(StandardParameter.AngleX, step.x);
        engineCallbacks?.setParam(StandardParameter.AngleZ, step.z);
        get().syncParameterSnapshot({
          [StandardParameter.AngleX]: step.x,
          [StandardParameter.AngleZ]: step.z,
        });
      }, step.t);
    }
    engineCallbacks?.nudgePhysics();
  },

  triggerExpression: (id) => {
    if (get().driveMode === "manual") {
      set({ driveMode: "autoplay" });
    }
    set({ activeExpressionId: id });
    engineCallbacks?.playExpression(id);
  },

  clearExpression: () => {
    set({ activeExpressionId: null });
    engineCallbacks?.stopExpression();
  },

  triggerMotion: (group, index = 0) => {
    if (get().driveMode === "manual") {
      set({ driveMode: "autoplay" });
    }
    engineCallbacks?.playMotion(group, index);
  },

  selectLoop: (group) => {
    set({ activeLoopGroup: group });
    engineCallbacks?.setLoop(group);
  },

  setCameraStatus: (status, error = null) => {
    set((s) => ({
      cameraStatus: status,
      cameraError: error,
      driveMode:
        status === "active"
          ? "camera"
          : s.driveMode === "camera"
            ? "pointer"
            : s.driveMode,
    }));
  },

  setCameraOptions: (opts) => {
    set((s) => ({
      mirrorCamera: opts.mirror ?? s.mirrorCamera,
      cameraSensitivity: opts.sensitivity ?? s.cameraSensitivity,
      cameraSmoothing: opts.smoothing ?? s.cameraSmoothing,
    }));
  },

  setLastTrackingSnapshot: (snapshot) => set({ lastTrackingSnapshot: snapshot }),

  requestToggleCamera: () =>
    set((s) => ({ cameraToggleRequest: s.cameraToggleRequest + 1 })),
  requestStopCamera: () =>
    set((s) => ({ cameraStopRequest: s.cameraStopRequest + 1 })),
  requestCalibrateCamera: () =>
    set((s) => ({ cameraCalibrateRequest: s.cameraCalibrateRequest + 1 })),
}));
