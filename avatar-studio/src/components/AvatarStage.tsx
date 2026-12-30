import {
  HairChainMotion,
  IkiMotion,
  IkiPlayer,
  PhysicsMotion,
  type IkiView,
} from "@ikijs/engine";
import { StandardParameter, type IkiModel } from "@ikijs/format";
import {
  Loader2,
  Redo2,
  RotateCcw,
  Undo2,
  Upload,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  WebcamFaceTracker,
  type FaceTrackingSnapshot,
} from "../lib/face-tracking";
import {
  computeAvatarView,
  computeFaceCenter,
  computeGazeTarget,
} from "../lib/view-framing";
import {
  registerEngineCallbacks,
  useStudioStore,
  type DriveMode,
} from "../store/useStudioStore";

const MODE_OPTIONS: readonly { id: DriveMode; label: string }[] = [
  { id: "pointer", label: "Ikuti penunjuk" },
  { id: "autoplay", label: "Putar semua" },
  { id: "manual", label: "Manual" },
];

export function AvatarStage({ compact = false }: { compact?: boolean }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pipVideoRef = useRef<HTMLVideoElement>(null);

  const playerRef = useRef<IkiPlayer | null>(null);
  const motionRef = useRef<IkiMotion | null>(null);
  const physicsRef = useRef<PhysicsMotion | null>(null);
  const chainsRef = useRef<HairChainMotion | null>(null);
  const trackerRef = useRef<WebcamFaceTracker | null>(null);
  const viewRef = useRef<IkiView | null>(null);
  const faceRef = useRef<{ x: number; y: number }>({ x: 0.5, y: 0.4 });
  const pointerRef = useRef<{ x: number; y: number } | undefined>(undefined);
  const loadedModelRef = useRef<IkiModel | null>(null);
  const contentBoundsRef = useRef<IkiView | undefined>(undefined);
  const lastUiSyncRef = useRef(0);
  const autoplayDemoTimerRef = useRef(0);
  const autoplayExprIndexRef = useRef(0);

  const [webglError, setWebglError] = useState<string | null>(null);
  const [draggingFile, setDraggingFile] = useState(false);

  const model = useStudioStore((s) => s.model);
  const modelRevision = useStudioStore((s) => s.modelRevision);
  const driveMode = useStudioStore((s) => s.driveMode);
  const setDriveMode = useStudioStore((s) => s.setDriveMode);
  const framing = useStudioStore((s) => s.framing);
  const setFraming = useStudioStore((s) => s.setFraming);
  const zoom = useStudioStore((s) => s.zoom);
  const stageBackground = useStudioStore((s) => s.stageBackground);
  const isLoadingModel = useStudioStore((s) => s.isLoadingModel);
  const loadError = useStudioStore((s) => s.loadError);
  const canUndo = useStudioStore((s) => s.canUndo);
  const canRedo = useStudioStore((s) => s.canRedo);
  const undo = useStudioStore((s) => s.undo);
  const redo = useStudioStore((s) => s.redo);
  const resetPose = useStudioStore((s) => s.resetPose);
  const importIkiFile = useStudioStore((s) => s.importIkiFile);
  const cameraStatus = useStudioStore((s) => s.cameraStatus);
  const mirrorCamera = useStudioStore((s) => s.mirrorCamera);
  const cameraSensitivity = useStudioStore((s) => s.cameraSensitivity);
  const cameraSmoothing = useStudioStore((s) => s.cameraSmoothing);
  const lastTrackingSnapshot = useStudioStore((s) => s.lastTrackingSnapshot);
  const cameraToggleRequest = useStudioStore((s) => s.cameraToggleRequest);
  const cameraStopRequest = useStudioStore((s) => s.cameraStopRequest);
  const cameraCalibrateRequest = useStudioStore(
    (s) => s.cameraCalibrateRequest,
  );
  const activeView = useStudioStore((s) => s.activeView);

  // Sync camera PIP video element whenever active stream changes
  useEffect(() => {
    const video = pipVideoRef.current;
    const tracker = trackerRef.current;
    if (!video || !tracker) return;
    if (cameraStatus === "active") {
      const stream = tracker.getStream();
      if (stream && video.srcObject !== stream) {
        video.srcObject = stream;
        void video.play().catch(() => {});
      }
    } else if (video.srcObject) {
      video.srcObject = null;
    }
  }, [cameraStatus, activeView]);

  // Apply Framing helper
  const refreshViewFraming = () => {
    const player = playerRef.current;
    const canvas = canvasRef.current;
    const currentModel = loadedModelRef.current;
    if (!player || !canvas || !currentModel) return;
    const state = useStudioStore.getState();
    const view = computeAvatarView(
      currentModel,
      contentBoundsRef.current,
      canvas.width,
      canvas.height,
      state.framing,
      state.zoom,
    );
    viewRef.current = view;
    player.setView(view);
    faceRef.current = computeFaceCenter(currentModel, view);
  };

  // Initialize WebGL2 IkiPlayer once
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let player: IkiPlayer;
    try {
      player = new IkiPlayer(canvas);
      player.start();
      playerRef.current = player;
      setWebglError(null);
    } catch (err) {
      setWebglError(
        err instanceof Error
          ? err.message
          : "WebGL2 tidak tersedia di browser ini.",
      );
      return;
    }

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      refreshViewFraming();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();

    registerEngineCallbacks({
      setParam: (id, value) => {
        player.setParameter(id, value);
      },
      playExpression: (id) => {
        motionRef.current?.playExpression(id);
      },
      stopExpression: () => {
        motionRef.current?.stopExpression();
      },
      playMotion: (group, index = 0) => {
        motionRef.current?.playMotion(group, index);
      },
      setLoop: (group) => {
        motionRef.current?.setLoop(group);
      },
      nudgePhysics: () => {
        // PhysicsMotion responds automatically to parameter changes in rAF loop
      },
      captureThumbnail: () => {
        try {
          player.renderFrame();
          return canvas.toDataURL("image/png");
        } catch {
          return null;
        }
      },
    });

    return () => {
      observer.disconnect();
      registerEngineCallbacks(null);
      trackerRef.current?.stop();
      trackerRef.current = null;
      player.destroy();
      playerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load model whenever modelRevision bumps
  useEffect(() => {
    const player = playerRef.current;
    if (!player || !model) return;
    let cancelled = false;

    const run = async () => {
      try {
        player.cancelLoad();
        const { superseded } = await player.load(model);
        if (cancelled || superseded) return;

        loadedModelRef.current = model;
        contentBoundsRef.current = player.getContentBounds();

        // Rebuild motion & standalone physics drivers
        motionRef.current = new IkiMotion(
          model,
          (id) => player.getParameter(id),
          (id, value) => {
            const cfg = useStudioStore.getState().channelConfigs[id];
            if (cfg && !cfg.enabled) return;
            player.setParameter(id, value);
          },
        );
        physicsRef.current = new PhysicsMotion(
          model.physics ?? [],
          model.parameters,
          (id) => player.getParameter(id),
          (id, value) => player.setParameter(id, value),
        );
        chainsRef.current = new HairChainMotion(
          model.physicsChains ?? [],
          model.parameters,
          model.deformers ?? [],
          (id) => player.getParameter(id),
          (id, value) => player.setParameter(id, value),
        );

        refreshViewFraming();
      } catch (err) {
        console.error("Gagal memuat model ke IkiPlayer:", err);
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modelRevision]);

  // Reframe when framing or zoom changes
  useEffect(() => {
    refreshViewFraming();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [framing, zoom]);

  // Main animation loop decoupled cleanly by DriveMode
  useEffect(() => {
    let rafId = 0;

    const tick = (now: number) => {
      const player = playerRef.current;
      const state = useStudioStore.getState();

      if (player && loadedModelRef.current) {
        const mode = state.driveMode;

        if (mode === "pointer" && motionRef.current) {
          const canvas = canvasRef.current;
          const stage = stageRef.current;
          if (pointerRef.current && canvas && stage) {
            const gaze = computeGazeTarget(
              pointerRef.current,
              faceRef.current,
              canvas.getBoundingClientRect(),
              stage.getBoundingClientRect(),
            );
            motionRef.current.setGazeTarget(gaze.x, gaze.y);
          } else {
            motionRef.current.clearGazeTarget();
          }
          motionRef.current.update(now);
        } else if (mode === "autoplay" && motionRef.current) {
          // Smooth showcase wave + gentle gaze drift + cycle expressions every 4.2s
          const t = now / 1000;
          motionRef.current.setGazeTarget(
            Math.sin(t * 0.7) * 0.55,
            Math.sin(t * 0.45) * 0.25,
          );
          motionRef.current.update(now);

          const exprs = loadedModelRef.current.expressions ?? [];
          if (
            exprs.length > 0 &&
            !state.activeExpressionId &&
            now - autoplayDemoTimerRef.current > 4200
          ) {
            autoplayDemoTimerRef.current = now;
            const nextExpr = exprs[autoplayExprIndexRef.current % exprs.length];
            autoplayExprIndexRef.current += 1;
            motionRef.current.playExpression(nextExpr.id);
          }
        } else {
          // Manual & Camera modes: keep hair & accessory physics alive without overriding user sliders / webcam
          physicsRef.current?.update(now);
          chainsRef.current?.update(now);
        }

        // Throttle React UI snapshot sync (~12 Hz) so sliders/meters stay silky at 60fps
        if (
          mode !== "manual" &&
          now - lastUiSyncRef.current > 85
        ) {
          lastUiSyncRef.current = now;
          const snapshot: Record<string, number> = {};
          for (const p of loadedModelRef.current.parameters) {
            snapshot[p.id] = player.getParameter(p.id);
          }
          state.syncParameterSnapshot(snapshot);
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Webcam Face Tracking lifecycle
  const stopCamera = () => {
    trackerRef.current?.stop();
    useStudioStore.getState().setCameraStatus("idle", null);
    useStudioStore.getState().setLastTrackingSnapshot(null);
  };

  const startCamera = async () => {
    if (!trackerRef.current) {
      trackerRef.current = new WebcamFaceTracker();
    }
    const tracker = trackerRef.current;
    const state = useStudioStore.getState();
    tracker.setOptions({
      mirror: state.mirrorCamera,
      sensitivity: state.cameraSensitivity,
      smoothing: state.cameraSmoothing,
    });

    await tracker.start(
      (snapshot: FaceTrackingSnapshot) => {
        const current = useStudioStore.getState();
        current.setLastTrackingSnapshot(snapshot);
        if (!snapshot.detected || !playerRef.current) return;

        for (const [id, val] of Object.entries(snapshot.params)) {
          const cfg = current.channelConfigs[id];
          if (cfg && !cfg.enabled) continue;
          const param = loadedModelRef.current?.parameters.find(
            (p) => p.id === id,
          );
          if (!param) continue;
          const gain = cfg?.gain ?? 1;
          const sign = cfg?.inverted ? -1 : 1;
          const adjusted = Math.max(
            param.min,
            Math.min(param.max, val * gain * sign),
          );
          playerRef.current.setParameter(id, adjusted);
        }
      },
      (status, errorMessage) => {
        const st = useStudioStore.getState();
        st.setCameraStatus(status, errorMessage ?? null);
        if (status === "active") {
          st.showToast("Kamera aktif — face tracking berjalan di browser.");
        } else if (status === "error" && errorMessage) {
          st.showToast(errorMessage);
        }
      },
    );
  };

  // Sync camera options live
  useEffect(() => {
    trackerRef.current?.setOptions({
      mirror: mirrorCamera,
      sensitivity: cameraSensitivity,
      smoothing: cameraSmoothing,
    });
  }, [mirrorCamera, cameraSensitivity, cameraSmoothing]);

  // Listen to toggle / stop / calibrate requests from store buttons
  const prevToggleRef = useRef(cameraToggleRequest);
  useEffect(() => {
    if (cameraToggleRequest === prevToggleRef.current) return;
    prevToggleRef.current = cameraToggleRequest;
    const status = useStudioStore.getState().cameraStatus;
    if (status === "active" || status === "loading") {
      stopCamera();
      useStudioStore.getState().showToast("Kamera dimatikan.");
    } else {
      void startCamera();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraToggleRequest]);

  const prevStopRef = useRef(cameraStopRequest);
  useEffect(() => {
    if (cameraStopRequest === prevStopRef.current) return;
    prevStopRef.current = cameraStopRequest;
    stopCamera();
  }, [cameraStopRequest]);

  const prevCalibRef = useRef(cameraCalibrateRequest);
  useEffect(() => {
    if (cameraCalibrateRequest === prevCalibRef.current) return;
    prevCalibRef.current = cameraCalibrateRequest;
    trackerRef.current?.calibrateNeutral();
    useStudioStore.getState().showToast("Pose netral kamera berhasil disetel.");
  }, [cameraCalibrateRequest]);

  // Keyboard Undo / Redo
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [undo, redo]);

  // Quick helper to handle dropped .iki file
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    if (!/\.(iki|json)$/i.test(file.name)) {
      useStudioStore
        .getState()
        .showToast("Seret satu berkas .iki atau .json yang valid.");
      return;
    }
    void importIkiFile(file);
  };

  // Expose live mouth open when user activates microphone in Playground
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<number>).detail;
      if (typeof detail === "number" && playerRef.current) {
        playerRef.current.setParameter(StandardParameter.MouthOpen, detail);
      }
    };
    window.addEventListener("platonik:mic-mouth", handler);
    return () => window.removeEventListener("platonik:mic-mouth", handler);
  }, []);

  const bgClass =
    stageBackground === "studio" ? "" : `bg-${stageBackground}`;

  return (
    <div
      ref={stageRef}
      className={`stage-shell ${bgClass}`}
      onPointerMove={(e) => {
        pointerRef.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerLeave={() => {
        pointerRef.current = undefined;
      }}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setDraggingFile(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setDraggingFile(false);
        }
      }}
      onDrop={handleDrop}
    >
      <canvas
        ref={canvasRef}
        className="stage-canvas"
        aria-label="Kanvas pratinjau avatar 2D WebGL2"
      />

      {!compact && (
        <>
          <div className="stage-top-left">
            <div className="stage-chip-group" role="group" aria-label="Framing">
              <button
                type="button"
                className={`stage-chip-btn ${framing === "bust" ? "active" : ""}`}
                onClick={() => setFraming("bust")}
              >
                Potret
              </button>
              <button
                type="button"
                className={`stage-chip-btn ${framing === "full" ? "active" : ""}`}
                onClick={() => setFraming("full")}
              >
                Penuh
              </button>
            </div>
            <button
              type="button"
              className="stage-icon-btn"
              onClick={resetPose}
              title="Reset pose ke netral"
            >
              <RotateCcw size={13} />
              <span>Reset</span>
            </button>
          </div>

          <div className="stage-top-right">
            <button
              type="button"
              className="stage-icon-btn"
              disabled={!canUndo}
              onClick={undo}
              aria-label="Batalkan perubahan (Undo)"
              title="Undo (Ctrl+Z)"
            >
              <Undo2 size={14} />
            </button>
            <button
              type="button"
              className="stage-icon-btn"
              disabled={!canRedo}
              onClick={redo}
              aria-label="Ulangi perubahan (Redo)"
              title="Redo (Ctrl+Shift+Z)"
            >
              <Redo2 size={14} />
            </button>
          </div>
        </>
      )}

      {cameraStatus === "active" && activeView !== "kamera" && (
        <div className="camera-pip">
          <video
            ref={pipVideoRef}
            muted
            playsInline
            autoPlay
            className={mirrorCamera ? "mirrored" : ""}
          />
          <div className="camera-pip-badge">
            <span
              className={`live-dot ${lastTrackingSnapshot?.detected ? "" : "miss"}`}
            />
            <span>
              {lastTrackingSnapshot?.detected
                ? `${lastTrackingSnapshot.fps} fps`
                : "Mencari wajah"}
            </span>
          </div>
        </div>
      )}

      <div className="stage-bottom-bar">
        <div className="mode-pill" role="group" aria-label="Mode gerak avatar">
          {MODE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={`mode-pill-btn ${driveMode === opt.id ? "active" : ""}`}
              onClick={() => {
                if (driveMode === "camera" && opt.id !== "camera") {
                  stopCamera();
                }
                setDriveMode(opt.id);
              }}
            >
              {opt.label}
            </button>
          ))}
          {driveMode === "camera" && (
            <span
              className="mode-pill-btn active"
              style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
            >
              <span className="live-dot" />
              Kamera
            </span>
          )}
        </div>
      </div>

      {draggingFile && (
        <div className="stage-drop-overlay">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Upload size={20} />
            <span>Lepas berkas .iki di sini untuk memuat karakter</span>
          </div>
        </div>
      )}

      {(isLoadingModel || webglError || loadError) && (
        <div className="stage-overlay">
          <div className="stage-overlay-card">
            {isLoadingModel ? (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 10,
                }}
              >
                <Loader2 size={18} className="spin" />
                <span>Memuat model avatar WebGL2…</span>
              </div>
            ) : (
              <div>
                <div style={{ fontWeight: 700, marginBottom: 6 }}>
                  Tidak dapat menampilkan avatar
                </div>
                <div style={{ fontSize: 12.5, color: "var(--sidebar-muted)" }}>
                  {webglError ?? loadError}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
