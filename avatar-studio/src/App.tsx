import { useEffect } from "react";
import { AutoRigDialog } from "./components/AutoRigDialog";
import { AvatarStage } from "./components/AvatarStage";
import { CameraView } from "./components/CameraView";
import { CharactersView } from "./components/CharactersView";
import { CommandPaletteDialog } from "./components/CommandPaletteDialog";
import { DashboardView } from "./components/DashboardView";
import { PlaygroundView } from "./components/PlaygroundView";
import { RiggingInspector } from "./components/RiggingInspector";
import { SettingsView } from "./components/SettingsView";
import { Sidebar } from "./components/Sidebar";
import { useStudioStore, type StudioView } from "./store/useStudioStore";

const VALID_VIEWS: readonly StudioView[] = [
  "dashboard",
  "playground",
  "karakter",
  "rigging",
  "kamera",
  "pengaturan",
];

export function App() {
  const activeView = useStudioStore((s) => s.activeView);
  const setView = useStudioStore((s) => s.setView);
  const loadBuiltinCharacter = useStudioStore((s) => s.loadBuiltinCharacter);
  const hydrateLibrary = useStudioStore((s) => s.hydrateLibrary);
  const toastMessage = useStudioStore((s) => s.toastMessage);

  // Initial load: hydrate IndexedDB library + load Stella by default
  useEffect(() => {
    void hydrateLibrary();
    void loadBuiltinCharacter("stella");
  }, [hydrateLibrary, loadBuiltinCharacter]);

  // Keep hash navigation synchronized
  useEffect(() => {
    const onHashChange = () => {
      const hash = window.location.hash.replace(/^#\/?/, "").toLowerCase();
      if ((VALID_VIEWS as readonly string[]).includes(hash)) {
        setView(hash as StudioView);
      }
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, [setView]);

  return (
    <div className="app-shell">
      <Sidebar />
      <main className="app-main">
        {activeView === "rigging" && (
          <div className="split-view">
            <AvatarStage />
            <RiggingInspector />
          </div>
        )}
        {activeView === "dashboard" && <DashboardView />}
        {activeView === "playground" && <PlaygroundView />}
        {activeView === "karakter" && <CharactersView />}
        {activeView === "kamera" && <CameraView />}
        {activeView === "pengaturan" && <SettingsView />}
      </main>

      <AutoRigDialog />
      <CommandPaletteDialog />

      {toastMessage && (
        <div className="toast-banner" role="status" aria-live="polite">
          {toastMessage}
        </div>
      )}
    </div>
  );
}
