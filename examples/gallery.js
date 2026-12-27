import { watch } from "./watch.js";

const scenes = [
  {
    subtitle: "MOUNTAIN OF LANTERNS",
    genre: "3D 风景探索",
    desc: "沿着朱桥向山寺走去。点亮三盏祈愿灯，看烟花落满湖面。",
    tech: "虚拟几何 · 虚拟阴影 · HDR 泛光",
    images: [
      ["momiji", "夕照"],
      ["moonlight", "月夜"],
      ["tower", "五重塔"],
      ["autumn", "秋山"],
      ["momiji-phone", "竖屏"],
    ],
  },
  {
    subtitle: "YOI MATSURI",
    genre: "3D 物理弹珠",
    desc: "蓄力，松手！用拨板回击落下的钢珠，敲响三面花鼓，挑战五千分。",
    tech: "Jolt 物理 · 独立 Worker · 程序化模型",
    images: [
      ["pinball", "拨板回击"],
      ["pinball-phone", "竖屏"],
      ["pinball-won", "祭鼓齐鸣"],
    ],
  },
  {
    subtitle: "TIDELIGHT",
    genre: "2D 海底冒险",
    desc: "跟随小海獭潜入珊瑚丛，冲刺穿过海蜇群。三片海域里藏着十八枚星贝。",
    tech: "精灵批处理 · 自定义水波材质 · 自绘界面",
    images: [
      ["tidelight", "珊瑚浅湾"],
      ["tidelight-phone", "竖屏"],
      ["tidelight-reef", "月影回廊"],
      ["tidelight-deep", "星河深渊"],
      ["tidelight-won", "点亮整片海"],
    ],
  },
  {
    subtitle: "SALTLINE",
    genre: "3D 公路竞速",
    desc: "在山城与海湾间全速冲刺。借前车尾流蓄能，穿过九道增压门，抢先冲线。",
    tech: "四轮悬挂 · 屏幕空间反射 · 海浪计算",
    images: [
      ["saltline-start", "起跑线上"],
      ["saltline", "下坡弯"],
      ["saltline-coast", "迎风角"],
      ["saltline-bridge", "跨海桥"],
      ["saltline-pass", "争夺首位"],
      ["saltline-arcade", "山崖拱廊"],
      ["saltline-harbor", "旧港"],
      ["saltline-finish", "赛段成绩"],
    ],
  },
  {
    subtitle: "VEILWARD",
    genre: "3D 动作冒险",
    desc: "架剑弹反，破开两道青铜封印。避开落雷，斩倒展翼的守时者。",
    tech: "关节动画 · 技能系统 · 时域超分辨率",
    images: [
      ["veilward", "前庭"],
      ["veilward-bridge", "双阙"],
      ["veilward-boss", "守时者"],
      ["veilward-storm", "落雷"],
      ["veilward-clear", "破晓"],
    ],
  },
  {
    subtitle: "HELIOGRAPH",
    genre: "3D 飞行探索",
    desc: "掠过盐湖，穿越风暴脊和风门峡。同步六座观测站，在巨环中央见证日全食。",
    tech: "1,024 km² 连续地形 · 虚拟纹理 · 体积云",
    images: [
      ["heliograph", "起飞"],
      ["heliograph-cockpit-moor", "驾驶舱"],
      ["heliograph-narrows", "潮汐门"],
      ["heliograph-lake", "盐湖负荷站"],
      ["heliograph-migration", "红鹳迁飞"],
      ["heliograph-rain-bank", "雨中浅滩"],
      ["heliograph-erg", "鸣沙海"],
      ["heliograph-summit", "风暴脊"],
      ["heliograph-blue-lock", "泄洪城闸道"],
      ["heliograph-mist", "近瀑悬停"],
      ["heliograph-ravine", "风门峡"],
      ["heliograph-wheel", "旋井矿区"],
      ["heliograph-evening-line", "驶过高架"],
      ["heliograph-neon", "灯下市集"],
      ["heliograph-corona", "日全食"],
    ],
  },
];

document.querySelector("#total").textContent = String(scenes.length).padStart(2, "0");

const cards = [...document.querySelectorAll(".choices button")];
const covers = document.querySelectorAll(".cover");
const viewer = document.querySelector("#photos");
const photo = viewer.querySelector("img");
const title = document.querySelector("h1");
const screens = document.querySelector(".screens");
let current = 0;
let slide = 0;

function select(index) {
  current = (index + scenes.length) % scenes.length;
  const scene = scenes[current];
  const card = cards[current];
  const id = card.dataset.id;
  document.body.dataset.scene = id;
  for (const [i, choice] of cards.entries()) {
    choice.setAttribute("aria-pressed", String(i === current));
    covers[i].hidden = i !== current;
  }
  title.textContent = card.querySelector("span").textContent;
  for (const field of ["subtitle", "genre", "desc", "tech"]) {
    document.getElementById(field).textContent = scene[field];
  }
  document.querySelector("#current").textContent = String(current + 1).padStart(2, "0");
  document.querySelector(".play").href = `./${id}/`;
  history.replaceState(null, "", `#${id}`);
}

function showPhoto(index) {
  const list = scenes[current].images;
  slide = (index + list.length) % list.length;
  const [filename, label] = list[slide];
  const caption = `${title.textContent} · ${label}`;
  photo.alt = caption;
  photo.src = `./previews/${filename}.webp`;
  document.querySelector("#caption").textContent = caption;
  document.querySelector("#slide").textContent = `${slide + 1} / ${list.length}`;
}

function advance(dir) {
  if (viewer.open) return showPhoto(slide + dir);
  const moveFocus = cards.includes(document.activeElement);
  select(current + dir);
  if (moveFocus) cards[current].focus();
}

for (const [i, card] of cards.entries()) {
  card.addEventListener("click", () => select(i));
}
for (const button of document.querySelectorAll("button[data-dir]")) {
  button.addEventListener("click", () => advance(Number(button.dataset.dir)));
}
screens.addEventListener("click", () => {
  showPhoto(0);
  viewer.showModal();
});
document.querySelector(".watch").addEventListener("click", () => {
  watch(cards[current].dataset.id, title.textContent);
});
viewer.querySelector(".bar button").addEventListener("click", () => viewer.close());
document.addEventListener("keydown", (event) => {
  if (document.querySelector("#player").open) return;
  if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  event.preventDefault();
  advance(event.key === "ArrowLeft" ? -1 : 1);
});
for (const surface of [document.querySelector(".art"), photo]) {
  let start;
  surface.addEventListener("pointerdown", (event) => {
    if (event.isPrimary) start = event.clientX;
  });
  surface.addEventListener("pointerup", (event) => {
    if (!event.isPrimary || start === undefined) return;
    const delta = event.clientX - start;
    start = undefined;
    if (Math.abs(delta) > 50) advance(Math.sign(-delta));
  });
  surface.addEventListener("pointercancel", () => {
    start = undefined;
  });
}
function restore() {
  select(
    Math.max(
      0,
      cards.findIndex((card) => card.dataset.id === location.hash.slice(1)),
    ),
  );
}
window.addEventListener("hashchange", restore);
restore();
