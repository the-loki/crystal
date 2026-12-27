import type Jolt from "jolt-physics";
import { capsule, context } from "./capsule.ts";
import {
  type CharacterOptions,
  type CharacterState,
  defaults,
  type WalkCommand,
} from "./character.ts";
import type { Quat, Vec3 } from "./types.ts";

function approach(t: number, current: number, maximum: number) {
  const delta = t - current;
  return current + Math.max(-maximum, Math.min(maximum, delta));
}

function groundId(J: typeof Jolt, system: Jolt.PhysicsSystem, actor: Jolt.CharacterVirtual) {
  const body = system.GetBodyLockInterfaceNoLock().TryGetBody(actor.GetGroundBodyID());
  return J.getPointer(body) ? body.GetUserData() >>> 0 : null;
}

function vector(v: Jolt.Vec3): Vec3 {
  return [v.GetX(), v.GetY(), v.GetZ()];
}

export function character(J: typeof Jolt, engine: Jolt.JoltInterface, options: CharacterOptions) {
  const c = { ...defaults, ...options },
    system = engine.GetPhysicsSystem();
  const actor = capsule(J, engine, c);
  const motion = context(J, engine, actor, c);
  const velocity = new J.Vec3(0, 0, 0),
    rotation = new J.Quat(0, 0, 0, 1);
  const body = system.GetBodyLockInterfaceNoLock().TryGetBody(actor.GetInnerBodyID());
  const idle = { type: "walk", id: c.id, x: 0, z: 0 } as const;
  let input: WalkCommand = idle,
    yaw = c.yaw;
  let x = 0,
    y = 0,
    z = 0;
  let vx = 0,
    vy = 0,
    vz = 0;
  const grounded = () => actor.GetGroundState() === J.EGroundState_OnGround;

  function turn(dt: number) {
    const target = input.yaw ?? (input.x || input.z ? Math.atan2(input.x, input.z) : yaw);
    const delta = target - yaw;
    yaw = approach(yaw + Math.atan2(Math.sin(delta), Math.cos(delta)), yaw, c.turnRate * dt);
    yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
    rotation.Set(0, Math.sin(yaw * 0.5), 0, Math.cos(yaw * 0.5));
    actor.SetRotation(rotation);
  }

  function steer(dt: number, standing: boolean) {
    const speed = (c.speed * (input.pace ?? 1)) / Math.max(1, Math.hypot(input.x, input.z));
    const dx = input.x * speed - x,
      dz = input.z * speed - z;
    const limit = dt * (standing ? c.acceleration : c.airAcceleration);
    const ratio = Math.min(1, limit / Math.max(1e-12, Math.hypot(dx, dz)));
    x += dx * ratio;
    z += dz * ratio;
  }

  function step(dt: number) {
    actor.UpdateGroundVelocity();
    const standing = grounded();
    steer(dt, standing);
    const platform = actor.GetGroundVelocity();
    if (standing) y = platform.GetY() + (input.jump ? c.jumpSpeed : 0);
    input.jump = false;
    y += system.GetGravity().GetY() * dt;
    velocity.Set(x + (standing ? platform.GetX() : 0), y, z + (standing ? platform.GetZ() : 0));
    turn(dt);
    actor.SetLinearVelocity(actor.CancelVelocityTowardsSteepSlopes(velocity));
    // CharacterVirtual stores requested velocity even when a wall stops the capsule.
    const before = actor.GetPosition();
    const px = before.GetX(),
      py = before.GetY(),
      pz = before.GetZ();
    motion.update(dt);
    const after = actor.GetPosition();
    vx = (after.GetX() - px) / dt;
    vy = (after.GetY() - py) / dt;
    vz = (after.GetZ() - pz) / dt;
    if (y > 0 && vy < 0.01) y = 0;
  }

  function read(): CharacterState {
    const steep = actor.GetGroundState() === J.EGroundState_OnSteepGround;
    const supported = grounded() || steep;
    return {
      id: c.id,
      yaw,
      grounded: grounded(),
      steep,
      ground: supported ? groundId(J, system, actor) : null,
      groundNormal: supported ? vector(actor.GetGroundNormal()) : [0, 1, 0],
      velocity: [vx, vy, vz],
    };
  }

  function teleport(point: Vec3, q?: Quat) {
    x = y = z = vx = vy = vz = 0;
    input = idle;
    if (q) yaw = 2 * Math.atan2(q[1], q[3]);
    turn(0);
    velocity.Set(0, 0, 0);
    actor.SetLinearVelocity(velocity);
    const position = new J.RVec3(...point);
    actor.SetPosition(position);
    J.destroy(position);
    motion.refresh();
  }

  function touches(id: number) {
    const contacts = actor.GetActiveContacts();
    for (let i = 0; i < contacts.size(); i++) {
      const hit = contacts.at(i);
      if (!hit.mWasDiscarded && hit.mHadCollision && hit.mUserData >>> 0 === id) return true;
    }
    return false;
  }

  function destroy() {
    motion.destroy();
    J.destroy(velocity);
    J.destroy(rotation);
  }
  return {
    body,
    actor,
    read,
    step,
    teleport,
    refresh: motion.refresh,
    destroy,
    touches,
    walk(command: WalkCommand) {
      input = { ...command };
    },
  };
}
export type Character = ReturnType<typeof character>;
