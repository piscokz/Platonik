import { StandardParameter } from "@ikijs/format";

export interface HeadEuler {
  /** Horizontal turn in degrees (positive = viewer right). */
  yawDeg: number;
  /** Vertical nod in degrees (positive = looking up). */
  pitchDeg: number;
  /** Head tilt/roll in degrees (positive = clockwise on screen). */
  rollDeg: number;
}

export interface FaceTrackingMapOptions {
  mirror: boolean;
  sensitivity: number;
  neutralOffset: HeadEuler;
}

export type CameraTrackerStatus = "idle" | "loading" | "active" | "error";

export interface FaceTrackingSnapshot {
  params: Record<string, number>;
  headEuler: HeadEuler;
  blendshapes: Record<string, number>;
  detected: boolean;
  fps: number;
}

const RAD_TO_DEG = 180 / Math.PI;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function smoothingAlpha(cutoffHz: number, dtSeconds: number): number {
  const r = 2 * Math.PI * cutoffHz * dtSeconds;
  return r / (r + 1);
}

/**
 * One-Euro Filter for low-latency webcam signal smoothing.
 * Smooths jitter during slow/still poses while keeping fast movements responsive.
 */
export class OneEuroFilter {
  private prevRaw: number | undefined;
  private prevFiltered: number | undefined;
  private prevDeriv = 0;
  private prevTimeSec: number | undefined;

  constructor(
    public minCutoff = 1.6,
    public beta = 0.08,
    public dCutoff = 1.0,
  ) {}

  filter(value: number, timestampSec: number): number {
    if (!Number.isFinite(value)) return this.prevFiltered ?? 0;
    if (
      this.prevRaw === undefined ||
      this.prevFiltered === undefined ||
      this.prevTimeSec === undefined
    ) {
      this.prevRaw = value;
      this.prevFiltered = value;
      this.prevDeriv = 0;
      this.prevTimeSec = timestampSec;
      return value;
    }

    const dt = Math.max(1e-3, timestampSec - this.prevTimeSec);
    const dx = (value - this.prevRaw) / dt;
    const aD = smoothingAlpha(this.dCutoff, dt);
    const edx = aD * dx + (1 - aD) * this.prevDeriv;

    const cutoff = this.minCutoff + this.beta * Math.abs(edx);
    const alpha = smoothingAlpha(cutoff, dt);
    const filtered = alpha * value + (1 - alpha) * this.prevFiltered;

    this.prevRaw = value;
    this.prevFiltered = filtered;
    this.prevDeriv = edx;
    this.prevTimeSec = timestampSec;
    return filtered;
  }

  reset(): void {
    this.prevRaw = undefined;
    this.prevFiltered = undefined;
    this.prevDeriv = 0;
    this.prevTimeSec = undefined;
  }
}

/**
 * Extract head Euler angles (degrees) from MediaPipe's 4x4 column-major
 * facialTransformationMatrixes[0].data array.
 *
 * Column-major indexing:
 *   col 0: m[0], m[1], m[2]
 *   col 1: m[4], m[5], m[6]
 *   col 2: m[8], m[9], m[10]
 */
export function matrixToHeadEuler(
  matrix: ArrayLike<number> | undefined,
): HeadEuler {
  if (!matrix || matrix.length < 11) {
    return { yawDeg: 0, pitchDeg: 0, rollDeg: 0 };
  }

  const m00 = matrix[0];
  const m10 = matrix[1];
  const m20 = matrix[2];
  const m11 = matrix[5];
  const m12 = matrix[9];
  const m21 = matrix[6];
  const m22 = matrix[10];

  const sy = Math.hypot(m00, m10);
  let pitchRad: number;
  let yawRad: number;
  let rollRad: number;

  if (sy > 1e-6) {
    pitchRad = Math.atan2(m21, m22);
    yawRad = Math.atan2(-m20, sy);
    rollRad = Math.atan2(m10, m00);
  } else {
    pitchRad = Math.atan2(-m12, m11);
    yawRad = Math.atan2(-m20, sy);
    rollRad = 0;
  }

  return {
    yawDeg: yawRad * RAD_TO_DEG,
    pitchDeg: pitchRad * RAD_TO_DEG,
    rollDeg: rollRad * RAD_TO_DEG,
  };
}

/**
 * Convert MediaPipe blendshapes + head Euler angles into standard Iki parameters.
 * Follows Iki's character-side convention (matching Live2D):
 *   - ParamEyeLOpen is the character's own left eye (screen-right).
 *   - Positive ParamAngleX turns the head toward viewer's right.
 *   - Positive ParamAngleZ tilts top of head clockwise on screen.
 */
export function mapFaceResultToIkiParams(
  blendshapes: Record<string, number>,
  rawEuler: HeadEuler,
  options: FaceTrackingMapOptions,
): Record<string, number> {
  const sens = clamp(options.sensitivity, 0.4, 2.0);
  const mirrorSign = options.mirror ? -1 : 1;

  const yaw = (rawEuler.yawDeg - options.neutralOffset.yawDeg) * sens;
  const pitch = (rawEuler.pitchDeg - options.neutralOffset.pitchDeg) * sens;
  const roll = (rawEuler.rollDeg - options.neutralOffset.rollDeg) * sens;

  const angleX = clamp(yaw * mirrorSign, -30, 30);
  const angleY = clamp(pitch, -30, 30);
  const angleZ = clamp(roll * mirrorSign, -30, 30);

  const blinkL = blendshapes.eyeBlinkLeft ?? 0;
  const blinkR = blendshapes.eyeBlinkRight ?? 0;
  // When mirrored, user's anatomical left eye appears on screen-right -> character's left eye.
  const eyeLeftOpen = clamp(1 - (options.mirror ? blinkL : blinkR) * 1.15, 0, 1);
  const eyeRightOpen = clamp(1 - (options.mirror ? blinkR : blinkL) * 1.15, 0, 1);

  const jawOpen = blendshapes.jawOpen ?? 0;
  const mouthOpen = clamp((jawOpen - 0.04) * 1.35 * sens, 0, 1);

  const smile =
    ((blendshapes.mouthSmileLeft ?? 0) + (blendshapes.mouthSmileRight ?? 0)) / 2;
  const frown =
    ((blendshapes.mouthFrownLeft ?? 0) + (blendshapes.mouthFrownRight ?? 0)) / 2;
  const mouthForm = clamp((smile - frown) * 1.6, -1, 1);

  const lookLeft =
    ((blendshapes.eyeLookOutLeft ?? 0) + (blendshapes.eyeLookInRight ?? 0)) / 2;
  const lookRight =
    ((blendshapes.eyeLookInLeft ?? 0) + (blendshapes.eyeLookOutRight ?? 0)) / 2;
  const lookUp =
    ((blendshapes.eyeLookUpLeft ?? 0) + (blendshapes.eyeLookUpRight ?? 0)) / 2;
  const lookDown =
    ((blendshapes.eyeLookDownLeft ?? 0) + (blendshapes.eyeLookDownRight ?? 0)) /
    2;

  const gazeX = clamp((lookRight - lookLeft) * 1.8 * mirrorSign, -1, 1);
  const gazeY = clamp((lookUp - lookDown) * 1.8, -1, 1);

  const browUp = blendshapes.browInnerUp ?? 0;
  const browDownL = blendshapes.browDownLeft ?? 0;
  const browDownR = blendshapes.browDownRight ?? 0;
  const browOuterL = blendshapes.browOuterUpLeft ?? 0;
  const browOuterR = blendshapes.browOuterUpRight ?? 0;

  const browLeftVal = clamp(
    (browUp * 0.65 + (options.mirror ? browOuterL : browOuterR) * 0.55) -
      (options.mirror ? browDownL : browDownR) * 0.9,
    -1,
    1,
  );
  const browRightVal = clamp(
    (browUp * 0.65 + (options.mirror ? browOuterR : browOuterL) * 0.55) -
      (options.mirror ? browDownR : browDownL) * 0.9,
    -1,
    1,
  );

  return {
    [StandardParameter.AngleX]: angleX,
    [StandardParameter.AngleY]: angleY,
    [StandardParameter.AngleZ]: angleZ,
    [StandardParameter.BodyAngleX]: clamp(angleX * 0.33, -10, 10),
    [StandardParameter.BodyAngleY]: clamp(angleY * 0.25, -10, 10),
    [StandardParameter.BodyAngleZ]: clamp(angleZ * 0.25, -10, 10),
    [StandardParameter.EyeOpenLeft]: eyeLeftOpen,
    [StandardParameter.EyeOpenRight]: eyeRightOpen,
    [StandardParameter.EyeballX]: gazeX,
    [StandardParameter.EyeballY]: gazeY,
    [StandardParameter.MouthOpen]: mouthOpen,
    [StandardParameter.MouthForm]: mouthForm,
    [StandardParameter.BrowLeftY]: browLeftVal,
    [StandardParameter.BrowRightY]: browRightVal,
  };
}

const MEDIAPIPE_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
const MEDIAPIPE_WASM_CDN =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm";

interface FaceLandmarkerLike {
  detectForVideo: (
    video: HTMLVideoElement,
    timestampMs: number,
  ) => {
    faceBlendshapes?: Array<{
      categories: Array<{ categoryName: string; score: number }>;
    }>;
    facialTransformationMatrixes?: Array<{ data: Float32Array | number[] }>;
  };
  close: () => void;
}

export class WebcamFaceTracker {
  private landmarker: FaceLandmarkerLike | null = null;
  private stream: MediaStream | null = null;
  private videoEl: HTMLVideoElement | null = null;
  private rafId: number | null = null;
  private filters = new Map<string, OneEuroFilter>();
  private neutralOffset: HeadEuler = { yawDeg: 0, pitchDeg: 0, rollDeg: 0 };
  private lastRawEuler: HeadEuler = { yawDeg: 0, pitchDeg: 0, rollDeg: 0 };
  private options: Omit<FaceTrackingMapOptions, "neutralOffset"> = {
    mirror: true,
    sensitivity: 1.15,
  };
  private smoothingStrength = 0.55;
  private lastVideoTime = -1;
  private frameTimes: number[] = [];

  setOptions(opts: {
    mirror?: boolean;
    sensitivity?: number;
    smoothing?: number;
  }): void {
    if (opts.mirror !== undefined) this.options.mirror = opts.mirror;
    if (opts.sensitivity !== undefined)
      this.options.sensitivity = opts.sensitivity;
    if (opts.smoothing !== undefined) {
      this.smoothingStrength = clamp(opts.smoothing, 0.1, 0.95);
      const minCutoff = 3.2 - this.smoothingStrength * 2.5;
      for (const f of this.filters.values()) {
        f.minCutoff = Math.max(0.45, minCutoff);
      }
    }
  }

  calibrateNeutral(): void {
    this.neutralOffset = { ...this.lastRawEuler };
  }

  resetNeutral(): void {
    this.neutralOffset = { yawDeg: 0, pitchDeg: 0, rollDeg: 0 };
  }

  getStream(): MediaStream | null {
    return this.stream;
  }

  async start(
    onFrame: (snapshot: FaceTrackingSnapshot) => void,
    onStatus: (status: CameraTrackerStatus, errorMessage?: string) => void,
  ): Promise<void> {
    this.stop();
    onStatus("loading");

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error(
          "Browser tidak mendukung akses kamera (getUserMedia). Pastikan halaman diakses melalui HTTPS atau localhost.",
        );
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
        audio: false,
      });
      this.stream = stream;

      const video = document.createElement("video");
      video.srcObject = stream;
      video.muted = true;
      video.playsInline = true;
      video.autoplay = true;
      await video.play();
      this.videoEl = video;

      const vision = await import("@mediapipe/tasks-vision");
      const { FilesetResolver, FaceLandmarker } = vision;
      const fileset = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_CDN);

      try {
        this.landmarker = (await FaceLandmarker.createFromOptions(fileset, {
          baseOptions: {
            modelAssetPath: MEDIAPIPE_MODEL_URL,
            delegate: "GPU",
          },
          runningMode: "VIDEO",
          numFaces: 1,
          outputFaceBlendshapes: true,
          outputFacialTransformationMatrixes: true,
        })) as unknown as FaceLandmarkerLike;
      } catch {
        // Graceful fallback to CPU delegate when WebGL GPU delegate is unavailable.
        this.landmarker = (await FaceLandmarker.createFromOptions(fileset, {
          baseOptions: {
            modelAssetPath: MEDIAPIPE_MODEL_URL,
            delegate: "CPU",
          },
          runningMode: "VIDEO",
          numFaces: 1,
          outputFaceBlendshapes: true,
          outputFacialTransformationMatrixes: true,
        })) as unknown as FaceLandmarkerLike;
      }

      onStatus("active");
      this.frameTimes = [];
      this.lastVideoTime = -1;

      const loop = () => {
        if (!this.landmarker || !this.videoEl || !this.stream) return;
        const nowMs = performance.now();
        if (
          this.videoEl.readyState >= 2 &&
          this.videoEl.currentTime !== this.lastVideoTime
        ) {
          this.lastVideoTime = this.videoEl.currentTime;
          this.frameTimes.push(nowMs);
          while (this.frameTimes.length > 0 && nowMs - this.frameTimes[0] > 1000) {
            this.frameTimes.shift();
          }

          const result = this.landmarker.detectForVideo(this.videoEl, nowMs);
          const blendList = result.faceBlendshapes?.[0]?.categories;
          const matrixData = result.facialTransformationMatrixes?.[0]?.data;

          if (blendList && blendList.length > 0) {
            const blendshapes: Record<string, number> = {};
            for (const c of blendList) {
              blendshapes[c.categoryName] = c.score;
            }
            const rawEuler = matrixToHeadEuler(matrixData);
            this.lastRawEuler = rawEuler;

            const rawParams = mapFaceResultToIkiParams(blendshapes, rawEuler, {
              ...this.options,
              neutralOffset: this.neutralOffset,
            });

            const smoothed: Record<string, number> = {};
            const nowSec = nowMs / 1000;
            const minCutoff = Math.max(0.45, 3.2 - this.smoothingStrength * 2.5);

            for (const [id, val] of Object.entries(rawParams)) {
              let filter = this.filters.get(id);
              if (!filter) {
                filter = new OneEuroFilter(minCutoff, 0.08, 1.0);
                this.filters.set(id, filter);
              }
              smoothed[id] = filter.filter(val, nowSec);
            }

            onFrame({
              params: smoothed,
              headEuler: rawEuler,
              blendshapes,
              detected: true,
              fps: this.frameTimes.length,
            });
          } else {
            onFrame({
              params: {},
              headEuler: this.lastRawEuler,
              blendshapes: {},
              detected: false,
              fps: this.frameTimes.length,
            });
          }
        }
        this.rafId = requestAnimationFrame(loop);
      };
      this.rafId = requestAnimationFrame(loop);
    } catch (err) {
      this.stop();
      const rawMsg = err instanceof Error ? err.message : String(err);
      let friendly = rawMsg;
      if (rawMsg.includes("Permission denied") || rawMsg.includes("NotAllowed")) {
        friendly =
          "Izin kamera ditolak. Aktifkan izin kamera pada pengaturan browser lalu coba lagi.";
      } else if (rawMsg.includes("NotFoundError") || rawMsg.includes("no device")) {
        friendly = "Webcam tidak ditemukan pada perangkat ini.";
      }
      onStatus("error", friendly);
    }
  }

  stop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.landmarker) {
      try {
        this.landmarker.close();
      } catch {
        // Ignore double-close errors.
      }
      this.landmarker = null;
    }
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
    if (this.videoEl) {
      this.videoEl.srcObject = null;
      this.videoEl = null;
    }
    this.filters.clear();
  }
}
