import { Trash2 } from "lucide-react";
import { useStudioStore } from "../store/useStudioStore";
import { RangeSlider } from "./ui/StudioControls";

export function SettingsView() {
  const framing = useStudioStore((s) => s.framing);
  const setFraming = useStudioStore((s) => s.setFraming);
  const zoom = useStudioStore((s) => s.zoom);
  const setZoom = useStudioStore((s) => s.setZoom);
  const clearLocalData = useStudioStore((s) => s.clearLocalData);
  const libraryCharacters = useStudioStore((s) => s.libraryCharacters);

  return (
    <div className="page-scroll">
      <div className="page-inner">
        <div className="page-header">
          <div>
            <h1 className="page-title">Pengaturan Studio</h1>
            <p className="page-subtitle">
              Konfigurasi tampilan kanvas, penyimpanan lokal browser, dan
              lisensi open-source.
            </p>
          </div>
        </div>

        <div className="card-cream" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ fontWeight: 700, fontSize: 14.5 }}>
            Tampilan Kanvas
          </div>
          <div className="channel-drawer-row">
            <span style={{ fontSize: 13 }}>Mode Framing Default</span>
            <div style={{ display: "flex", gap: 6 }}>
              <button
                type="button"
                className={`btn ${framing === "bust" ? "btn-primary" : "btn-secondary"}`}
                onClick={() => setFraming("bust")}
              >
                Potret
              </button>
              <button
                type="button"
                className={`btn ${framing === "full" ? "btn-primary" : "btn-secondary"}`}
                onClick={() => setFraming("full")}
              >
                Penuh
              </button>
            </div>
          </div>
          <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <div className="channel-drawer-row" style={{ fontSize: 13 }}>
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

        <div className="card-cream" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ fontWeight: 700, fontSize: 14.5 }}>
            Penyimpanan Lokal (GitHub Pages Friendly)
          </div>
          <p style={{ margin: 0, fontSize: 13, color: "var(--panel-muted)", lineHeight: 1.5 }}>
            Semua karakter yang kamu impor atau hasilkan lewat Auto-Rig disimpan
            langsung di <strong>IndexedDB</strong> browser perangkat ini tanpa
            mengirim data ke server. Saat ini ada{" "}
            <strong>{libraryCharacters.length}</strong> karakter tersimpan.
          </p>
          <div>
            <button
              type="button"
              className="btn btn-danger-soft"
              disabled={libraryCharacters.length === 0}
              onClick={() => void clearLocalData()}
            >
              <Trash2 size={14} />
              <span>Hapus Semua Karakter Lokal</span>
            </button>
          </div>
        </div>

        <div className="card-cream" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ fontWeight: 700, fontSize: 14.5 }}>
            Teknologi & Lisensi Terbuka
          </div>
          <ul
            style={{
              margin: 0,
              paddingLeft: 18,
              fontSize: 12.5,
              color: "var(--panel-muted)",
              lineHeight: 1.7,
            }}
          >
            <li>
              <strong>Iki (zeikar/iki)</strong> — Engine WebGL2, format{" "}
              <code>.iki</code>, auto-rigger, dan karakter sampel{" "}
              <code>Stella</code> & <code>Kuro</code> (Lisensi MIT).
            </li>
            <li>
              <strong>MediaPipe Tasks Vision</strong> — Pelacakan wajah dan
              blendshape real-time di browser (Apache License 2.0).
            </li>
            <li>
              <strong>ag-psd</strong> — Parser file Photoshop <code>.psd</code>{" "}
              sisi klien (Lisensi MIT).
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
