import { StandardParameter, type IkiParameter } from "@ikijs/format";

export type ParameterGroup = "Kepala" | "Badan" | "Wajah" | "Lainnya";

export interface ParameterMeta {
  label: string;
  group: ParameterGroup;
  unit: "°" | "%";
  formatValue: (value: number, param: IkiParameter) => string;
}

function formatDegree(value: number): string {
  const rounded = Math.round(value);
  return `${Object.is(rounded, -0) ? 0 : rounded}°`;
}

function formatRangePercent(value: number, param: IkiParameter): string {
  const span = param.max - param.min;
  if (span <= 0) return "0%";
  const pct = Math.round(((value - param.min) / span) * 100);
  return `${pct}%`;
}

function formatBipolarPercent(value: number): string {
  const pct = Math.round(value * 100);
  return `${Object.is(pct, -0) ? 0 : pct}%`;
}

export const QUICK_SLIDER_IDS: readonly string[] = [
  StandardParameter.AngleX,
  StandardParameter.AngleY,
  StandardParameter.AngleZ,
  StandardParameter.BodyAngleX,
  StandardParameter.EyeOpenLeft,
  StandardParameter.EyeOpenRight,
  StandardParameter.MouthOpen,
  StandardParameter.MouthForm,
];

export const PARAMETER_GROUPS: readonly {
  title: Exclude<ParameterGroup, "Lainnya">;
  ids: readonly string[];
}[] = [
  {
    title: "Kepala",
    ids: [
      StandardParameter.AngleX,
      StandardParameter.AngleY,
      StandardParameter.AngleZ,
    ],
  },
  {
    title: "Badan",
    ids: [
      StandardParameter.BodyAngleX,
      StandardParameter.BodyAngleY,
      StandardParameter.BodyAngleZ,
    ],
  },
  {
    title: "Wajah",
    ids: [
      StandardParameter.EyeOpenLeft,
      StandardParameter.EyeOpenRight,
      StandardParameter.EyeballX,
      StandardParameter.EyeballY,
      StandardParameter.MouthOpen,
      StandardParameter.MouthForm,
      StandardParameter.BrowLeftY,
      StandardParameter.BrowRightY,
    ],
  },
];

const PARAMETER_META_MAP: Record<string, ParameterMeta> = {
  [StandardParameter.AngleX]: {
    label: "Kepala menoleh",
    group: "Kepala",
    unit: "°",
    formatValue: (v) => formatDegree(v),
  },
  [StandardParameter.AngleY]: {
    label: "Kepala mengangguk",
    group: "Kepala",
    unit: "°",
    formatValue: (v) => formatDegree(v),
  },
  [StandardParameter.AngleZ]: {
    label: "Kepala miring",
    group: "Kepala",
    unit: "°",
    formatValue: (v) => formatDegree(v),
  },
  [StandardParameter.BodyAngleX]: {
    label: "Badan ke samping",
    group: "Badan",
    unit: "%",
    formatValue: (v, p) => {
      const maxAbs = Math.max(Math.abs(p.min), Math.abs(p.max), 1);
      return `${Math.round((v / maxAbs) * 100)}%`;
    },
  },
  [StandardParameter.BodyAngleY]: {
    label: "Badan maju mundur",
    group: "Badan",
    unit: "%",
    formatValue: (v, p) => {
      const maxAbs = Math.max(Math.abs(p.min), Math.abs(p.max), 1);
      return `${Math.round((v / maxAbs) * 100)}%`;
    },
  },
  [StandardParameter.BodyAngleZ]: {
    label: "Badan miring",
    group: "Badan",
    unit: "°",
    formatValue: (v) => formatDegree(v),
  },
  [StandardParameter.EyeOpenLeft]: {
    label: "Mata kiri terbuka",
    group: "Wajah",
    unit: "%",
    formatValue: formatRangePercent,
  },
  [StandardParameter.EyeOpenRight]: {
    label: "Mata kanan terbuka",
    group: "Wajah",
    unit: "%",
    formatValue: formatRangePercent,
  },
  [StandardParameter.EyeSmileLeft]: {
    label: "Mata kiri senyum",
    group: "Wajah",
    unit: "%",
    formatValue: formatRangePercent,
  },
  [StandardParameter.EyeSmileRight]: {
    label: "Mata kanan senyum",
    group: "Wajah",
    unit: "%",
    formatValue: formatRangePercent,
  },
  [StandardParameter.EyeFormLeft]: {
    label: "Bentuk mata kiri",
    group: "Wajah",
    unit: "%",
    formatValue: formatBipolarPercent,
  },
  [StandardParameter.EyeFormRight]: {
    label: "Bentuk mata kanan",
    group: "Wajah",
    unit: "%",
    formatValue: formatBipolarPercent,
  },
  [StandardParameter.EyeballX]: {
    label: "Lirikan samping",
    group: "Wajah",
    unit: "%",
    formatValue: formatBipolarPercent,
  },
  [StandardParameter.EyeballY]: {
    label: "Lirikan atas bawah",
    group: "Wajah",
    unit: "%",
    formatValue: formatBipolarPercent,
  },
  [StandardParameter.MouthOpen]: {
    label: "Mulut terbuka",
    group: "Wajah",
    unit: "%",
    formatValue: formatRangePercent,
  },
  [StandardParameter.MouthForm]: {
    label: "Senyum",
    group: "Wajah",
    unit: "%",
    formatValue: formatBipolarPercent,
  },
  [StandardParameter.MouthWidth]: {
    label: "Lebar mulut",
    group: "Wajah",
    unit: "%",
    formatValue: formatBipolarPercent,
  },
  [StandardParameter.MouthX]: {
    label: "Geser mulut",
    group: "Wajah",
    unit: "%",
    formatValue: formatBipolarPercent,
  },
  [StandardParameter.MouthCorner]: {
    label: "Sudut mulut",
    group: "Wajah",
    unit: "%",
    formatValue: formatBipolarPercent,
  },
  [StandardParameter.BrowLeftY]: {
    label: "Alis kiri",
    group: "Wajah",
    unit: "%",
    formatValue: formatBipolarPercent,
  },
  [StandardParameter.BrowRightY]: {
    label: "Alis kanan",
    group: "Wajah",
    unit: "%",
    formatValue: formatBipolarPercent,
  },
  [StandardParameter.BrowLeftAngle]: {
    label: "Kemiringan alis kiri",
    group: "Wajah",
    unit: "%",
    formatValue: formatBipolarPercent,
  },
  [StandardParameter.BrowRightAngle]: {
    label: "Kemiringan alis kanan",
    group: "Wajah",
    unit: "%",
    formatValue: formatBipolarPercent,
  },
  [StandardParameter.Cheek]: {
    label: "Pipi merona",
    group: "Wajah",
    unit: "%",
    formatValue: formatRangePercent,
  },
  [StandardParameter.Breath]: {
    label: "Napas",
    group: "Badan",
    unit: "%",
    formatValue: formatRangePercent,
  },
  [StandardParameter.AmbientSway]: {
    label: "Ayunan halus",
    group: "Lainnya",
    unit: "%",
    formatValue: formatBipolarPercent,
  },
  [StandardParameter.HairSwayX]: {
    label: "Ayunan rambut depan",
    group: "Lainnya",
    unit: "%",
    formatValue: formatBipolarPercent,
  },
  [StandardParameter.HairSwayZ]: {
    label: "Ayunan rambut miring",
    group: "Lainnya",
    unit: "%",
    formatValue: formatBipolarPercent,
  },
  [StandardParameter.HairBackSway]: {
    label: "Ayunan rambut belakang",
    group: "Lainnya",
    unit: "%",
    formatValue: formatBipolarPercent,
  },
};

export function getParameterMeta(param: IkiParameter): ParameterMeta {
  const known = PARAMETER_META_MAP[param.id];
  if (known) return known;
  return {
    label: param.name ?? param.id.replace(/^Param/, ""),
    group: "Lainnya",
    unit: "%",
    formatValue: formatRangePercent,
  };
}

export function normalizeParameterRatio(
  value: number,
  param: IkiParameter,
): number {
  const span = param.max - param.min;
  if (span <= 0) return 0;
  return Math.max(0, Math.min(1, (value - param.min) / span));
}

const EXPRESSION_LABELS: Record<string, string> = {
  smile: "Senyum",
  laugh: "Tertawa",
  wink: "Kedip",
  angry: "Marah",
  sad: "Sedih",
  surprised: "Kaget",
  shy: "Malu",
  nervous: "Gugup",
  relieved: "Lega",
  smug: "Bangga",
  unimpressed: "Datar",
  happy: "Senang",
  neutral: "Netral",
  squeeze: "Menyipit",
};

export function getExpressionLabel(id: string, name?: string): string {
  return EXPRESSION_LABELS[id.toLowerCase()] ?? name ?? id;
}

const MOTION_LABELS: Record<string, string> = {
  nod: "Mengangguk",
  shake: "Geleng",
  tilt: "Miring",
  flinch: "Terkejut",
  bounce: "Memantul",
  droop: "Lesu",
  wink: "Kedip",
  giggle: "Cekikikan",
  bow: "Membungkuk",
  turnaway: "Menoleh pergi",
  wave: "Melambai",
  idle: "Diam alami",
  earflick: "Kedut telinga",
  earsulk: "Telinga turun",
};

export function getMotionLabel(group: string): string {
  return MOTION_LABELS[group.toLowerCase()] ?? group;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const LAYER_ROLE_GUIDE: readonly {
  file: string;
  desc: string;
  required?: boolean;
}[] = [
  { file: "face.png", desc: "Bentuk wajah / kepala dasar", required: true },
  { file: "eye_L.png", desc: "Mata kiri karakter (sisi kanan layar)", required: true },
  { file: "eye_R.png", desc: "Mata kanan karakter (sisi kiri layar)", required: true },
  { file: "mouth.png", desc: "Mulut / bibir tertutup atau netral", required: true },
  { file: "hair_back.png", desc: "Rambut belakang (berayun dengan fisika)" },
  { file: "hair_front.png", desc: "Poni / rambut depan" },
  { file: "brow_L.png / brow_R.png", desc: "Alis kiri dan kanan karakter" },
  { file: "body.png / neck.png", desc: "Leher dan tubuh bagian atas" },
];
