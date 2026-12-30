import {
  BookmarkPlus,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { useRef } from "react";
import { formatBytes } from "../lib/rig-metadata";
import {
  BUILTIN_CHARACTERS,
  useStudioStore,
} from "../store/useStudioStore";

export function CharactersView() {
  const activeCharacterId = useStudioStore((s) => s.activeCharacterId);
  const libraryCharacters = useStudioStore((s) => s.libraryCharacters);
  const loadBuiltinCharacter = useStudioStore((s) => s.loadBuiltinCharacter);
  const loadSavedCharacter = useStudioStore((s) => s.loadSavedCharacter);
  const deleteLibraryCharacter = useStudioStore(
    (s) => s.deleteLibraryCharacter,
  );
  const importIkiFile = useStudioStore((s) => s.importIkiFile);
  const saveCurrentToLibrary = useStudioStore((s) => s.saveCurrentToLibrary);
  const setAutoRigOpen = useStudioStore((s) => s.setAutoRigOpen);
  const setView = useStudioStore((s) => s.setView);
  const fileInputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="page-scroll">
      <div className="page-inner">
        <div className="page-header">
          <div>
            <h1 className="page-title">Pustaka Karakter</h1>
            <p className="page-subtitle">
              Pilih model sampel bawaan, impor berkas <code>.iki</code>, atau
              simpan hasil auto-rig secara lokal di browser (IndexedDB).
            </p>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => void saveCurrentToLibrary()}
            >
              <BookmarkPlus size={14} />
              <span>Simpan Aktif</span>
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={14} />
              <span>Impor .iki</span>
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setAutoRigOpen(true)}
            >
              <Sparkles size={14} />
              <span>Rig Otomatis</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".iki,.json"
              hidden
              onChange={(e) => {
                const f = e.currentTarget.files?.[0];
                e.currentTarget.value = "";
                if (f) {
                  void importIkiFile(f).then(() => setView("rigging"));
                }
              }}
            />
          </div>
        </div>

        <section>
          <h2 style={{ fontSize: 15, fontWeight: 700, margin: "0 0 10px" }}>
            Karakter Bawaan (MIT)
          </h2>
          <div className="character-grid">
            {BUILTIN_CHARACTERS.map((char) => {
              const isActive = activeCharacterId === char.id;
              return (
                <article
                  key={char.id}
                  className={`character-card ${isActive ? "active" : ""}`}
                >
                  <div className="character-card-banner">
                    <span className="character-badge">Bawaan</span>
                    {isActive && (
                      <span className="character-badge live">Aktif</span>
                    )}
                    <span
                      style={{
                        fontSize: 42,
                        fontWeight: 700,
                        letterSpacing: "-0.04em",
                      }}
                    >
                      {char.name.slice(0, 2).toUpperCase()}
                    </span>
                  </div>
                  <div className="character-card-body">
                    <div className="character-card-name">{char.name}</div>
                    <div className="character-card-sub">{char.subtitle}</div>
                    <p
                      style={{
                        margin: "4px 0 0",
                        fontSize: 12,
                        color: "var(--panel-muted)",
                        lineHeight: 1.4,
                      }}
                    >
                      {char.description}
                    </p>
                    <div className="character-card-actions">
                      <button
                        type="button"
                        className={`btn ${isActive ? "btn-secondary" : "btn-primary"}`}
                        style={{ flex: 1 }}
                        onClick={() => {
                          void loadBuiltinCharacter(char.id).then(() =>
                            setView("rigging"),
                          );
                        }}
                      >
                        <span>{isActive ? "Buka Studio" : "Gunakan"}</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        <section>
          <h2 style={{ fontSize: 15, fontWeight: 700, margin: "0 0 10px" }}>
            Tersimpan di Browser ({libraryCharacters.length})
          </h2>
          {libraryCharacters.length === 0 ? (
            <div className="alert-box info">
              <div>
                Belum ada karakter kustom tersimpan. Impor berkas{" "}
                <code>.iki</code> atau buat karakter baru lewat tombol{" "}
                <strong>Rig Otomatis</strong>.
              </div>
            </div>
          ) : (
            <div className="character-grid">
              {libraryCharacters.map((rec) => {
                const isActive = activeCharacterId === rec.id;
                return (
                  <article
                    key={rec.id}
                    className={`character-card ${isActive ? "active" : ""}`}
                  >
                    <div className="character-card-banner">
                      <span className="character-badge">
                        {rec.source === "autorig" ? "Auto-Rig" : "Impor"}
                      </span>
                      {isActive && (
                        <span className="character-badge live">Aktif</span>
                      )}
                      {rec.thumbnailDataUrl ? (
                        <img src={rec.thumbnailDataUrl} alt={rec.name} />
                      ) : (
                        <span style={{ fontSize: 38, fontWeight: 700 }}>
                          {rec.name.slice(0, 1).toUpperCase()}
                        </span>
                      )}
                    </div>
                    <div className="character-card-body">
                      <div className="character-card-name">{rec.name}</div>
                      <div className="character-card-sub">
                        {rec.partCount} part · {formatBytes(rec.fileSizeBytes)}
                      </div>
                      <div className="character-card-actions">
                        <button
                          type="button"
                          className="btn btn-primary"
                          style={{ flex: 1 }}
                          onClick={() => {
                            void loadSavedCharacter(rec.id).then(() =>
                              setView("rigging"),
                            );
                          }}
                        >
                          <span>{isActive ? "Buka Studio" : "Muat"}</span>
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger-soft"
                          aria-label={`Hapus ${rec.name}`}
                          onClick={() => void deleteLibraryCharacter(rec.id)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
