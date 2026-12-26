import type Jolt from "jolt-physics";
import type { Quat, Vec3 } from "./types.ts";
import {
  type DriveCommand,
  defaults,
  type VehicleOptions,
  type VehicleState,
  type WheelState,
} from "./vehicle.ts";
import { constraint } from "./wheels.ts";

function vector(v: Jolt.Vec3): Vec3 {
  return [v.GetX(), v.GetY(), v.GetZ()];
}
function rotation(v: Jolt.Quat): Quat {
  return [v.GetX(), v.GetY(), v.GetZ(), v.GetW()];
}

function wheel(
  J: typeof Jolt,
  car: Jolt.VehicleConstraint,
  index: number,
  right: Jolt.Vec3,
  up: Jolt.Vec3,
): WheelState {
  const wheel = J.castObject(car.GetWheel(index), J.WheelWV);
  const transform = car.GetWheelLocalTransform(index, right, up);
  const position = vector(transform.GetTranslation());
  const spin = wheel.GetRotationAngle();
  return {
    position,
    rotation: rotation(transform.GetQuaternion()),
    spin,
    angularVelocity: wheel.GetAngularVelocity(),
    steer: wheel.GetSteerAngle(),
    contact: wheel.HasContact(),
    suspension: wheel.GetSuspensionLength(),
    slip: wheel.HasContact() ? wheel.mLateralSlip : 0,
  };
}

export function vehicle(
  J: typeof Jolt,
  system: Jolt.PhysicsSystem,
  body: Jolt.Body,
  options: VehicleOptions,
) {
  const v = { ...defaults, ...options };
  const car = constraint(J, body, v);
  const listener = new J.VehicleConstraintStepListener(car);
  const controller = J.castObject(car.GetController(), J.WheeledVehicleController);
  const right = new J.Vec3(-1, 0, 0),
    up = new J.Vec3(0, 1, 0);
  system.AddConstraint(car);
  system.AddStepListener(listener);
  const idle = { type: "drive", id: v.id, throttle: 0, steer: 0 } as const;
  let input: DriveCommand = idle,
    steer = 0;

  function speed() {
    return body.GetLinearVelocity().Dot(body.GetRotation().RotateAxisZ());
  }
  function step(dt: number) {
    const { throttle, brake = 0, handbrake = 0 } = input;
    const u = speed() / v.steerFade;
    const target = input.steer / (1 + u * u);
    const max = v.steerRate * dt;
    steer += Math.min(max, Math.max(-max, target - steer));
    controller.SetDriverInput(throttle, steer, brake, handbrake);
    if (throttle || steer || brake || handbrake)
      system.GetBodyInterface().ActivateBody(body.GetID());
  }
  function read(): VehicleState {
    const wheels = [0, 1, 2, 3].map((i) => wheel(J, car, i, right, up));
    return {
      id: v.id,
      speed: speed(),
      steer,
      wheels,
      velocity: vector(body.GetLinearVelocity()),
      grounded: wheels.filter((w) => w.contact).length,
      gear: controller.GetTransmission().GetCurrentGear(),
      rpm: controller.GetEngine().GetCurrentRPM(),
    };
  }
  function reset(preserve: number) {
    input = idle;
    steer = 0;
    controller.SetDriverInput(0, 0, 0, 0);
    if (!preserve) {
      controller.GetTransmission().Set(0, 0);
      const engine = controller.GetEngine();
      engine.SetCurrentRPM(engine.mMinRPM);
    } else {
      const direction = body.GetRotation().RotateAxisZ();
      const velocity = new J.Vec3(
        direction.GetX() * preserve,
        direction.GetY() * preserve,
        direction.GetZ() * preserve,
      );
      system.GetBodyInterface().SetLinearVelocity(body.GetID(), velocity);
      J.destroy(velocity);
    }
    for (let i = 0; i < 4; i++) {
      const wheel = car.GetWheel(i);
      wheel.SetRotationAngle(0);
      wheel.SetSteerAngle(0);
      wheel.SetAngularVelocity(preserve / v.radius);
    }
  }
  function destroy() {
    system.RemoveStepListener(listener);
    J.destroy(listener);
    system.RemoveConstraint(car);
    car.Release();
    J.destroy(right);
    J.destroy(up);
  }
  return {
    step,
    speed,
    read,
    reset,
    destroy,
    drive(command: DriveCommand) {
      input = { ...command };
    },
  };
}
export type Vehicle = ReturnType<typeof vehicle>;
