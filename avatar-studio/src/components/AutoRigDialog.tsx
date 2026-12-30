import {
  AlertCircle,
  Layers,
  Loader2,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { useRef, useState } from "react";
import { LAYER_ROLE_GUIDE } from "../lib/rig-metadata";
import { useStudioStore } from "../store/useStudioStore";
import { StudioDialog } from "./ui/StudioControls";

export function AutoRigDialog() {
  const open = useStudioStore((s) => s.autoRigOpen);
  const setOpen = useStudioStore((s) => s.setAutoRigOpen);
  const busy = useStudioStore((s) => s.autoRigBusy);
  const error = useStudioStore((s) => s.autoRigError);
  const runAutoRigFromFiles = useStudioStore((s) => s.runAutoRigFromFiles);
  const runSampleAutoRig = useStudioStore((s) => s.runSampleAutoRig);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [modelName, setModelName] = useState("");
  const [dragging, setDragging] = useState(false);

  const handleClose = () => {
    if (busy) return;
    setOpen(false);
    setSelectedFiles([]);
    setModelName("");
  };

  const handleFiles = (list: FileList | null) => {
    if (!list || list.length === 0) return;
    setSelectedFiles(Array.from(list));
  };

  const handleSubmit = async () => {
    if (selectedFiles.length === 0) return;
    const ok = await runAutoRigFromFiles(selectedFiles, modelName);
    if (ok) {
      setSelectedFiles([]);
      setModelName("");
    }
  };

  return (
    <StudioDialog
      open={open}
      onClose={handleClose}
      labelledBy="autorig-dialog-title"
    >
      <div className="dialog-header">
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Layers size={18} style={{ color: "var(--maroon)" }} />
          <h1 id="autorig-dialog-title" className="dialog-title">
            Rig Otomatis (PSD / Layer PNG)
          </h1>
        </div>
        <button
          type="button"
          className="btn-ghost-light"
          onClick={handleClose}
          disabled={busy}
          aria-label="Tutup dialog"
        >
          <X size={18} />
        </button>
      </div>

      <div className="dialog-body">
        <div className="alert-box info">
          <Sparkles size={16} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            Semua pemrosesan berjalan <strong>100% di browser</strong> (gratis,
            tanpa upload ke server). Unggah satu file <code>.psd</code> (RGB
            8-bit) atau kumpulan <code>.png</code> berukuran sama dengan nama
            layer standar.
          </div>
        </div>

        <label style={{ display: "flex", flexDirection: "column", gap: 5 }}>
          <span style={{ fontSize: 12.5, fontWeight: 600 }}>
            Nama Karakter (opsional)
          </span>
          <input
            type="text"
            className="part-search"
            placeholder="Misal: Aoi, Midori, Karakterku"
            value={modelName}
            onChange={(e) => setModelName(e.currentTarget.value)}
            disabled={busy}
          />
        </label>

        <div
          className={`dropzone ${dragging ? "dragging" : ""}`}
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            handleFiles(e.dataTransfer.files);
          }}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
        >
          <Upload size={22} style={{ color: "var(--maroon)" }} />
          <div style={{ fontSize: 13.5, fontWeight: 600 }}>
            {selectedFiles.length > 0
              ? `${selectedFiles.length} file dipilih`
              : "Klik atau seret file .psd / .png ke sini"}
          </div>
          <div style={{ fontSize: 11.5, color: "var(--panel-muted)" }}>
            {selectedFiles.length > 0
              ? selectedFiles
                  .slice(0, 6)
                  .map((f) => f.name)
                  .join(", ") +
                (selectedFiles.length > 6
                  ? ` +${selectedFiles.length - 6} lainnya`
                  : "")
              : "Contoh: face.png, eye_L.png, eye_R.png, mouth.png, hair_back.png"}
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".psd,.png,.webp,image/png,image/webp"
            multiple
            hidden
            onChange={(e) => handleFiles(e.currentTarget.files)}
          />
        </div>

        {error && (
          <div className="alert-box error" role="alert">
            <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
            <div>{error}</div>
          </div>
        )}

        <div>
          <div
            style={{
              fontSize: 12,
              fontWeight: 700,
              marginBottom: 8,
              color: "var(--panel-ink)",
            }}
          >
            Panduan Nama Layer Standar
          </div>
          <div className="role-table">
            {LAYER_ROLE_GUIDE.map((role) => (
              <div key={role.file} className="role-chip">
                <code>
                  {role.file} {role.required ? "• wajib" : ""}
                </code>
                <span>{role.desc}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="dialog-footer" style={{ justifyContent: "space-between" }}>
        <button
          type="button"
          className="btn btn-secondary"
          disabled={busy}
          onClick={() => void runSampleAutoRig()}
        >
          {busy ? <Loader2 size={14} className="spin" /> : <Sparkles size={14} />}
          <span>Coba Layer Sampel (5 PNG)</span>
        </button>

        <div style={{ display: "flex", gap: 8 }}>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={busy}
            onClick={handleClose}
          >
            Batal
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy || selectedFiles.length === 0}
            onClick={() => void handleSubmit()}
          >
            {busy ? (
              <>
                <Loader2 size={14} className="spin" />
                <span>Memproses...</span>
              </>
            ) : (
              <span>Buat Rig & Muat</span>
            )}
          </button>
        </div>
      </div>
    </StudioDialog>
  );
}
