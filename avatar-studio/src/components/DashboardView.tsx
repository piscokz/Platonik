import {
  Camera,
  CheckCircle2,
  Download,
  Play,
  Sliders,
  Sparkles,
  Users,
} from "lucide-react";
import { useStudioStore } from "../store/useStudioStore";

export function DashboardView() {
  const model = useStudioStore((s) => s.model);
  const activeCharacterName = useStudioStore((s) => s.activeCharacterName);
  const activeCharacterSubtitle = useStudioStore(
    (s) => s.activeCharacterSubtitle,
  );
  const validation = useStudioStore((s) => s.validation);
  const libraryCharacters = useStudioStore((s) => s.libraryCharacters);
  const setView = useStudioStore((s) => s.setView);
  const setAutoRigOpen = useStudioStore((s) => s.setAutoRigOpen);
  const downloadCurrentIki = useStudioStore((s) => s.downloadCurrentIki);
  const requestToggleCamera = useStudioStore((s) => s.requestToggleCamera);

  return (
    <div className="page-scroll">
      <div className="page-inner">
        <div className="page-header">
          <div>
            <h1 className="page-title">Dashboard Studio</h1>
            <p className="page-subtitle">
              Ringkasan karakter aktif dan alat rigging 2D berbasis WebGL2 (100%
              lokal di browser).
            </p>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={downloadCurrentIki}
              disabled={!model}
            >
              <Download size={14} />
              <span>Unduh .iki</span>
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setAutoRigOpen(true)}
            >
              <Sparkles size={14} />
              <span>Rig Otomatis</span>
            </button>
          </div>
        </div>

        <div className="stats-grid">
          <div className="stat-card">
            <span className="stat-label">Karakter Aktif</span>
            <span className="stat-value" style={{ fontSize: 20 }}>
              {activeCharacterName}
            </span>
            <span className="stat-hint">{activeCharacterSubtitle}</span>
          </div>

          <div className="stat-card">
            <span className="stat-label">Part & Mesh</span>
            <span className="stat-value">{model?.parts.length ?? 0}</span>
            <span className="stat-hint">
              {model?.parameters.length ?? 0} parameter standar
            </span>
          </div>

          <div className="stat-card">
            <span className="stat-label">Fisika & Ekspresi</span>
            <span className="stat-value">
              {(model?.physics?.length ?? 0) +
                (model?.physicsChains?.length ?? 0)}
            </span>
            <span className="stat-hint">
              {model?.expressions?.length ?? 0} ekspresi ·{" "}
              {Object.keys(model?.motions ?? {}).length} gestur
            </span>
          </div>

          <div className="stat-card">
            <span className="stat-label">Status Validasi</span>
            <span
              className="stat-value"
              style={{
                fontSize: 18,
                color: validation?.passed ? "var(--ok)" : "var(--danger)",
                display: "flex",
                alignItems: "center",
                gap: 6,
              }}
            >
              <CheckCircle2 size={20} />
              <span>{validation?.passed ? "Lolos" : "Periksa"}</span>
            </span>
            <span className="stat-hint">
              {libraryCharacters.length + 2} karakter tersedia di pustaka
            </span>
          </div>
        </div>

        <section>
          <h2 style={{ fontSize: 15, fontWeight: 700, margin: "0 0 10px" }}>
            Akses Cepat
          </h2>
          <div className="quick-actions-grid">
            <button
              type="button"
              className="action-card"
              onClick={() => setView("rigging")}
            >
              <div className="action-card-icon">
                <Sliders size={18} />
              </div>
              <div className="action-card-title">Buka Rigging Studio</div>
              <div className="action-card-desc">
                Uji slider kepala/mata/mulut, atur lapisan part, fisika rambut,
                dan ekspor berkas <code>.iki</code>.
              </div>
            </button>

            <button
              type="button"
              className="action-card"
              onClick={() => setAutoRigOpen(true)}
            >
              <div className="action-card-icon">
                <Sparkles size={18} />
              </div>
              <div className="action-card-title">Auto-Rig PSD / PNG</div>
              <div className="action-card-desc">
                Unggah file Photoshop berlapis atau layer PNG untuk membangun
                avatar <code>.iki</code> otomatis.
              </div>
            </button>

            <button
              type="button"
              className="action-card"
              onClick={() => {
                setView("kamera");
                requestToggleCamera();
              }}
            >
              <div className="action-card-icon">
                <Camera size={18} />
              </div>
              <div className="action-card-title">Face Tracking Kamera</div>
              <div className="action-card-desc">
                Gerakkan avatar secara real-time memakai webcam dan MediaPipe
                langsung di browser.
              </div>
            </button>

            <button
              type="button"
              className="action-card"
              onClick={() => setView("playground")}
            >
              <div className="action-card-icon">
                <Play size={18} />
              </div>
              <div className="action-card-title">Playground & Lip-Sync</div>
              <div className="action-card-desc">
                Uji ekspresi, gestur, mikrofon lip-sync, serta latar green
                screen untuk OBS.
              </div>
            </button>

            <button
              type="button"
              className="action-card"
              onClick={() => setView("karakter")}
            >
              <div className="action-card-icon">
                <Users size={18} />
              </div>
              <div className="action-card-title">Kelola Karakter</div>
              <div className="action-card-desc">
                Pilih karakter bawaan (Stella, Kuro) atau impor dan simpan model
                lokal di IndexedDB.
              </div>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
