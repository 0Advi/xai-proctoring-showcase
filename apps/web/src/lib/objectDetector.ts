import * as cocoSsd from "@tensorflow-models/coco-ssd";
import { ensureTfBackend } from "@/lib/landmarkDetector";

export type ObjectPrediction = cocoSsd.DetectedObject;
export type ObjectDetectorModel = cocoSsd.ObjectDetection;

let detectorPromise: Promise<ObjectDetectorModel> | null = null;

export async function loadObjectDetector() {
  if (detectorPromise) return detectorPromise;

  detectorPromise = (async () => {
    await ensureTfBackend();
    return cocoSsd.load({
      base: "mobilenet_v2"
    });
  })();

  return detectorPromise;
}

export async function detectObjects(
  detector: ObjectDetectorModel,
  input: HTMLCanvasElement | HTMLVideoElement,
  maxNumBoxes = 10,
  minScore = 0.45
) {
  return detector.detect(input, maxNumBoxes, minScore);
}
