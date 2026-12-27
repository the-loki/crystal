import { Catalog } from "@crystal/agent";
import { Game } from "@crystal/core";
import { Memory } from "@crystal/resources";
import { audioPlugin, Mixer, sound } from "../src/index.ts";

function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw Error(message);
}

const rate = 48000;
function close(actual: number, expected: number, tolerance = 0.004) {
  check(Math.abs(actual - expected) < tolerance, `Expected ${expected}, received ${actual}`);
}

function pulse(context: OfflineAudioContext) {
  const buffer = context.createBuffer(1, 1200, rate);
  buffer.getChannelData(0).fill(0.8);
  return buffer;
}

export async function checkAudioMix() {
  const memory = new Memory();
  const context = new OfflineAudioContext(2, rate / 2, rate);
  const audio = new Mixer({ context, memory, volume: 0.5, groups: { effects: 0.5 } });
  audio.add("tap", pulse(context));
  const voice = audio.play("tap", { group: "effects", loop: true, pan: -1, fadeIn: 0.1 });
  check(voice, "No voice");
  check(memory.usage().ram.used === 4800, "Missing PCM reservation");
  audio.stop(voice, 0.1, 0.3);
  const result = await context.startRendering();
  const left = result.getChannelData(0),
    right = result.getChannelData(1);
  close(left[2400], 0.1);
  close(left[9600], 0.2);
  close(left[16800], 0.1);
  close(left[21600], 0);
  close(right[9600], 0);
  check(audio.inspect().active === 0, "Finished sources leaked");
  audio.remove("tap");
  check(memory.usage().ram.used === 0, "Clip remained pinned");
  await audio.dispose();
}

export async function checkAudioBudget() {
  const context = new OfflineAudioContext(2, rate / 2, rate);
  const memory = new Memory({ ram: 4800 });
  const audio = new Mixer({ context, memory, groups: { wind: 1 } });
  function rejects(run: () => void) {
    try {
      run();
    } catch {
      return;
    }
    throw Error("Expected audio validation to fail");
  }
  rejects(() => audio.add("large", { kind: "wind", seconds: 1 }));
  check(
    memory.status().denied === 1 && memory.usage().ram.peak === 0,
    "Generated before reserving",
  );
  rejects(() => audio.add("invalid", { kind: "impact", seconds: 0.025, seed: -1 }));
  check(memory.usage().ram.used === 0, "Generation did not roll back");
  audio.add("gust", { kind: "wind", seconds: 0.025, seed: 7 });
  rejects(() => audio.add("gust", pulse(context)));
  check(memory.usage().ram.used === 4800, "Wrong generated buffer size");
  audio.remove("gust");
  audio.add("constant", pulse(context));
  audio.play("constant", { group: "wind", loop: true });
  audio.volume("wind", 0, 0.2, 0.1);
  audio.volume("wind", 1, 0.1, 0.2);
  const result = await context.startRendering();
  const left = result.getChannelData(0);
  close(left[2400], 0.8);
  close(left[7200], 0.6);
  close(left[9600], 0.4);
  close(left[12000], 0.6);
  close(left[16800], 0.8);
  await audio.dispose();
  await audio.dispose();
  check(memory.usage().ram.used === 0, "Disposal leaked PCM");
  rejects(() => audio.add("late", pulse(context)));
}

export async function checkAudioSpace() {
  const context = new OfflineAudioContext(2, rate / 2, rate);
  const audio = new Mixer({ context });
  audio.add("bell", pulse(context));
  const voice = audio.play("bell", {
    loop: true,
    position: [2, 0, 0],
    refDistance: 1,
    maxDistance: 3,
  });
  check(voice, "No spatial voice");
  check(audio.move(voice, [-1, 0, 0], 0.1), "Unable to move source");
  audio.listener({ position: [-2, 0, 0] }, 0.2);
  audio.listener({ position: [-2, 0, 0], forward: [0, 0, 1] }, 0.3);
  audio.move(voice, [3, 0, 0], 0.4);
  const result = await context.startRendering();
  const left = result.getChannelData(0),
    right = result.getChannelData(1);
  close(left[2400], 0);
  close(right[2400], 0.4);
  close(left[7200], 0.8);
  close(right[12000], 0.8);
  close(left[16800], 0.8);
  close(left[21600], 0);
  close(right[21600], 0);
  await audio.dispose();
}

export async function checkAudioVoices() {
  const context = new OfflineAudioContext(2, rate / 2, rate);
  const audio = new Mixer({ context, voices: 1 });
  audio.add("click", pulse(context));
  const first = audio.play("click", { priority: 2, pan: -1, loop: true });
  check(first && audio.play("click", { priority: 1 }) === undefined, "Low priority stole a voice");
  const second = audio.play("click", { priority: 2, at: 0.1, pan: 1 });
  check(second && !audio.stop(first), "Stale voice handle");
  const third = audio.play("click", { at: 0.2, pan: -1, rate: 0.5 });
  check(third && audio.move(third, 1, 0.225), "Expired clip blocked the next one");
  const status = audio.inspect();
  check(
    status.active === 1 && status.stolen === 1 && status.dropped === 1,
    "Incorrect voice accounting",
  );
  const result = await context.startRendering();
  const left = result.getChannelData(0),
    right = result.getChannelData(1);
  close(left[2400], 0.8);
  close(left[5280], 0);
  close(right[5280], 0.8);
  close(right[7200], 0);
  close(left[10080], 0.8);
  close(right[11280], 0.8);
  close(right[13920], 0);
  check(audio.inspect().active === 0, "Ended voices were not reclaimed");
  await audio.dispose();
}

export async function checkAudioSteps() {
  const context = new OfflineAudioContext(2, rate / 2, rate);
  const memory = new Memory();
  const audio = new Mixer({ context, memory, voices: 1 });
  audio.add("hit", pulse(context));
  const game = new Game({ hz: 20 });
  game
    .use({
      name: "hits",
      systems: [
        {
          phase: "physics",
          run({ events, tick }) {
            if (tick === 2 || tick === 5)
              events.emit(sound, { clip: "hit", pan: tick === 2 ? -1 : 1 });
          },
        },
      ],
    })
    .use(audioPlugin(audio));
  await game.step(6);
  const result = await context.startRendering();
  const left = result.getChannelData(0),
    right = result.getChannelData(1);
  close(left[2100], 0);
  close(left[2700], 0.8);
  close(right[2700], 0);
  close(left[4000], 0);
  close(left[9900], 0);
  close(right[9900], 0.8);
  check(audio.inspect().stolen === 0, "Non-overlapping events stole a voice");
  await game.unuse("audio");
  check(memory.usage().ram.used === 0, "Plugin unload did not release audio");
  await game.dispose();
}

export async function checkAudioRouting() {
  const context = new OfflineAudioContext(2, rate / 4, rate);
  const mixer = new Mixer({ context, volume: 0.5 });
  const bus = context.createGain();
  bus.gain.value = 0.5;
  bus.connect(context.destination);
  const stale = mixer.tap(bus);
  stale();
  const detach = mixer.tap(bus);
  stale();
  mixer.add("loop", pulse(context));
  mixer.add("tail", pulse(context));
  const catalog = new Catalog();
  const uninstall = catalog.install(audioPlugin(mixer).operations);
  const agent = catalog.connect(["read", "write"]);
  const page = await agent.invoke("audio.status", { limit: 1 });
  check(page.ok, "Missing audio inventory");
  const content = JSON.stringify(page.value);
  check(content.includes("nextOffset") && !content.includes("tail"), "Unbounded clip page");
  const play = async (clip: string) => {
    const result = await agent.invoke("audio.play", { clip, loop: true, pan: -1 });
    check(result.ok, "Agent play failed");
    const value = result.value;
    check(
      value && typeof value === "object" && "id" in value && typeof value.id === "number",
      "Agent did not play known clip",
    );
    return value.id;
  };
  check(
    (await agent.invoke("audio.move", { id: await play("loop"), to: 1 })).ok,
    "Agent move failed",
  );
  check((await agent.invoke("audio.stop", { id: await play("tail") })).ok, "Agent stop failed");
  uninstall();
  const rendered = await context.startRendering();
  close(rendered.getChannelData(0)[2048], 0);
  close(rendered.getChannelData(1)[2048], 0.6);
  check(mixer.inspect().active === 0, "Closed context retained a looping source");
  detach();
  await mixer.dispose();
}

export async function checkAudioUnload() {
  const context = new OfflineAudioContext(2, rate / 2, rate);
  const memory = new Memory();
  const audio = new Mixer({ context, memory, voices: 1 });
  const external = context.createBufferSource();
  external.buffer = pulse(context);
  external.connect(context.destination);
  external.start(0.1);
  audio.add("tail", { kind: "wave", seconds: 0.2 });
  audio.play("tail", { at: 0, loop: true });
  audio.play("tail", { at: 0.1, loop: true });
  audio.play("tail", { at: 0.2, loop: true });
  audio.remove("tail");
  audio.add("motor", { kind: "motor", seconds: 0.2 });
  const id = audio.play("motor", { at: 0.2, loop: true });
  check(id, "Lease was not reusable");
  await audio.dispose();
  check(!audio.stop(id) && memory.usage().ram.used === 0, "Mixer retained an active clip");
  const rendered = await context.startRendering();
  const data = rendered.getChannelData(0);
  for (let i = 0; i < data.length; i++) close(data[i], i >= 4800 && i < 6000 ? 0.8 : 0);
}

export async function checkAudioModulation() {
  const context = new OfflineAudioContext(2, rate / 2, rate);
  const mixer = new Mixer({ context });
  mixer.add("steady", pulse(context));
  const tone = context.createBuffer(1, 480, rate);
  const samples = tone.getChannelData(0);
  for (let i = 0; i < samples.length; i++)
    samples[i] = Math.sin((2 * Math.PI * i) / samples.length);
  mixer.add("sine", tone);
  const left = mixer.play("steady", { loop: true, pan: -1, volume: 0.25 });
  const right = mixer.play("sine", { loop: true, pan: 1 });
  const shot = mixer.play("steady", { volume: 0 });
  check(left && right && shot, "Missing modulation sources");
  const agent = new Catalog();
  agent.install(audioPlugin(mixer).operations);
  const writer = agent.connect(["write"]);
  const tuned = await writer.invoke("audio.modulate", { id: right, rate: 2, seconds: 0.1 });
  check(tuned.ok, "Agent could not tune a loop");
  check(!mixer.modulate(shot, { rate: 0.5 }), "A one-shot lost its scheduled end");
  check(mixer.modulate(left, { volume: 0.75 }, 0.2, 0.1), "Cannot fade a running loop");
  mixer.modulate(left, { volume: 0.2 }, 0.1, 0.2);
  mixer.modulate(right, { rate: 0.5 }, 0.05, 0.25);
  mixer.stop(left, 0.04, 0.4);
  check(!mixer.modulate(left, { volume: 1 }, 0, 0.41), "Stop was overwritten");
  const rendered = await context.startRendering();
  const gain = rendered.getChannelData(0);
  close(gain[2400], 0.2);
  close(gain[7200], 0.3);
  close(gain[9600], 0.4);
  close(gain[12000], 0.28);
  close(gain[16800], 0.16);
  close(gain[22000], 0);
  const signal = rendered.getChannelData(1);
  function cycles(from: number) {
    let count = 0;
    for (let i = from; i < from + 4800; i++) if (signal[i] <= 0 && signal[i + 1] > 0) count++;
    return count;
  }
  close(cycles(6300), 20, 1);
  close(cycles(16800), 5, 1);
  await mixer.dispose();
}
