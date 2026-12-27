import { cameraPath, type Vec3 } from "@crystal/geometry";
import { trainAt } from "../rail/traffic.ts";
import { world as street } from "../relic/placement.ts";

type Key = readonly [eye: Vec3, target: Vec3, fov: number, roll?: number];

function route<const Id extends string>(
  id: Id,
  title: string,
  feature: string,
  hour: number,
  seconds: number,
  ...keys: [Key, Key, ...Key[]]
) {
  const path = cameraPath(
    keys.map(([position, target, fovY, roll = 0], i) => ({
      position,
      target,
      fovY,
      roll,
      time: (seconds * 60 * i) / (keys.length - 1),
    })),
  );
  return { id, title, feature, hour, frames: path.duration, sample: path.sample };
}

export const views = [
  route(
    "harbour",
    "泄洪城",
    "地形流送与远景阴影",
    17,
    10,
    [[-822, 200, 4114], [-2850, 395, 4848], 0.91, -0.032],
    [[-1310, 189, 4320], [-3020, 377, 4860], 0.87, 0],
    [[-1654, 198, 4627], [-3040, 374, 4893], 0.82, 0.03],
  ),
  route(
    "salvage",
    "拆船码头",
    "程序化结构与锈蚀材质",
    16.5,
    9,
    [[-1261, 129, 4481], [-1811, 116, 4953], 0.78, -0.038],
    [[-1457, 114, 4648], [-1811, 122, 4891], 0.788],
    [[-1607, 99, 4734], [-1947, 134, 4960], 0.85, 0.04],
  ),
  route(
    "market",
    "拱街灯市",
    "局部照明与织物曲面",
    19,
    10,
    [street(666, 256.1, -174.3), street(703, 256.8, -177), 0.92, 0.021],
    [street(709, 255.6, -172.4), street(764, 257, -178.3), 0.96],
    [street(753, 256.8, -173.8), street(798, 257.6, -174), 0.883, -0.016],
  ),
  route(
    "beacon",
    "闸门夜航",
    "动态灯光与体积散射",
    0,
    10,
    [[-1746, 451, 4539], [-2851, 416, 4868], 0.83, 0.02],
    [[-2016, 391, 4626], [-2843, 425, 4835], 0.809],
    [[-2365, 362, 4693], [-2892, 401, 4846], 0.963, -0.024],
  ),
  route(
    "lock",
    "泄洪道",
    "近场反射与水面波纹",
    0,
    9,
    [[-2552, 48, 4906], [-2940, 63, 5002], 0.96],
    [[-2705, 51, 4941], [-3027, 52, 5024], 0.966, -0.02],
    [[-2862, 47, 4981], [-3230, 78, 5071], 1.04],
  ),
  route(
    "cascade",
    "三叠泉",
    "瀑布流场与雾滴",
    12,
    9,
    [[-6432, 102, 5417], [-6414, 72, 5230], 1.05, -0.029],
    [[-6402, 56, 5379], [-6411, 61, 5234], 1.14],
    [[-6376, 38, 5332], [-6435, 51, 5231], 1.12, 0.047],
  ),
  route(
    "spray",
    "西峡落水",
    "湿岩与水雾色散",
    7.4,
    9,
    [[-10950, 26, 7872], [-10815, 39, 7910], 0.87],
    [[-10899, 17, 7880], [-10819, 25, 7908], 0.91],
    [[-10870, 13, 7894], [-10820, 18, 7910], 0.97],
  ),
  route(
    "pools",
    "玉色盐池",
    "阶地沉积与浅水泡沫",
    16,
    9,
    [[2458, 64, 2851], [2504, 14, 2911], 0.92, 0.054],
    [[2493, 46, 2884], [2514, 11, 2928], 0.923],
    [[2506, 29, 2904], [2526, 11, 2953], 0.96, -0.08],
  ),
  route(
    "freight",
    "重载伴行",
    "运动碰撞与时域重建",
    17,
    11,
    [[66, 42, 55], [1, 4, 0], 0.62, -0.02],
    [[42, 27, 43], [0, 5, 0], 0.62],
    [[11, 21, 64], [-12, 5, 0], 0.78, 0.032],
  ),
  route(
    "scree",
    "岩壁近察",
    "虚拟几何与选簇",
    12,
    10,
    [[2148, 528, 8416], [2195, 515, 8374], 0.78, 0.022],
    [[2165, 524, 8409], [2195, 515, 8374], 0.91],
    [[2180, 522, 8406], [2191, 517, 8375], 0.913, -0.018],
  ),
  route(
    "bridge",
    "峡谷风门",
    "大跨度桥体与遮挡剔除",
    17,
    10,
    [[-7009, 626, 5485], [-7801, 448, 6329], 0.72, 0.02],
    [[-7157, 637, 5549], [-7801, 448, 6329], 0.767],
    [[-7313, 603, 5631], [-7801, 448, 6329], 0.82, -0.019],
  ),
  route(
    "vanes",
    "风向标定",
    "实例参数与机械联动",
    17,
    9,
    [[-7772, 568, 5909], [-7838, 501, 5886], 0.82, 0.032],
    [[-7781, 535, 5890], [-7840, 501, 5887], 0.88],
    [[-7795, 526, 5861], [-7840, 501, 5887], 0.96, -0.036],
  ),
  route(
    "weather",
    "云端观测",
    "降雨、闪电与云影",
    13,
    11,
    [[12294, 1976, -1410], [12884, 1966, -1578], 0.72, -0.038],
    [[12566, 1961, -1444], [12884, 1966, -1578], 0.74],
    [[12744, 1934, -1488], [12884, 1966, -1578], 0.862, 0.036],
  ),
  route(
    "umbra",
    "日食掠影",
    "太阳遮掩与全局光照",
    17,
    14,
    [[804, 496, -7731], [1200, 558, -8750], 0.923, -0.032],
    [[1104, 356, -7950], [1200, 548, -8750], 1.02],
    [[1429, 478, -8103], [1200, 507, -8750], 1.077, 0.056],
  ),
  route(
    "curtain",
    "盐湖极光",
    "高空光帘与湖面倒影",
    0,
    12,
    [[3960, 18, 3500], [4002, 62, 3240], 1.137],
    [[4150, 4, 3380], [4132, 39, 3160], 1.22, -0.025],
    [[4340, 15, 3310], [4270, 54, 3060], 1.18],
  ),
] as const;
export type Spot = (typeof views)[number]["id"];
export const ids = views.map((v) => v.id);

export function viewOf(id: Spot) {
  const v = views.find((view) => view.id === id);
  if (!v) throw RangeError("Unknown tour camera");
  return v;
}

function translate(origin: Vec3, point: Vec3): Vec3 {
  return [origin[0] + point[0], origin[1] + point[1], origin[2] + point[2]];
}
export function shotAt(id: Spot, frame: number, seconds: number, aspect: number) {
  const view = viewOf(id);
  const pose = view.sample(frame);
  const narrow = Math.min(1, Math.max(0, (1.58 - aspect) * 0.95));
  const { position, target, up } = pose;
  const anchor = id === "freight" ? trainAt(seconds).position : undefined;
  const progress = Math.min(1, Math.max(0, frame / view.frames));
  return {
    position: anchor ? translate(anchor, position) : position,
    target: anchor ? translate(anchor, target) : target,
    up,
    fovY: pose.fovY + 0.32 * narrow,
    aspect,
    near: 0.21,
    far: 85000,
    ...(id === "umbra" && { transit: progress }),
    active: id === "vanes" ? Math.sin(Math.PI * progress) ** 2 : 1,
    hour: view.hour,
  };
}
