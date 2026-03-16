import * as tf from "@tensorflow/tfjs-core";
import "@tensorflow/tfjs-backend-webgl";
import "@tensorflow/tfjs-backend-cpu";
import * as faceLandmarksDetection from "@tensorflow-models/face-landmarks-detection";

export type FaceLandmarkPrediction = faceLandmarksDetection.Face;
export type FaceLandmarkDetector = faceLandmarksDetection.FaceLandmarksDetector;

let detectorPromise: Promise<FaceLandmarkDetector> | null = null;

export async function ensureTfBackend() {
  await tf.ready();

  try {
    if (tf.getBackend() !== "webgl") {
      await tf.setBackend("webgl");
    }
  } catch {
    await tf.setBackend("cpu");
  }
}

export async function loadFaceLandmarkDetector() {
  if (detectorPromise) return detectorPromise;

  detectorPromise = (async () => {
    await ensureTfBackend();

    return faceLandmarksDetection.createDetector(faceLandmarksDetection.SupportedModels.MediaPipeFaceMesh, {
      runtime: "tfjs",
      refineLandmarks: true,
      maxFaces: 3
    });
  })();

  return detectorPromise;
}

export async function detectLandmarks(detector: FaceLandmarkDetector, input: HTMLCanvasElement | HTMLVideoElement) {
  return detector.estimateFaces(input, {
    flipHorizontal: false,
    staticImageMode: false
  }) as Promise<FaceLandmarkPrediction[]>;
}
