import {
  Camera,
  Download,
  LayoutGrid,
  Play,
  RotateCcw,
  Settings,
  Sliders,
  Sparkles,
  Users,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  BUILTIN_CHARACTERS,
  useStudioStore,
} from "../store/useStudioStore";
import { StudioDialog } from "./ui/StudioControls";

interface CommandItem {
  id: string;
  label: string;
  sub: string;
  icon: typeof Sliders;
  run: () => void;
}

export function CommandPaletteDialog() {
  const open = useStudioStore((s) => s.commandPaletteOpen);
  const setOpen = useStudioStore((s) => s.setCommandPaletteOpen);
  const setView = useStudioStore((s) => s.setView);
  const setAutoRigOpen = useStudioStore((s) => s.setAutoRigOpen);
  const requestToggleCamera = useStudioStore((s) => s.requestToggleCamera);
  const downloadCurrentIki = useStudioStore((s) => s.downloadCurrentIki);
  const resetPose = useStudioStore((s) => s.resetPose);
  const loadBuiltinCharacter = useStudioStore((s) => s.loadBuiltinCharacter);
  const loadSavedCharacter = useStudioStore((s) => s.loadSavedCharacter);
  const libraryCharacters = useStudioStore((s) => s.libraryCharacters);

  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen(!useStudioStore.getState().commandPaletteOpen);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [setOpen]);

  const commands = useMemo<CommandItem[]>(() => {
    const base: CommandItem[] = [
      {
        id: "nav-rigging",
        label: "Buka Rigging Studio",
        sub: "Slider, validasi, part, fisika, reaksi",
        icon: Sliders,
        run: () => setView("rigging"),
      },
      {
        id: "nav-dashboard",
        label: "Buka Dashboard",
        sub: "Ringkasan avatar & statistik",
        icon: LayoutGrid,
        run: () => setView("dashboard"),
      },
      {
        id: "nav-playground",
        label: "Buka Playground",
        sub: "Uji ekspresi, lip-sync mikrofon, chroma key",
        icon: Play,
        run: () => setView("playground"),
      },
      {
        id: "nav-karakter",
        label: "Buka Pustaka Karakter",
        sub: "Ganti, impor, atau hapus avatar",
        icon: Users,
        run: () => setView("karakter"),
      },
      {
        id: "nav-kamera",
        label: "Buka Studio Kamera",
        sub: "Face tracking webcam MediaPipe",
        icon: Camera,
        run: () => setView("kamera"),
      },
      {
        id: "nav-pengaturan",
        label: "Buka Pengaturan",
        sub: "Tampilan panggung, cache, lisensi",
        icon: Settings,
        run: () => setView("pengaturan"),
      },
      {
        id: "act-autorig",
        label: "Rig Otomatis (PSD / Layer PNG)",
        sub: "Buat model .iki baru di browser",
        icon: Sparkles,
        run: () => setAutoRigOpen(true),
      },
      {
        id: "act-camera",
        label: "Aktifkan / Matikan Kamera",
        sub: "Mulai atau hentikan face tracking",
        icon: Camera,
        run: () => requestToggleCamera(),
      },
      {
        id: "act-export",
        label: "Unduh berkas .iki",
        sub: "Simpan rig & gambar dalam satu file JSON",
        icon: Download,
        run: () => downloadCurrentIki(),
      },
      {
        id: "act-reset",
        label: "Reset Pose ke Netral",
        sub: "Kembalikan seluruh slider ke posisi awal",
        icon: RotateCcw,
        run: () => resetPose(),
      },
    ];

    for (const c of BUILTIN_CHARACTERS) {
      base.push({
        id: `char-${c.id}`,
        label: `Muat Karakter: ${c.name}`,
        sub: c.subtitle,
        icon: Users,
        run: () => void loadBuiltinCharacter(c.id),
      });
    }
    for (const c of libraryCharacters) {
      base.push({
        id: `saved-${c.id}`,
        label: `Muat Tersimpan: ${c.name}`,
        sub: c.subtitle,
        icon: Users,
        run: () => void loadSavedCharacter(c.id),
      });
    }
    return base;
  }, [
    setView,
    setAutoRigOpen,
    requestToggleCamera,
    downloadCurrentIki,
    resetPose,
    loadBuiltinCharacter,
    loadSavedCharacter,
    libraryCharacters,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.sub.toLowerCase().includes(q),
    );
  }, [commands, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query, open]);

  const execute = (item: CommandItem) => {
    setOpen(false);
    setQuery("");
    item.run();
  };

  return (
    <StudioDialog
      open={open}
      onClose={() => {
        setOpen(false);
        setQuery("");
      }}
      labelledBy="cmd-palette-title"
      theme="dark"
    >
      <h1 id="cmd-palette-title" className="sr-only">
        Pencarian Perintah Cepat
      </h1>
      <input
        type="text"
        className="cmd-input"
        placeholder="Cari menu, karakter, atau aksi (misal: Kamera, Stella, Unduh)..."
        value={query}
        autoFocus
        onChange={(e) => setQuery(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setSelectedIndex((i) => Math.min(filtered.length - 1, i + 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setSelectedIndex((i) => Math.max(0, i - 1));
          } else if (e.key === "Enter" && filtered[selectedIndex]) {
            e.preventDefault();
            execute(filtered[selectedIndex]);
          }
        }}
      />
      <div className="cmd-list" role="listbox" aria-label="Hasil perintah">
        {filtered.length === 0 ? (
          <div
            style={{
              padding: "20px 16px",
              fontSize: 13,
              color: "var(--sidebar-muted)",
              textAlign: "center",
            }}
          >
            Tidak ada perintah yang cocok dengan "{query}".
          </div>
        ) : (
          filtered.map((item, idx) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                role="option"
                aria-selected={idx === selectedIndex}
                className={`cmd-item ${idx === selectedIndex ? "selected" : ""}`}
                onClick={() => execute(item)}
                onMouseEnter={() => setSelectedIndex(idx)}
              >
                <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <Icon size={15} />
                  <span>{item.label}</span>
                </span>
                <span className="cmd-item-sub">{item.sub}</span>
              </button>
            );
          })
        )}
      </div>
    </StudioDialog>
  );
}
