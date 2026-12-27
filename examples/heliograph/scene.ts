import type { Engine, Frame } from "@crystal/engine";
import { camera, transform } from "@crystal/geometry";
import { createPhysicsWorker, interpolatePose, physicsSystem, pose } from "@crystal/physics";
import type { Screen } from "@crystal/scenery/mount";
import { type Basin, createBasin } from "./basin.ts";
import { viewpoint } from "./camera.ts";
import { surveyOperations } from "./commands.ts";
import { createFlight, flight } from "./flight/index.ts";
import type { Landscape } from "./flight/terrain.ts";
import { boatAt, samplerHulls } from "./lagoon/index.ts";
import { navigable } from "./lagoon/patrol.ts";
import { railTraffic } from "./rail/index.ts";
import { destination } from "./survey/destination.ts";
import { type SurveyInput, startSurvey, station, survey } from "./survey/index.ts";
import { itinerary } from "./survey/route.ts";
import { shotAt } from "./tour/views.ts";

function observation(engine: Engine<SurveyInput>, basin: Basin, sight: Landscape["sight"]) {
  const { world } = engine;
  const s = world.singleton(survey);
  const aircraft = world.require(s.pilot, flight);
  const links = s.stations.map((id) => world.require(id, station));
  let history = -1,
    time = -1,
    hidden = false;
  return (frame: Frame) => {
    const alpha = engine.inspect().paused || s.cut !== history ? 1 : frame.alpha;
    const point = interpolatePose(world, s.pilot, alpha);
    const seconds = Math.max(0, frame.time - (1 - alpha) / engine.hz);
    const { tour } = s;
    const guided =
      tour &&
      shotAt(
        tour.id,
        tour.frame - (tour.playing ? 1 - alpha : 0),
        seconds,
        frame.width / frame.height,
      );
    const shot = guided
      ? { ...guided, hide: true }
      : viewpoint(
          s,
          aircraft,
          point.position,
          frame.width / frame.height,
          sight,
          seconds * engine.hz,
        );
    const view = camera(shot);
    const active =
      guided?.active ??
      (s.phase === "roam" ? (s.scanning ? s.journal.progress : 0) : links[s.leg].signal);
    const readings = Object.fromEntries(itinerary.map(({ key }, leg) => [key, links[leg].signal]));
    const { gear, bank, pitch, throttle, boost, hover } = aircraft;
    const craft = {
      position: point.position,
      velocity: aircraft.velocity,
      model: transform(point.position, point.rotation),
      gear,
      bank,
      pitch,
      throttle,
      boost,
      hover,
      scan: active,
    };
    const resetHistory =
      history !== s.cut || hidden !== shot.hide || Math.abs(seconds - time) > 0.125;
    const inside = s.camera === 2 && shot.hide && (s.phase === "roam" || s.phase === "flight");
    const target = inside && destination(s, basin.heightAt);
    basin.render(frame, {
      ...(inside && { cockpit: { flight: aircraft, ...(target && { target }) } }),
      camera: view,
      active,
      ...(!guided && { craft, readings }),
      ...(guided && tour?.lighting && { hour: guided.hour }),
      resetHistory,
      onboard: shot.hide,
      time: seconds,
      ...(shot.transit !== undefined && (!guided || tour?.lighting) && { transit: shot.transit }),
    });
    history = s.cut;
    hidden = shot.hide;
    time = seconds;
    return {
      view,
      dial: basin.climate.dial(),
      ...(s.scope && { scope: basin.readout(frame.width, frame.height) }),
      session: s,
      vehicle: aircraft,
      links,
      time: seconds,
      position: point.position,
    };
  };
}
export type Display = ReturnType<ReturnType<typeof observation>>;

export async function installScene(engine: Engine<SurveyInput>, screen: Screen) {
  const { world, resources: memory } = engine;
  const { blur, resolution, geometry, progress } = screen;
  const query = new URLSearchParams(location.search);
  const basin = await createBasin(engine.surface, memory, {
    world,
    resolution,
    blur,
    geometry,
    bounce: query.get("bounce") !== "off",
    local: query.get("reflections") !== "sky",
    rain: query.get("rain") !== "off",
    aurora: query.get("aurora") !== "off",
    lightning: query.has("lightning")
      ? query.get("lightning") !== "off"
      : !matchMedia("(prefers-reduced-motion: reduce)").matches,
    progress: (n) => progress(n * 0.81),
  });
  engine.use({
    name: "heliograph.basin",
    systems: [],
    dispose: basin.destroy,
    operations: basin.operations,
  });
  const { heightAt } = basin;
  const { id, plugin, physics, canWarp, sight, moving } = createFlight<SurveyInput>(world, {
    memory,
    heightAt,
    levelAt: basin.levelAt,
    colliders: basin.boxes,
    moving: [
      ...railTraffic,
      ...(navigable(heightAt) ? [{ name: "sampler", at: boatAt, hulls: samplerHulls }] : []),
    ],
  });
  const worker = await createPhysicsWorker(new URL("./physics-worker.js", import.meta.url), {
    ...physics,
    memory,
  }).catch((error) => {
    plugin.dispose?.();
    throw error;
  });
  engine.use(physicsSystem(worker)).use(plugin);
  engine.use(startSurvey(world, id, { heightAt, canWarp, colliders: basin.boxes }));
  const follow = ({ tick }: { tick: number }) => {
    const { tour } = world.singleton(survey);
    const target = tour
      ? shotAt(tour.id, tour.frame, tick / engine.hz, 16 / 9).position
      : world.require(id, pose).position;
    basin.follow(target);
  };
  follow(engine);
  engine.use({
    name: "heliograph.route",
    requires: ["heliograph.survey", "heliograph.basin"],
    systems: [
      { phase: "late", run: follow },
      ...basin.climate.systems,
      { phase: "late", run: basin.tune },
    ],
    operations: surveyOperations(engine, basin, canWarp, moving),
  });
  engine.use(basin.partition);
  progress(0.94);
  return { draw: observation(engine, basin, sight), heightAt, reliefAt: basin.reliefAt };
}
