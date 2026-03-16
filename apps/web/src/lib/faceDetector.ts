import * as faceDetection from "@tensorflow-models/face-detection";
import { ensureTfBackend } from "@/lib/landmarkDetector";

export type FaceDetectionPrediction = faceDetection.Face;
export type FaceDetectorModel = faceDetection.FaceDetector;

let detectorPromise: Promise<FaceDetectorModel> | null = null;

export async function loadFaceDetector() {
  if (detectorPromise) return detectorPromise;

  detectorPromise = (async () => {
    await ensureTfBackend();
    return faceDetection.createDetector(faceDetection.SupportedModels.MediaPipeFaceDetector, {
      runtime: "tfjs",
      modelType: "full",
      maxFaces: 5
    });
  })();

  return detectorPromise;
}

export async function detectFaces(detector: FaceDetectorModel, input: HTMLCanvasElement | HTMLVideoElement) {
  return detector.estimateFaces(input, {
    flipHorizontal: false
  }) as Promise<FaceDetectionPrediction[]>;
}
