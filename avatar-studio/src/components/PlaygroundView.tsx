import { Mic, MicOff, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { getExpressionLabel, getMotionLabel } from "../lib/rig-metadata";
import {
  useStudioStore,
  type StageBackground,
} from "../store/useStudioStore";
import { AvatarStage } from "./AvatarStage";
import { RangeSlider } from "./ui/StudioControls";

const BACKGROUNDS: readonly { id: StageBackground; label: string }[] = [
  { id: "studio", label: "Studio" },
  { id: "checker", label: "Transparan" },
  { id: "green", label: "Green Screen" },
  { id: "blue", label: "Blue Screen" },
  { id: "cream", label: "Krem" },
];

export function PlaygroundView() {
  const model = useStudioStore((s) => s.model);
  const stageBackground = useStudioStore((s) => s.stageBackground);
  const setStageBackground = useStudioStore((s) => s.setStageBackground);
  const zoom = useStudioStore((s) => s.zoom);
  const setZoom = useStudioStore((s) => s.setZoom);
  const activeExpressionId = useStudioStore((s) => s.activeExpressionId);
  const triggerExpression = useStudioStore((s) => s.triggerExpression);
  const clearExpression = useStudioStore((s) => s.clearExpression);
  const triggerMotion = useStudioStore((s) => s.triggerMotion);
  const micActive = useStudioStore((s) => s.micActive);
  const setMicActive = useStudioStore((s) => s.setMicActive);
  const showToast = useStudioStore((s) => s.showToast);

  const [micLevel, setMicLevel] = useState(0);
  const micCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      micCleanupRef.current?.();
      micCleanupRef.current = null;
      setMicActive(false);
    };
  }, [setMicActive]);

  const toggleMic = async () => {
    if (micActive) {
      micCleanupRef.current?.();
      micCleanupRef.current = null;
      setMicActive(false);
      setMicLevel(0);
      window.dispatchEvent(new CustomEvent("platonik:mic-mouth", { detail: 0 }));
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const ctx = new AudioContext();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);

      let active = true;
      let rafId = 0;

      const tick = () => {
        if (!active) return;
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) {
          const v = (data[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.sqrt(sum / data.length);
        const level = Math.max(0, Math.min(1, (rms - 0.015) * 6.5));
        setMicLevel(level);
        window.dispatchEvent(
          new CustomEvent("platonik:mic-mouth", { detail: level }),
        );
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);

      micCleanupRef.current = () => {
        active = false;
        cancelAnimationFrame(rafId);
        for (const t of stream.getTracks()) t.stop();
        void ctx.close();
      };
      setMicActive(true);
      showToast("Mikrofon aktif — bicara untuk uji lip-sync.");
    } catch {
      showToast("Izin mikrofon ditolak atau tidak tersedia.");
    }
  };

  return (
    <div className="split-view">
      <AvatarStage />
      <aside className="inspector" aria-label="Panel playground">
        <div className="inspector-scroll">
          <div className="card-cream" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ fontWeight: 700, fontSize: 13.5 }}>
              Lip-Sync Mikrofon
            </div>
            <p style={{ margin: 0, fontSize: 12, color: "var(--panel-muted)" }}>
              Menggerakkan bukaan mulut karakter langsung dari volume suara
              mikrofon memakai Web Audio API.
            </p>
            <button
              type="button"
              className={`btn ${micActive ? "btn-danger-soft" : "btn-primary"}`}
              onClick={() => void toggleMic()}
            >
              {micActive ? <MicOff size={15} /> : <Mic size={15} />}
              <span>{micActive ? "Hentikan Mikrofon" : "Mulai Lip-Sync"}</span>
            </button>
            <div className="meter-track">
              <div
                className="meter-fill"
                style={{ width: `${Math.round(micLevel * 100)}%` }}
              />
            </div>
          </div>

          <div className="card-cream" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ fontWeight: 700, fontSize: 13.5 }}>
              Latar Panggung & Zoom
            </div>
            <div className="reaction-grid">
              {BACKGROUNDS.map((bg) => (
                <button
                  key={bg.id}
                  type="button"
                  className={`reaction-btn ${stageBackground === bg.id ? "active" : ""}`}
                  onClick={() => setStageBackground(bg.id)}
                >
                  <span>{bg.label}</span>
                </button>
              ))}
            </div>
            <label style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              <div className="channel-drawer-row" style={{ fontSize: 12 }}>
                <span>Perbesaran (Zoom)</span>
                <span className="mono">{Math.round(zoom * 100)}%</span>
              </div>
              <RangeSlider
                min={0.65}
                max={1.9}
                step={0.05}
                value={zoom}
                onChange={setZoom}
              />
            </label>
          </div>

          {model?.expressions && model.expressions.length > 0 && (
            <div className="card-cream" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontWeight: 700, fontSize: 13.5 }}>Ekspresi</span>
                {activeExpressionId && (
                  <button
                    type="button"
                    className="btn-ghost-light"
                    style={{ fontSize: 11.5 }}
                    onClick={clearExpression}
                  >
                    Netral
                  </button>
                )}
              </div>
              <div className="reaction-grid">
                {model.expressions.map((e) => (
                  <button
                    key={e.id}
                    type="button"
                    className={`reaction-btn ${activeExpressionId === e.id ? "active" : ""}`}
                    onClick={() => triggerExpression(e.id)}
                  >
                    <span>{getExpressionLabel(e.id)}</span>
                    <Sparkles size={12} opacity={0.65} />
                  </button>
                ))}
              </div>
            </div>
          )}

          {model?.motions && Object.keys(model.motions).length > 0 && (
            <div className="card-cream" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <span style={{ fontWeight: 700, fontSize: 13.5 }}>Gestur</span>
              <div className="reaction-grid">
                {Object.keys(model.motions).map((group) => (
                  <button
                    key={group}
                    type="button"
                    className="reaction-btn"
                    onClick={() => triggerMotion(group, 0)}
                  >
                    <span>{getMotionLabel(group)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
