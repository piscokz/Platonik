import {
  Camera,
  LayoutGrid,
  Menu,
  Play,
  Search,
  Settings,
  Sliders,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { useStudioStore, type StudioView } from "../store/useStudioStore";

const NAV_ITEMS: readonly {
  id: StudioView;
  label: string;
  icon: typeof LayoutGrid;
}[] = [
  { id: "dashboard", label: "Dashboard", icon: LayoutGrid },
  { id: "playground", label: "Playground", icon: Play },
  { id: "karakter", label: "Karakter", icon: Users },
  { id: "rigging", label: "Rigging", icon: Sliders },
  { id: "kamera", label: "Kamera", icon: Camera },
  { id: "pengaturan", label: "Pengaturan", icon: Settings },
];

export function Sidebar() {
  const activeView = useStudioStore((s) => s.activeView);
  const setView = useStudioStore((s) => s.setView);
  const setCommandPaletteOpen = useStudioStore((s) => s.setCommandPaletteOpen);
  const mobileNavOpen = useStudioStore((s) => s.mobileNavOpen);
  const setMobileNavOpen = useStudioStore((s) => s.setMobileNavOpen);
  const activeCharacterName = useStudioStore((s) => s.activeCharacterName);
  const activeCharacterSubtitle = useStudioStore(
    (s) => s.activeCharacterSubtitle,
  );
  const activeCharacterThumb = useStudioStore((s) => s.activeCharacterThumb);
  const cameraStatus = useStudioStore((s) => s.cameraStatus);

  return (
    <>
      <header className="mobile-topbar">
        <div className="sidebar-brand" style={{ padding: 0 }}>
          <div className="brand-mark" aria-hidden="true">
            <Sparkles size={16} />
          </div>
          <div>
            <div className="brand-name">Platonik Avatar</div>
            <div className="brand-sub">Studio 2D</div>
          </div>
        </div>
        <button
          type="button"
          className="stage-icon-btn"
          aria-label="Buka navigasi"
          onClick={() => setMobileNavOpen(!mobileNavOpen)}
        >
          {mobileNavOpen ? <X size={16} /> : <Menu size={16} />}
        </button>
      </header>

      {mobileNavOpen && (
        <div
          className="mobile-backdrop"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      <aside className={`sidebar ${mobileNavOpen ? "mobile-open" : ""}`}>
        <div className="sidebar-brand">
          <div className="brand-mark" aria-hidden="true">
            <Sparkles size={16} />
          </div>
          <div>
            <div className="brand-name">Platonik Avatar</div>
            <div className="brand-sub">Studio 2D · .iki</div>
          </div>
        </div>

        <button
          type="button"
          className="search-trigger"
          onClick={() => setCommandPaletteOpen(true)}
          aria-label="Cari perintah atau karakter"
        >
          <span className="search-trigger-left">
            <Search size={14} />
            <span>Cari</span>
          </span>
          <span className="kbd-group" aria-hidden="true">
            <kbd className="kbd-chip">⌘</kbd>
            <kbd className="kbd-chip">K</kbd>
          </span>
        </button>

        <nav className="sidebar-nav" aria-label="Navigasi utama">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const isActive = activeView === id;
            return (
              <button
                key={id}
                type="button"
                className={`nav-item ${isActive ? "active" : ""}`}
                aria-current={isActive ? "page" : undefined}
                onClick={() => setView(id)}
              >
                <Icon size={16} aria-hidden="true" />
                <span>{label}</span>
                {id === "kamera" && cameraStatus === "active" && (
                  <span className="nav-dot" title="Kamera aktif" />
                )}
              </button>
            );
          })}
        </nav>

        <button
          type="button"
          className="sidebar-active-card"
          onClick={() => setView("karakter")}
          title="Ganti atau kelola karakter aktif"
        >
          <div className="active-avatar-thumb">
            {activeCharacterThumb ? (
              <img src={activeCharacterThumb} alt="" />
            ) : (
              <span>{activeCharacterName.slice(0, 1).toUpperCase()}</span>
            )}
          </div>
          <div className="active-avatar-info">
            <div className="active-avatar-name">{activeCharacterName}</div>
            <div className="active-avatar-meta">{activeCharacterSubtitle}</div>
          </div>
        </button>
      </aside>
    </>
  );
}
