import type Jolt from "jolt-physics";
import type { VehicleOptions } from "./vehicle.ts";

type Config = Required<VehicleOptions>;

function wheels(J: typeof Jolt, cfg: Jolt.VehicleConstraintSettings, v: Config) {
  for (let i = 0; i < 4; i++) {
    const wheel = new J.WheelSettingsWV();
    wheel.mPosition.Set(
      (i % 2 ? -1 : 1) * v.track * 0.5,
      v.anchorY,
      (i < 2 ? 1 : -1) * v.wheelBase * 0.5,
    );
    wheel.mRadius = v.radius;
    wheel.mWidth = v.width;
    wheel.mSuspensionMinLength = v.suspension[0];
    wheel.mSuspensionMaxLength = v.suspension[1];
    wheel.mSuspensionSpring.mFrequency = v.frequency;
    wheel.mSuspensionSpring.mDamping = v.damping;
    wheel.mMaxSteerAngle = i < 2 ? v.steer : 0;
    wheel.mMaxBrakeTorque = v.brakeTorque;
    wheel.mMaxHandBrakeTorque = i < 2 ? 0 : v.handbrakeTorque;
    const side = wheel.mLateralFriction,
      forward = wheel.mLongitudinalFriction;
    side.Clear();
    side.AddPoint(0, 0);
    side.AddPoint(4, v.grip);
    side.AddPoint(22, v.grip * 0.82);
    forward.Clear();
    forward.AddPoint(0, 0);
    forward.AddPoint(0.09, v.grip);
    forward.AddPoint(0.55, v.grip * 0.85);
    cfg.mWheels.push_back(wheel);
  }
}

function axles(J: typeof Jolt, cfg: Jolt.VehicleConstraintSettings, v: Config) {
  const controller = new J.WheeledVehicleControllerSettings();
  controller.mEngine.mMaxTorque = v.torque;
  controller.mTransmission.mSwitchTime = 0.17;
  controller.mTransmission.mClutchReleaseTime = 0.18;
  cfg.mController = controller;
  for (const i of [0, 2]) {
    if (v.antiRoll) {
      const roll = new J.VehicleAntiRollBar();
      roll.mLeftWheel = i;
      roll.mRightWheel = i + 1;
      roll.mStiffness = v.antiRoll;
      cfg.mAntiRollBars.push_back(roll);
      J.destroy(roll);
    }
    if (!(v.drive === "all" || v.drive === (i ? "rear" : "front"))) continue;
    const axle = new J.VehicleDifferentialSettings();
    axle.mLeftWheel = i;
    axle.mRightWheel = i + 1;
    axle.mEngineTorqueRatio = v.drive === "all" ? 0.5 : 1;
    controller.mDifferentials.push_back(axle);
    J.destroy(axle);
  }
}

export function constraint(J: typeof Jolt, body: Jolt.Body, options: Config) {
  const cfg = new J.VehicleConstraintSettings();
  try {
    cfg.mMaxPitchRollAngle = options.maxRoll;
    wheels(J, cfg, options);
    axles(J, cfg, options);
    const car = new J.VehicleConstraint(body, cfg);
    const { wheelCast } = options;
    const tester =
      wheelCast === "ray"
        ? new J.VehicleCollisionTesterRay(0)
        : wheelCast === "cylinder"
          ? new J.VehicleCollisionTesterCastCylinder(0, 0.05)
          : new J.VehicleCollisionTesterCastSphere(0, options.width * 0.5);
    car.SetVehicleCollisionTester(tester);
    car.AddRef();
    return car;
  } finally {
    J.destroy(cfg);
  }
}
