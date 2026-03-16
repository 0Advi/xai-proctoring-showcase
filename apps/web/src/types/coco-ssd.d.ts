declare module "@tensorflow-models/coco-ssd" {
  export interface DetectedObject {
    bbox: [number, number, number, number];
    class: string;
    score: number;
  }

  export interface ObjectDetection {
    detect(
      input: HTMLCanvasElement | HTMLVideoElement,
      maxNumBoxes?: number,
      minScore?: number
    ): Promise<DetectedObject[]>;
  }

  export function load(config?: { base?: "mobilenet_v1" | "mobilenet_v2" | "lite_mobilenet_v2" }): Promise<ObjectDetection>;
}
