import assert from "node:assert/strict";
import {
  computeFrameMotionScore,
  hasAdditionalFaceSignal,
  projectHeadBoxFromPerson,
  selectFaceOverlayBoxes,
  shouldRenderEyeBoxes,
  shouldTagEvent,
  updateStreak,
  type FaceBox
} from "./proctoringRules.js";

function run(name: string, fn: () => void) {
  try {
    fn();
    console.log(`ok - ${name}`);
  } catch (error) {
    console.error(`not ok - ${name}`);
    throw error;
  }
}

run("selectFaceOverlayBoxes paints primary face green and extras red", () => {
  const faces: FaceBox[] = [
    { x: 10, y: 12, width: 100, height: 120 },
    { x: 200, y: 40, width: 80, height: 90 },
    { x: 320, y: 70, width: 60, height: 70 }
  ];

  const overlay = selectFaceOverlayBoxes(faces);
  assert.equal(overlay.length, 3);
  assert.equal(overlay[0].color, "#16a34a");
  assert.equal(overlay[0].label, "Face");
  assert.equal(overlay[1].color, "#ef4444");
  assert.equal(overlay[1].label, "Extra Face");
  assert.equal(overlay[2].color, "#ef4444");
});

run("shouldRenderEyeBoxes only when gaze is away", () => {
  assert.equal(shouldRenderEyeBoxes(true), true);
  assert.equal(shouldRenderEyeBoxes(false), false);
});

run("shouldTagEvent validates streak and cooldown", () => {
  const nowMs = 10_000;
  assert.equal(
    shouldTagEvent({
      streak: 4,
      confirmations: 4,
      nowMs,
      lastTaggedAtMs: 1000,
      cooldownMs: 4000
    }),
    true
  );
  assert.equal(
    shouldTagEvent({
      streak: 3,
      confirmations: 4,
      nowMs,
      lastTaggedAtMs: 1000,
      cooldownMs: 4000
    }),
    false
  );
  assert.equal(
    shouldTagEvent({
      streak: 4,
      confirmations: 4,
      nowMs,
      lastTaggedAtMs: 8000,
      cooldownMs: 4000
    }),
    false
  );
});

run("updateStreak increments on signal and resets on no signal", () => {
  assert.equal(updateStreak(0, true), 1);
  assert.equal(updateStreak(3, true), 4);
  assert.equal(updateStreak(3, false), 0);
});

run("computeFrameMotionScore reports movement and handles first frame", () => {
  const frameA = new Uint8ClampedArray([10, 10, 10, 10]);
  const frameB = new Uint8ClampedArray([20, 10, 40, 10]);

  const first = computeFrameMotionScore(null, frameA);
  assert.equal(first.score, 0);

  const second = computeFrameMotionScore(frameA, frameB);
  assert.equal(second.score, 10);
});

run("projectHeadBoxFromPerson returns top face-like region", () => {
  const person: FaceBox = { x: 100, y: 40, width: 200, height: 400 };
  const head = projectHeadBoxFromPerson(person);
  assert.equal(head.x, 140);
  assert.equal(head.y, 40);
  assert.equal(head.width, 120);
  assert.equal(head.height, 152);
});

run("hasAdditionalFaceSignal detects realistic second-face geometry", () => {
  const primary: FaceBox = { x: 50, y: 40, width: 200, height: 220 };
  const secondGood: FaceBox = { x: 320, y: 50, width: 90, height: 100 };
  const secondFarSmall: FaceBox = { x: 420, y: 60, width: 24, height: 24 };
  const secondTiny: FaceBox = { x: 320, y: 50, width: 20, height: 20 };
  const third: FaceBox = { x: 470, y: 55, width: 70, height: 80 };

  assert.equal(hasAdditionalFaceSignal([primary, secondGood], 1280 * 720, 1280), true);
  assert.equal(hasAdditionalFaceSignal([primary, secondFarSmall], 1280 * 720, 1280), true);
  assert.equal(hasAdditionalFaceSignal([primary, secondTiny], 1280 * 720, 1280), false);
  assert.equal(hasAdditionalFaceSignal([primary, secondTiny, third], 1280 * 720, 1280), true);
  assert.equal(hasAdditionalFaceSignal([primary], 1280 * 720, 1280), false);
});

console.log("all web proctoring rule tests passed");
