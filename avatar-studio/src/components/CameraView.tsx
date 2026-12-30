import {
  AlertCircle,
  Camera,
  CameraOff,
  Crosshair,
  Loader2,
} from "lucide-react";
import { useStudioStore } from "../store/useStudioStore";
import { AvatarStage } from "./AvatarStage";
import { RangeSlider, SwitchToggle } from "./ui/StudioControls";

export function CameraView() {
  const cameraStatus = useStudioStore((s) => s.cameraStatus);
  const cameraError = useStudioStore((s) => s.cameraError);
  const mirrorCamera = useStudioStore((s) => s.mirrorCamera);
  const cameraSensitivity = useStudioStore((s) => s.cameraSensitivity);
  const cameraSmoothing = useStudioStore((s) => s.cameraSmoothing);
  const snapshot = useStudioStore((s) => s.lastTrackingSnapshot);
  const setCameraOptions = useStudioStore((s) => s.setCameraOptions);
  const requestToggleCamera = useStudioStore((s) => s.requestToggleCamera);
  const requestCalibrateCamera = useStudioStore(
    (s) => s.requestCalibrateCamera,
  );

  const metrics = [
    {
      label: "Kedip Kiri",
      val: snapshot?.blendshapes.eyeBlinkLeft ?? 0,
    },
    {
      label: "Kedip Kanan",
      val: snapshot?.blendshapes.eyeBlinkRight ?? 0,
    },
    {
      label: "Bukaan Mulut",
      val: snapshot?.blendshapes.jawOpen ?? 0,
    },
    {
      label: "Senyum",
      val:
        ((snapshot?.blendshapes.mouthSmileLeft ?? 0) +
          (snapshot?.blendshapes.mouthSmileRight ?? 0)) /
        2,
    },
  ];

  return (
    <div className="split-view">
      <AvatarStage />
      <aside className="inspector" aria-label="Panel kamera & face tracking">
        <div className="inspector-scroll">
          <div className="card-cream" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontWeight: 700, fontSize: 13.5 }}>
                Face Tracking Webcam
              </span>
              <span
                className={`badge-pill ${
                  cameraStatus === "active"
                    ? "ok"
                    : cameraStatus === "error"
                      ? "danger"
                      : "maroon"
                }`}
              >
                {cameraStatus === "active"
                  ? `Aktif · ${snapshot?.fps ?? 0} fps`
                  : cameraStatus === "loading"
                    ? "Memuat Model…"
                    : cameraStatus === "error"
                      ? "Gagal"
                      : "Siaga"}
              </span>
            </div>

            <p style={{ margin: 0, fontSize: 12, color: "var(--panel-muted)", lineHeight: 1.45 }}>
              Didukung <strong>MediaPipe FaceLandmarker</strong> langsung di
              browser. Video webcam tidak pernah dikirim ke server mana pun.
            </p>

            {cameraError && (
              <div className="alert-box error" role="alert">
                <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                <div>{cameraError}</div>
              </div>
            )}

            <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 8 }}>
              <button
                type="button"
                className={`btn ${cameraStatus === "active" ? "btn-danger-soft" : "btn-primary"}`}
                disabled={cameraStatus === "loading"}
                onClick={requestToggleCamera}
              >
                {cameraStatus === "loading" ? (
                  <>
                    <Loader2 size={14} className="spin" />
                    <span>Menyiapkan…</span>
                  </>
                ) : cameraStatus === "active" ? (
                  <>
                    <CameraOff size={14} />
                    <span>Matikan Kamera</span>
                  </>
                ) : (
                  <>
                    <Camera size={14} />
                    <span>Buka Kamera</span>
                  </>
                )}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={cameraStatus !== "active"}
                onClick={requestCalibrateCamera}
                title="Jadikan posisi kepala sekarang sebagai titik netral"
              >
                <Crosshair size={14} />
                <span>Netral</span>
              </button>
            </div>
          </div>

          <div className="card-cream" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ fontWeight: 700, fontSize: 13.5 }}>
              Kalibrasi & Filter
            </div>
            <label className="channel-drawer-row" style={{ fontSize: 12.5 }}>
              <span>Mode Cermin (Mirror)</span>
              <SwitchToggle
                checked={mirrorCamera}
                onChange={(mirror) => setCameraOptions({ mirror })}
              />
            </label>
            <label style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              <div className="channel-drawer-row" style={{ fontSize: 12 }}>
                <span>Sensitivitas Kepala & Mulut</span>
                <span className="mono">{cameraSensitivity.toFixed(2)}×</span>
              </div>
              <RangeSlider
                min={0.5}
                max={2.0}
                step={0.05}
                value={cameraSensitivity}
                onChange={(sensitivity) => setCameraOptions({ sensitivity })}
              />
            </label>
            <label style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              <div className="channel-drawer-row" style={{ fontSize: 12 }}>
                <span>Haluskan Getaran (One-Euro)</span>
                <span className="mono">
                  {Math.round(cameraSmoothing * 100)}%
                </span>
              </div>
              <RangeSlider
                min={0.1}
                max={0.95}
                step={0.05}
                value={cameraSmoothing}
                onChange={(smoothing) => setCameraOptions({ smoothing })}
              />
            </label>
          </div>

          <div className="card-cream" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ fontWeight: 700, fontSize: 13.5 }}>
              Telemetri Wajah Langsung
            </div>
            <div className="stats-grid" style={{ gridTemplateColumns: "repeat(3, 1fr)", gap: 6 }}>
              <div className="role-chip">
                <code>Yaw</code>
                <span className="mono">
                  {Math.round(snapshot?.headEuler.yawDeg ?? 0)}°
                </span>
              </div>
              <div className="role-chip">
                <code>Pitch</code>
                <span className="mono">
                  {Math.round(snapshot?.headEuler.pitchDeg ?? 0)}°
                </span>
              </div>
              <div className="role-chip">
                <code>Roll</code>
                <span className="mono">
                  {Math.round(snapshot?.headEuler.rollDeg ?? 0)}°
                </span>
              </div>
            </div>
            {metrics.map((m) => (
              <div key={m.label} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <div className="channel-drawer-row" style={{ fontSize: 12 }}>
                  <span>{m.label}</span>
                  <span className="mono">{Math.round(m.val * 100)}%</span>
                </div>
                <div className="meter-track">
                  <div
                    className="meter-fill"
                    style={{ width: `${Math.round(m.val * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}
