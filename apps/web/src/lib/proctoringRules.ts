export type FaceBox = { x: number; y: number; width: number; height: number };

export type OverlayBox = {
  box: FaceBox;
  color: string;
  label: string;
};

export function selectFaceOverlayBoxes(faceBoxes: FaceBox[]): OverlayBox[] {
  if (!faceBoxes.length) return [];

  const [primary, ...rest] = faceBoxes;
  const overlays: OverlayBox[] = [{ box: primary, color: "#16a34a", label: "Face" }];
  for (const extraFace of rest) {
    overlays.push({ box: extraFace, color: "#ef4444", label: "Extra Face" });
  }
  return overlays;
}

export function shouldRenderEyeBoxes(gazeAway: boolean) {
  return gazeAway;
}

export function shouldTagEvent(params: {
  streak: number;
  confirmations: number;
  nowMs: number;
  lastTaggedAtMs: number;
  cooldownMs: number;
}) {
  return params.streak >= params.confirmations && params.nowMs - params.lastTaggedAtMs > params.cooldownMs;
}

export function updateStreak(current: number, condition: boolean) {
  return condition ? current + 1 : 0;
}

export function projectHeadBoxFromPerson(personBox: FaceBox): FaceBox {
  return {
    x: personBox.x + personBox.width * 0.2,
    y: personBox.y,
    width: personBox.width * 0.6,
    height: personBox.height * 0.38
  };
}

function area(rect: FaceBox) {
  return rect.width * rect.height;
}

function center(rect: FaceBox) {
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
}

export function hasAdditionalFaceSignal(faceBoxes: FaceBox[], frameArea: number, frameWidth: number) {
  if (faceBoxes.length >= 3) return true;
  if (faceBoxes.length < 2) return false;
  const [primary, secondary] = faceBoxes;
  const primaryArea = area(primary);
  const secondaryArea = area(secondary);
  const c1 = center(primary);
  const c2 = center(secondary);
  const horizontalDistanceRatio = Math.abs(c1.x - c2.x) / Math.max(frameWidth, 1);
  const frameHeightApprox = Math.max(frameArea / Math.max(frameWidth, 1), 1);
  const verticalDistanceRatio = Math.abs(c1.y - c2.y) / frameHeightApprox;

  return (
    secondaryArea >= primaryArea * 0.01 &&
    secondaryArea >= frameArea * 0.0004 &&
    (horizontalDistanceRatio > 0.045 || verticalDistanceRatio > 0.07)
  );
}

export function computeFrameMotionScore(
  previousFrameGray: Uint8ClampedArray | null,
  currentFrameGray: Uint8ClampedArray
): { score: number; current: Uint8ClampedArray } {
  if (!previousFrameGray || previousFrameGray.length !== currentFrameGray.length) {
    return { score: 0, current: currentFrameGray };
  }

  let sumAbsDiff = 0;
  for (let i = 0; i < currentFrameGray.length; i += 1) {
    sumAbsDiff += Math.abs(currentFrameGray[i] - previousFrameGray[i]);
  }

  return { score: sumAbsDiff / currentFrameGray.length, current: currentFrameGray };
}
