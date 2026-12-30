import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Loader2,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Wind,
  XCircle,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import {
  PARAMETER_GROUPS,
  QUICK_SLIDER_IDS,
  getExpressionLabel,
  getMotionLabel,
  getParameterMeta,
  normalizeParameterRatio,
} from "../lib/rig-metadata";
import {
  useStudioStore,
  type InspectorTab,
} from "../store/useStudioStore";
import { RangeSlider, SwitchToggle } from "./ui/StudioControls";

const TABS: readonly { id: InspectorTab; label: string }[] = [
  { id: "gerak", label: "Gerak" },
  { id: "part", label: "Part" },
  { id: "rambut", label: "Rambut" },
  { id: "reaksi", label: "Reaksi" },
];

export function RiggingInspector() {
  const model = useStudioStore((s) => s.model);
  const paramValues = useStudioStore((s) => s.paramValues);
  const channelConfigs = useStudioStore((s) => s.channelConfigs);
  const validation = useStudioStore((s) => s.validation);
  const inspectorTab = useStudioStore((s) => s.inspectorTab);
  const setInspectorTab = useStudioStore((s) => s.setInspectorTab);
  const setParameterValue = useStudioStore((s) => s.setParameterValue);
  const setChannelConfig = useStudioStore((s) => s.setChannelConfig);
  const revalidate = useStudioStore((s) => s.revalidate);
  const downloadCurrentIki = useStudioStore((s) => s.downloadCurrentIki);
  const setAutoRigOpen = useStudioStore((s) => s.setAutoRigOpen);
  const cameraStatus = useStudioStore((s) => s.cameraStatus);
  const requestToggleCamera = useStudioStore((s) => s.requestToggleCamera);
  const selectedPartId = useStudioStore((s) => s.selectedPartId);
  const setSelectedPartId = useStudioStore((s) => s.setSelectedPartId);
  const setPartOpacity = useStudioStore((s) => s.setPartOpacity);
  const shiftPartOrder = useStudioStore((s) => s.shiftPartOrder);
  const updatePhysicsRig = useStudioStore((s) => s.updatePhysicsRig);
  const nudgeHairPhysics = useStudioStore((s) => s.nudgeHairPhysics);
  const activeExpressionId = useStudioStore((s) => s.activeExpressionId);
  const activeLoopGroup = useStudioStore((s) => s.activeLoopGroup);
  const triggerExpression = useStudioStore((s) => s.triggerExpression);
  const clearExpression = useStudioStore((s) => s.clearExpression);
  const triggerMotion = useStudioStore((s) => s.triggerMotion);
  const selectLoop = useStudioStore((s) => s.selectLoop);

  const [validationOpen, setValidationOpen] = useState(false);
  const [expandedParamId, setExpandedParamId] = useState<string | null>(null);
  const [partQuery, setPartQuery] = useState("");
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const paramById = useMemo(() => {
    const map = new Map(
      (model?.parameters ?? []).map((p) => [p.id, p] as const),
    );
    return map;
  }, [model]);

  const quickSliders = useMemo(() => {
    if (!model) return [];
    const list = QUICK_SLIDER_IDS.map((id) => paramById.get(id)).filter(
      (p): p is NonNullable<typeof p> => Boolean(p),
    );
    if (list.length >= 4) return list;
    return model.parameters.slice(0, 8);
  }, [model, paramById]);

  const sortedParts = useMemo(() => {
    if (!model) return [];
    const q = partQuery.trim().toLowerCase();
    return [...model.parts]
      .filter((p) => !q || p.id.toLowerCase().includes(q))
      .sort((a, b) => b.order - a.order);
  }, [model, partQuery]);

  const handleTabKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    idx: number,
  ) => {
    let nextIdx = idx;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % TABS.length;
    else if (e.key === "ArrowLeft")
      nextIdx = (idx - 1 + TABS.length) % TABS.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = TABS.length - 1;
    else return;

    e.preventDefault();
    const targetTab = TABS[nextIdx];
    setInspectorTab(targetTab.id);
    tabRefs.current[nextIdx]?.focus();
  };

  return (
    <aside className="inspector" aria-label="Panel kontrol rigging">
      <div className="inspector-scroll">
        {/* Top 2-column quick sliders */}
        <section className="card-cream" aria-label="Slider uji cepat">
          {quickSliders.length === 0 ? (
            <div style={{ fontSize: 12.5, color: "var(--panel-muted)" }}>
              Memuat parameter karakter…
            </div>
          ) : (
            <div className="quick-sliders-grid">
              {quickSliders.map((param) => {
                const meta = getParameterMeta(param);
                const val = paramValues[param.id] ?? param.default;
                const step = Math.max(
                  0.005,
                  (param.max - param.min) / 120,
                );
                const sliderId = `quick-${param.id}`;
                return (
                  <div key={param.id} className="quick-slider-item">
                    <div className="quick-slider-head">
                      <label
                        htmlFor={sliderId}
                        className="quick-slider-label"
                        title={param.id}
                      >
                        {meta.label}
                      </label>
                      <span
                        className="quick-slider-value"
                        aria-hidden="true"
                      >
                        {meta.formatValue(val, param)}
                      </span>
                    </div>
                    <RangeSlider
                      id={sliderId}
                      min={param.min}
                      max={param.max}
                      step={step}
                      value={val}
                      aria-valuetext={meta.formatValue(val, param)}
                      onChange={(next) =>
                        setParameterValue(param.id, next, {
                          fromUser: true,
                          syncEngine: true,
                        })
                      }
                    />
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Validation & Export Card */}
        <section className="card-cream validation-card">
          <div className="validation-head">
            <button
              type="button"
              className="validation-toggle"
              aria-expanded={validationOpen}
              onClick={() => setValidationOpen((o) => !o)}
            >
              {!validation || (validation.passed && !validation.hasWarnings) ? (
                <CheckCircle2
                  size={16}
                  className="validation-status-icon ok"
                />
              ) : validation.passed ? (
                <AlertTriangle
                  size={16}
                  className="validation-status-icon warn"
                />
              ) : (
                <XCircle size={16} className="validation-status-icon fail" />
              )}
              <span>{validation?.summary ?? "Memeriksa rig…"}</span>
              {validationOpen ? (
                <ChevronUp size={15} style={{ marginLeft: "auto", color: "var(--panel-muted)" }} />
              ) : (
                <ChevronDown size={15} style={{ marginLeft: "auto", color: "var(--panel-muted)" }} />
              )}
            </button>
            <button
              type="button"
              className="btn-ghost-light"
              onClick={revalidate}
              aria-label="Periksa ulang rig"
              title="Periksa ulang rig"
            >
              <RefreshCw size={14} />
            </button>
          </div>

          {validationOpen && validation && (
            <div className="validation-details">
              {validation.checks.map((c) => (
                <div key={c.id} className="validation-row">
                  <span className="validation-row-label">{c.label}</span>
                  <span
                    className="validation-row-detail"
                    style={{
                      color:
                        c.status === "fail"
                          ? "var(--danger)"
                          : c.status === "warn"
                            ? "var(--warn)"
                            : "var(--ok)",
                    }}
                  >
                    {c.detail}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="export-row">
            <span className="export-copy">
              Rig dan gambarnya dalam satu berkas
            </span>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={!model}
              onClick={downloadCurrentIki}
            >
              <Download size={14} />
              <span>Unduh .iki</span>
            </button>
          </div>
        </section>

        {/* Tabs */}
        <div>
          <div
            className="studio-tablist"
            role="tablist"
            aria-label="Kategori kontrol rigging"
          >
            {TABS.map((tab, idx) => {
              const selected = inspectorTab === tab.id;
              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    tabRefs.current[idx] = el;
                  }}
                  type="button"
                  role="tab"
                  id={`tab-${tab.id}`}
                  aria-selected={selected}
                  tabIndex={selected ? 0 : -1}
                  className="studio-tab"
                  onClick={() => setInspectorTab(tab.id)}
                  onKeyDown={(e) => handleTabKeyDown(e, idx)}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Tab Panel: Gerak */}
          <div
            role="tabpanel"
            aria-labelledby="tab-gerak"
            hidden={inspectorTab !== "gerak"}
            style={{ marginTop: 10 }}
          >
            {PARAMETER_GROUPS.map((group) => {
              const params = group.ids
                .map((id) => paramById.get(id))
                .filter((p): p is NonNullable<typeof p> => Boolean(p));
              if (params.length === 0) return null;

              return (
                <div key={group.title} className="param-group-section">
                  <div className="param-group-title">{group.title}</div>
                  {params.map((param) => {
                    const meta = getParameterMeta(param);
                    const val = paramValues[param.id] ?? param.default;
                    const ratio = normalizeParameterRatio(val, param);
                    const cfg = channelConfigs[param.id] ?? {
                      enabled: true,
                      gain: 1,
                      inverted: false,
                    };
                    const expanded = expandedParamId === param.id;

                    return (
                      <div key={param.id} className="channel-row">
                        <div className="channel-row-main">
                          <span className="channel-label" title={param.id}>
                            {meta.label}
                          </span>
                          <div className="meter-track" aria-hidden="true">
                            <div
                              className="meter-fill"
                              style={{
                                width: `${Math.round(ratio * 100)}%`,
                                opacity: cfg.enabled ? 1 : 0.35,
                              }}
                            />
                          </div>
                          <button
                            type="button"
                            className="channel-expand-btn"
                            aria-expanded={expanded}
                            aria-label={`Pengaturan lanjutan ${meta.label}`}
                            onClick={() =>
                              setExpandedParamId(expanded ? null : param.id)
                            }
                          >
                            {expanded ? (
                              <ChevronUp size={14} />
                            ) : (
                              <ChevronDown size={14} />
                            )}
                          </button>
                          <SwitchToggle
                            checked={cfg.enabled}
                            aria-label={`Aktifkan ${meta.label}`}
                            onChange={(checked) =>
                              setChannelConfig(param.id, { enabled: checked })
                            }
                          />
                        </div>

                        {expanded && (
                          <div className="channel-drawer">
                            <div className="channel-drawer-row">
                              <span>
                                Rentang: <code>{param.min}</code> ..{" "}
                                <code>{param.max}</code>
                              </span>
                              <button
                                type="button"
                                className="btn-ghost-light"
                                onClick={() =>
                                  setParameterValue(param.id, param.default, {
                                    fromUser: true,
                                    syncEngine: true,
                                  })
                                }
                                title="Reset parameter ini"
                              >
                                <RotateCcw size={12} />
                              </button>
                            </div>
                            <label
                              style={{
                                display: "flex",
                                flexDirection: "column",
                                gap: 2,
                              }}
                            >
                              <div className="channel-drawer-row">
                                <span>Sensitivitas (Gain)</span>
                                <span className="mono">
                                  {cfg.gain.toFixed(2)}×
                                </span>
                              </div>
                              <RangeSlider
                                min={0.2}
                                max={2.0}
                                step={0.05}
                                value={cfg.gain}
                                onChange={(gain) =>
                                  setChannelConfig(param.id, { gain })
                                }
                              />
                            </label>
                            <label className="channel-drawer-row">
                              <span>Balik arah gerak (Invert)</span>
                              <SwitchToggle
                                checked={cfg.inverted}
                                onChange={(inverted) =>
                                  setChannelConfig(param.id, { inverted })
                                }
                              />
                            </label>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>

          {/* Tab Panel: Part */}
          <div
            role="tabpanel"
            aria-labelledby="tab-part"
            hidden={inspectorTab !== "part"}
            style={{ marginTop: 10 }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <input
                type="search"
                className="part-search"
                placeholder={`Cari dari ${model?.parts.length ?? 0} part...`}
                value={partQuery}
                onChange={(e) => setPartQuery(e.currentTarget.value)}
              />
              {sortedParts.map((part) => {
                const selected = selectedPartId === part.id;
                const opacity = part.color[3];
                return (
                  <div
                    key={part.id}
                    className={`part-item ${selected ? "selected" : ""}`}
                    onClick={() => setSelectedPartId(part.id)}
                  >
                    <div className="part-head">
                      <div>
                        <div className="part-title">{part.id}</div>
                        <div className="part-sub">
                          Urutan: {part.order} · {Math.round(part.width)}×
                          {Math.round(part.height)} px
                          {part.mesh ? " · Mesh" : " · Quad"}
                        </div>
                      </div>
                      <div className="part-order-btns">
                        <button
                          type="button"
                          className="btn-ghost-light"
                          title="Majukan lapisan"
                          aria-label={`Majukan ${part.id}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            shiftPartOrder(part.id, 1);
                          }}
                        >
                          <ArrowUp size={13} />
                        </button>
                        <button
                          type="button"
                          className="btn-ghost-light"
                          title="Mundurkan lapisan"
                          aria-label={`Mundurkan ${part.id}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            shiftPartOrder(part.id, -1);
                          }}
                        >
                          <ArrowDown size={13} />
                        </button>
                      </div>
                    </div>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                      }}
                    >
                      <span style={{ fontSize: 11, color: "var(--panel-muted)" }}>
                        Opasitas
                      </span>
                      <RangeSlider
                        min={0}
                        max={1}
                        step={0.02}
                        value={opacity}
                        aria-label={`Opasitas ${part.id}`}
                        onChange={(val) => setPartOpacity(part.id, val)}
                      />
                      <span className="mono" style={{ fontSize: 11, width: 34, textAlign: "right" }}>
                        {Math.round(opacity * 100)}%
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Tab Panel: Rambut */}
          <div
            role="tabpanel"
            aria-labelledby="tab-rambut"
            hidden={inspectorTab !== "rambut"}
            style={{ marginTop: 10 }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={nudgeHairPhysics}
                disabled={!model}
              >
                <Wind size={14} />
                <span>Goyang Uji Fisika Rambut</span>
              </button>

              {(!model?.physics || model.physics.length === 0) &&
              (!model?.physicsChains || model.physicsChains.length === 0) ? (
                <div className="alert-box info">
                  <div>
                    Model ini belum memiliki konfigurasi fisika rambut/aksesori.
                  </div>
                </div>
              ) : (
                <>
                  {(model.physics ?? []).map((rig) => (
                    <div key={rig.id} className="part-item">
                      <div className="part-head">
                        <div>
                          <div className="part-title">{rig.id}</div>
                          <div className="part-sub">
                            Output: {rig.output.parameter}
                          </div>
                        </div>
                        <span className="badge-pill maroon">Pegas</span>
                      </div>
                      <label>
                        <div className="channel-drawer-row" style={{ fontSize: 11.5 }}>
                          <span>Skala Ayunan</span>
                          <span className="mono">
                            {rig.output.scale.toFixed(2)}
                          </span>
                        </div>
                        <RangeSlider
                          min={0.1}
                          max={2.5}
                          step={0.05}
                          value={rig.output.scale}
                          onChange={(scale) =>
                            updatePhysicsRig({
                              ...rig,
                              output: { ...rig.output, scale },
                            })
                          }
                        />
                      </label>
                      <label>
                        <div className="channel-drawer-row" style={{ fontSize: 11.5 }}>
                          <span>Kekakuan (Stiffness)</span>
                          <span className="mono">
                            {rig.stiffness.toFixed(0)}
                          </span>
                        </div>
                        <RangeSlider
                          min={5}
                          max={120}
                          step={1}
                          value={rig.stiffness}
                          onChange={(stiffness) =>
                            updatePhysicsRig({ ...rig, stiffness })
                          }
                        />
                      </label>
                      <label>
                        <div className="channel-drawer-row" style={{ fontSize: 11.5 }}>
                          <span>Redaman (Damping)</span>
                          <span className="mono">
                            {rig.damping.toFixed(1)}
                          </span>
                        </div>
                        <RangeSlider
                          min={0.5}
                          max={20}
                          step={0.5}
                          value={rig.damping}
                          onChange={(damping) =>
                            updatePhysicsRig({ ...rig, damping })
                          }
                        />
                      </label>
                    </div>
                  ))}
                  {(model.physicsChains ?? []).map((chain) => (
                    <div key={chain.id} className="part-item">
                      <div className="part-head">
                        <div>
                          <div className="part-title">{chain.id}</div>
                          <div className="part-sub">
                            Rantai {chain.segments.length} segmen
                          </div>
                        </div>
                        <span className="badge-pill maroon">Chain</span>
                      </div>
                    </div>
                  ))}
                </>
              )}
            </div>
          </div>

          {/* Tab Panel: Reaksi */}
          <div
            role="tabpanel"
            aria-labelledby="tab-reaksi"
            hidden={inspectorTab !== "reaksi"}
            style={{ marginTop: 10 }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    marginBottom: 6,
                  }}
                >
                  <span className="param-group-title" style={{ margin: 0 }}>
                    Ekspresi Wajah
                  </span>
                  {activeExpressionId && (
                    <button
                      type="button"
                      className="btn-ghost-light"
                      style={{ fontSize: 11 }}
                      onClick={clearExpression}
                    >
                      Reset
                    </button>
                  )}
                </div>
                {!model?.expressions?.length ? (
                  <div className="alert-box info">
                    Model ini tidak memiliki preset ekspresi bawaan.
                  </div>
                ) : (
                  <div className="reaction-grid">
                    {model.expressions.map((expr) => (
                      <button
                        key={expr.id}
                        type="button"
                        className={`reaction-btn ${activeExpressionId === expr.id ? "active" : ""}`}
                        onClick={() =>
                          activeExpressionId === expr.id
                            ? clearExpression()
                            : triggerExpression(expr.id)
                        }
                      >
                        <span>{getExpressionLabel(expr.id)}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {model?.motions && Object.keys(model.motions).length > 0 && (
                <div>
                  <div className="param-group-title">Aksi & Gestur</div>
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

              {model?.loops && Object.keys(model.loops).length > 0 && (
                <div>
                  <div className="param-group-title">Loop Latar</div>
                  <div className="reaction-grid">
                    {Object.keys(model.loops).map((group) => (
                      <button
                        key={group}
                        type="button"
                        className={`reaction-btn ${activeLoopGroup === group ? "active" : ""}`}
                        onClick={() => selectLoop(group)}
                      >
                        <span>{getMotionLabel(group)}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Sticky Footer Action Bar */}
      <footer className="inspector-footer">
        <button
          type="button"
          className="btn btn-secondary btn-pill"
          onClick={() => setAutoRigOpen(true)}
        >
          <Sparkles size={14} />
          <span>Rig otomatis</span>
        </button>
        <button
          type="button"
          className="btn btn-primary btn-pill"
          disabled={cameraStatus === "loading"}
          onClick={requestToggleCamera}
        >
          {cameraStatus === "loading" ? (
            <>
              <Loader2 size={14} className="spin" />
              <span>Memuat…</span>
            </>
          ) : cameraStatus === "active" ? (
            <>
              <Check size={14} />
              <span>Kamera Aktif</span>
            </>
          ) : (
            <>
              <Camera size={14} />
              <span>Buka Kamera</span>
            </>
          )}
        </button>
      </footer>
    </aside>
  );
}
