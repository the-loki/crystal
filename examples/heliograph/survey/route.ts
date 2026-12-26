import type { Vec3 } from "@crystal/physics";

export const stand: Vec3 = [2048, 514.17, 8480];
export const itinerary = [
  {
    key: "lagoon",
    code: "L03",
    title: "盐湖负荷站",
    name: "TIDAL WORKS",
    action: "贴近水面，接收浮标回波",
    trace: "BRINE",
    radius: 49,
    vertical: 12,
    speed: 62,
    samples: 111,
    path: [
      [2048, 552, 8120],
      [2740, 237, 6270],
      [3910, 47, 5040],
      [4500, 29, 4100],
      [4500, 15, 3320],
    ],
    target: [4500, 8, 2800],
  },
  {
    key: "erg",
    code: "E17",
    title: "鸣沙海",
    name: "AEOLIAN FLEET",
    action: "对准迎风甲板，记录风压",
    trace: "SHEAR",
    radius: 51,
    vertical: 27,
    speed: 42,
    samples: 140,
    path: [
      [4500, 165, 3280],
      [5720, 93, 5320],
      [7800, 231, 8400],
      [9670, 292, 9770],
      [10810, 177, 10920],
      [11712, 151, 11690],
    ],
    target: [11712, 132, 12544],
  },
  {
    key: "ridge",
    code: "R06",
    title: "风暴脊",
    name: "STORMWATCH",
    action: "靠近圆台，锁定气象雷达",
    trace: "FRONT",
    radius: 27,
    vertical: 15,
    speed: 28,
    samples: 152,
    path: [
      [11712, 342, 12000],
      [12800, 585, 9450],
      [12900, 1355, 6460],
      [13020, 2310, 4240],
      [13220, 2080, 3050],
      [12804, 1870, 720],
      [12804, 2032, -800],
    ],
    target: [12804, 1928, -1552],
  },
  {
    key: "gorge",
    code: "C12",
    title: "风门峡",
    name: "CROSSWIND",
    action: "在主桥北侧捕获气压信号",
    trace: "DRIFT",
    radius: 43,
    vertical: 23,
    speed: 32,
    samples: 138,
    path: [
      [11940, 2050, -1552],
      [8920, 1192, -46],
      [6690, 329, 1540],
      [4020, 62, 1680],
      [1670, 34, 1410],
      [-65, 114, 3140],
      [-1450, 176, 4400],
      [-3070, 430, 4890],
      [-4930, 736, 6000],
      [-6140, 632, 6960],
      [-6860, 566, 7150],
      [-7420, 590, 7250],
      [-7890, 557, 7235],
      [-7792, 220, 6512],
      [-7782, 302, 6260],
      [-7768, 570, 6028],
    ],
    target: [-7839.71347, 542, 5886.49711],
  },
  {
    key: "quarry",
    code: "Q04",
    title: "旋井矿区",
    name: "DEEP CUT",
    action: "下降至井心，读取地震波",
    trace: "TREMOR",
    radius: 49,
    vertical: 26,
    speed: 36,
    samples: 166,
    path: [
      [-8090, 920, 5040],
      [-8210, 1120, 4320],
      [-8420, 817, 2360],
      [-9610, 1040, -610],
      [-8920, 553, -2860],
      [-8620, 317, -4746],
    ],
    target: [-8620, 105, -5350],
  },
  {
    key: "solar",
    code: "S01",
    title: "日冕观测站",
    name: "CROWN ARRAY",
    action: "同步定日镜，开始日全食观测",
    trace: "UMBRA",
    radius: 53,
    vertical: 32,
    speed: 34,
    samples: 144,
    path: [
      [-7620, 474, -5350],
      [-5060, 651, -5950],
      [-1890, 457, -6750],
      [445, 322, -6880],
      [1090, 316, -7570],
    ],
    target: [1200, 252, -8360],
  },
] as const;

export type Station = (typeof itinerary)[number];
export const gates = itinerary.reduce((sum, leg) => sum + leg.path.length, 0);

export function distance(a: Vec3, b: Vec3) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

export function bearing(a: Vec3, b: Vec3) {
  return Math.atan2(b[0] - a[0], a[2] - b[2]);
}

export function aim(leg: number, node: number): Vec3 {
  const station = itinerary[leg];
  return station.path[node] ?? station.target;
}

export function previous(leg: number, node: number): Vec3 {
  if (node > 0) return aim(leg, node - 1);
  return leg > 0 ? itinerary[leg - 1].target : stand;
}

export function routeLength(leg: number, from = 0) {
  const row = itinerary[leg];
  let meters = 0;
  for (let i = from; i <= row.path.length; i++) meters += distance(aim(leg, i), previous(leg, i));
  return meters;
}
