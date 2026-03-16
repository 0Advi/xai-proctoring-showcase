"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { FlaggedEvent, ProctoringEventRequest } from "@xai/shared";
import {
  publishProctoringEvent,
  sessionEvents,
  startProctoringSession,
  stopProctoringSession
} from "@/lib/api";
import {
  detectLandmarks,
  loadFaceLandmarkDetector,
  type FaceLandmarkDetector,
  type FaceLandmarkPrediction
} from "@/lib/landmarkDetector";
import { detectFaces, loadFaceDetector, type FaceDetectionPrediction, type FaceDetectorModel } from "@/lib/faceDetector";
import { detectObjects, loadObjectDetector, type ObjectDetectorModel, type ObjectPrediction } from "@/lib/objectDetector";
import {
  computeFrameMotionScore,
  hasAdditionalFaceSignal,
  projectHeadBoxFromPerson,
  selectFaceOverlayBoxes,
  shouldRenderEyeBoxes,
  shouldTagEvent,
  updateStreak,
  type FaceBox
} from "@/lib/proctoringRules";

type MeshPoint = { x: number; y: number };
type GazeBaseline = {
  yaw: number;
  pitch: number;
  horizontal: number;
  vertical: number;
  centerX: number;
  centerY: number;
};
type GazeTelemetry = {
  away: boolean;
  reason: string;
  rawYaw: number;
  rawPitch: number;
  yaw: number;
  pitch: number;
  horizontal: number;
  vertical: number;
  horizontalDelta: number;
  verticalDelta: number;
  irisAvailable: boolean;
  centerX: number;
  centerY: number;
  eyeBoxes: FaceBox[];
};

type GazeSmoothingState = {
  ready: boolean;
  yaw: number;
  pitch: number;
  horizontal: number;
  vertical: number;
  centerX: number;
  centerY: number;
};

type FaceVerificationProfile = {
  centerX: number;
  centerY: number;
  centerStdX: number;
  centerStdY: number;
  faceAreaRatio: number;
  faceAreaStd: number;
  yawStd: number;
  pitchStd: number;
};

type ObjectBox = {
  box: FaceBox;
  label: string;
  score: number;
  nearEdge: boolean;
};

const DETECT_INTERVAL_MS = 220;
const MULTI_FACE_CONFIRMATIONS = 3;
const GAZE_AWAY_CONFIRMATIONS = 3;
const DEVICE_CONFIRMATIONS = 1;
const BACKGROUND_MOTION_CONFIRMATIONS = 4;
const HIDDEN_TAB_CONFIRMATIONS = 2;
const NO_FACE_CONFIRMATIONS = 6;
const MULTI_FACE_COOLDOWN_MS = 25000;
const GAZE_AWAY_COOLDOWN_MS = 15000;
const DEVICE_COOLDOWN_MS = 8000;
const BACKGROUND_MOTION_COOLDOWN_MS = 18000;
const GAZE_BASELINE_SAMPLES = 8;

const CLIP_PRE_MS = 1500;
const CLIP_POST_MS = 350;
const CHUNK_TIMESLICE_MS = 250;
const BUFFER_WINDOW_MS = 15000;
const RECORDER_BITRATE = 140000;
const MIN_CLIP_CHUNKS = 2;
const CLIP_BUFFER_WAIT_MAX_MS = 1200;
const CLIP_BUFFER_WAIT_STEP_MS = 180;
const CLIP_FALLBACK_RECORD_MS = 900;
const CLIP_PLAYBACK_VALIDATE_TIMEOUT_MS = 1800;
const MAX_CLIP_DATA_URL_LENGTH = 3_700_000;
const MOTION_SAMPLE_WIDTH = 128;
const MOTION_SAMPLE_HEIGHT = 72;
const BACKGROUND_MOTION_THRESHOLD = 18;
const GAZE_EMA_ALPHA = 0.35;
const OBJECT_BASE_MIN_SCORE = 0.24;
const OBJECT_EDGE_MIN_SCORE = 0.17;
const EDGE_SCAN_RATIO = 0.42;
const EDGE_MARGIN_RATIO = 0.12;
const VERIFICATION_SAMPLES_TARGET = 10;
const VERIFICATION_MAX_ATTEMPTS = 180;
const VERIFICATION_INTERVAL_MS = 120;
const VERIFICATION_MIN_FACE_RATIO = 0.009;
const VERIFICATION_CENTER_TOLERANCE_X = 0.32;
const VERIFICATION_CENTER_TOLERANCE_Y = 0.34;
const VERIFICATION_MIN_SAMPLES_SOFT_PASS = 4;

const MOBILE_OBJECT_CLASSES = new Set(["cell phone"]);
const FOREIGN_OBJECT_CLASSES = new Set(["laptop", "book", "remote", "keyboard", "mouse", "tv", "tablet"]);

function area(rect: FaceBox) {
  return rect.width * rect.height;
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function mean(values: number[]) {
  if (!values.length) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function std(values: number[]) {
  if (!values.length) return 0;
  const avg = mean(values);
  const variance = values.reduce((sum, value) => sum + (value - avg) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

function center(rect: FaceBox) {
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
}

function centerDistanceRatio(a: FaceBox, b: FaceBox, frameWidth: number) {
  const ca = center(a);
  const cb = center(b);
  return Math.abs(ca.x - cb.x) / Math.max(frameWidth, 1);
}

function iou(a: FaceBox, b: FaceBox) {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.width, b.x + b.width);
  const y2 = Math.min(a.y + a.height, b.y + b.height);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  const union = area(a) + area(b) - inter;
  if (union <= 0) return 0;
  return inter / union;
}

function dedupeFaces(rects: FaceBox[]) {
  const sorted = [...rects].sort((a, b) => area(b) - area(a));
  const kept: FaceBox[] = [];
  for (const rect of sorted) {
    const overlaps = kept.some((k) => iou(rect, k) > 0.42);
    if (!overlaps) kept.push(rect);
  }
  return kept;
}

function toFaceBox(face: FaceLandmarkPrediction): FaceBox | null {
  const keypoints = (face.keypoints ?? []) as MeshPoint[];
  if (!keypoints.length) return null;

  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  for (const point of keypoints) {
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) continue;
    if (point.x < minX) minX = point.x;
    if (point.y < minY) minY = point.y;
    if (point.x > maxX) maxX = point.x;
    if (point.y > maxY) maxY = point.y;
  }

  if (!Number.isFinite(minX) || !Number.isFinite(minY) || !Number.isFinite(maxX) || !Number.isFinite(maxY)) return null;

  const width = maxX - minX;
  const height = maxY - minY;
  if (width <= 0 || height <= 0) return null;

  return { x: minX, y: minY, width, height };
}

function getMeshPoint(face: FaceLandmarkPrediction, index: number): MeshPoint | null {
  const keypoints = (face.keypoints ?? []) as MeshPoint[];
  if (!keypoints[index]) return null;
  const point = keypoints[index];
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
  return point;
}

function getFaceScore(face: FaceDetectionPrediction): number {
  const score = (face as { score?: number | number[] }).score;
  if (Array.isArray(score)) {
    const first = score[0];
    return Number.isFinite(first) ? first : 0;
  }
  return typeof score === "number" && Number.isFinite(score) ? score : 0;
}

function toFaceBoxFromDetection(face: FaceDetectionPrediction): FaceBox | null {
  const box = (face as { box?: { xMin?: number; yMin?: number; width?: number; height?: number } }).box;
  if (!box) return null;

  const x = box.xMin;
  const y = box.yMin;
  const width = box.width;
  const height = box.height;

  if (![x, y, width, height].every((value) => Number.isFinite(value))) return null;
  if ((width ?? 0) <= 0 || (height ?? 0) <= 0) return null;

  return {
    x: x ?? 0,
    y: y ?? 0,
    width: width ?? 0,
    height: height ?? 0
  };
}

function isNearFrameEdge(box: FaceBox, frameWidth: number, frameHeight: number, ratio = EDGE_MARGIN_RATIO) {
  const marginX = frameWidth * ratio;
  const marginY = frameHeight * ratio;
  const left = box.x;
  const top = box.y;
  const right = box.x + box.width;
  const bottom = box.y + box.height;
  return left <= marginX || top <= marginY || right >= frameWidth - marginX || bottom >= frameHeight - marginY;
}

function toObjectBox(pred: ObjectPrediction, nearEdge = false): ObjectBox | null {
  const [x, y, width, height] = pred.bbox;
  if (![x, y, width, height].every((value) => Number.isFinite(value))) return null;
  if (width <= 0 || height <= 0) return null;

  return {
    box: { x, y, width, height },
    label: pred.class,
    score: pred.score,
    nearEdge
  };
}

function dedupeObjects(items: ObjectBox[]) {
  const sorted = [...items].sort((a, b) => b.score - a.score);
  const kept: ObjectBox[] = [];

  for (const item of sorted) {
    const hasSameObject = kept.some((existing) => {
      if (existing.label !== item.label) return false;
      return iou(existing.box, item.box) > 0.45;
    });
    if (!hasSameObject) kept.push(item);
  }

  return kept;
}

function clampBoxToFrame(box: FaceBox, frameWidth: number, frameHeight: number): FaceBox | null {
  const x = clamp(box.x, 0, Math.max(frameWidth - 1, 0));
  const y = clamp(box.y, 0, Math.max(frameHeight - 1, 0));
  const right = clamp(box.x + box.width, 0, frameWidth);
  const bottom = clamp(box.y + box.height, 0, frameHeight);
  const width = right - x;
  const height = bottom - y;
  if (width <= 1 || height <= 1) return null;
  return { x, y, width, height };
}

type EdgeRegion = {
  x: number;
  y: number;
  width: number;
  height: number;
  nearEdge: true;
};

function buildEdgeRegions(frameWidth: number, frameHeight: number, pass: number): EdgeRegion[] {
  const leftWidth = Math.max(1, Math.round(frameWidth * EDGE_SCAN_RATIO));
  const rightX = Math.max(0, frameWidth - leftWidth);
  const topHeight = Math.max(1, Math.round(frameHeight * EDGE_SCAN_RATIO));
  const bottomY = Math.max(0, frameHeight - topHeight);

  if (pass % 2 === 0) {
    return [
      { x: 0, y: 0, width: leftWidth, height: frameHeight, nearEdge: true },
      { x: rightX, y: 0, width: leftWidth, height: frameHeight, nearEdge: true }
    ];
  }

  return [
    { x: 0, y: 0, width: frameWidth, height: topHeight, nearEdge: true },
    { x: 0, y: bottomY, width: frameWidth, height: topHeight, nearEdge: true }
  ];
}

function mapPredictionToRegion(prediction: ObjectPrediction, region: EdgeRegion): ObjectBox | null {
  const [x, y, width, height] = prediction.bbox;
  if (![x, y, width, height].every((value) => Number.isFinite(value))) return null;
  if (width <= 0 || height <= 0) return null;

  return {
    box: {
      x: region.x + x,
      y: region.y + y,
      width,
      height
    },
    label: prediction.class,
    score: prediction.score,
    nearEdge: region.nearEdge
  };
}

function computeEyeBox(face: FaceLandmarkPrediction, indices: number[]): FaceBox | null {
  const points = indices
    .map((index) => getMeshPoint(face, index))
    .filter((point): point is MeshPoint => Boolean(point));

  if (!points.length) return null;

  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  for (const point of points) {
    minX = Math.min(minX, point.x);
    minY = Math.min(minY, point.y);
    maxX = Math.max(maxX, point.x);
    maxY = Math.max(maxY, point.y);
  }

  const width = maxX - minX;
  const height = maxY - minY;
  if (width <= 0 || height <= 0) return null;

  const padX = width * 0.28;
  const padY = height * 0.45;

  return {
    x: minX - padX,
    y: minY - padY,
    width: width + padX * 2,
    height: height + padY * 2
  };
}

function computeGazeTelemetry(
  face: FaceLandmarkPrediction,
  baseline: GazeBaseline | null,
  frameSize: { width: number; height: number },
  meshBox: FaceBox | null
): GazeTelemetry {
  const leftOuter = getMeshPoint(face, 33);
  const leftInner = getMeshPoint(face, 133);
  const rightInner = getMeshPoint(face, 362);
  const rightOuter = getMeshPoint(face, 263);
  const nose = getMeshPoint(face, 1);
  const forehead = getMeshPoint(face, 10);
  const chin = getMeshPoint(face, 152);

  const leftEyeTop = getMeshPoint(face, 159);
  const leftEyeBottom = getMeshPoint(face, 145);
  const rightEyeTop = getMeshPoint(face, 386);
  const rightEyeBottom = getMeshPoint(face, 374);

  const leftIris = getMeshPoint(face, 468);
  const rightIris = getMeshPoint(face, 473);

  const leftEyeBox = computeEyeBox(face, [33, 133, 159, 145, 468]);
  const rightEyeBox = computeEyeBox(face, [362, 263, 386, 374, 473]);
  const eyeBoxes = [leftEyeBox, rightEyeBox].filter((box): box is FaceBox => Boolean(box));

  const centerX = meshBox ? clamp((meshBox.x + meshBox.width / 2) / Math.max(frameSize.width, 1), 0, 1) : 0.5;
  const centerY = meshBox ? clamp((meshBox.y + meshBox.height / 2) / Math.max(frameSize.height, 1), 0, 1) : 0.5;

  if (!leftOuter || !leftInner || !rightInner || !rightOuter || !nose) {
    return {
      away: false,
      reason: "insufficient_landmarks",
      rawYaw: 0,
      rawPitch: 0,
      yaw: 0,
      pitch: 0,
      horizontal: baseline?.horizontal ?? 0.5,
      vertical: baseline?.vertical ?? 0.5,
      horizontalDelta: 0,
      verticalDelta: 0,
      irisAvailable: false,
      centerX,
      centerY,
      eyeBoxes
    };
  }

  const eyeMidX = (leftOuter.x + rightOuter.x) / 2;
  const eyeMidY = (leftOuter.y + rightOuter.y) / 2;
  const eyeSpan = Math.max(Math.abs(rightOuter.x - leftOuter.x), 1);

  const rawYaw = (nose.x - eyeMidX) / eyeSpan;
  const rawPitch = forehead && chin ? (nose.y - (forehead.y + chin.y) / 2) / Math.max(Math.abs(chin.y - forehead.y), 1) : (nose.y - eyeMidY) / eyeSpan;

  const yaw = rawYaw - (baseline?.yaw ?? 0);
  const pitch = rawPitch - (baseline?.pitch ?? 0);

  let horizontal = baseline?.horizontal ?? 0.5;
  let vertical = baseline?.vertical ?? 0.5;
  let irisAvailable = false;

  if (
    leftEyeTop &&
    leftEyeBottom &&
    rightEyeTop &&
    rightEyeBottom &&
    leftIris &&
    rightIris
  ) {
    const leftHorizontalDen = Math.max(Math.abs(leftInner.x - leftOuter.x), 1);
    const rightHorizontalDen = Math.max(Math.abs(rightOuter.x - rightInner.x), 1);
    const leftVerticalDen = Math.max(Math.abs(leftEyeBottom.y - leftEyeTop.y), 1);
    const rightVerticalDen = Math.max(Math.abs(rightEyeBottom.y - rightEyeTop.y), 1);

    const leftHorizontal = (leftIris.x - leftOuter.x) / leftHorizontalDen;
    const rightHorizontal = (rightIris.x - rightInner.x) / rightHorizontalDen;
    const leftVertical = (leftIris.y - leftEyeTop.y) / leftVerticalDen;
    const rightVertical = (rightIris.y - rightEyeTop.y) / rightVerticalDen;

    horizontal = clamp((leftHorizontal + rightHorizontal) / 2, 0, 1);
    vertical = clamp((leftVertical + rightVertical) / 2, 0, 1);
    irisAvailable = true;
  }

  const horizontalDelta = horizontal - (baseline?.horizontal ?? 0.5);
  const verticalDelta = vertical - (baseline?.vertical ?? 0.5);
  const centerDeltaX = Math.abs(centerX - (baseline?.centerX ?? 0.5));
  const centerDeltaY = Math.abs(centerY - (baseline?.centerY ?? 0.5));

  const irisAway = irisAvailable && (Math.abs(horizontalDelta) > 0.065 || Math.abs(verticalDelta) > 0.065);
  const headAway = Math.abs(yaw) > 0.055 || Math.abs(pitch) > 0.07;
  const strongHeadAway = Math.abs(yaw) > 0.085 || Math.abs(pitch) > 0.105;
  const centerAway = centerDeltaX > 0.11 || centerDeltaY > 0.12;

  const away = strongHeadAway || centerAway || irisAway || (headAway && (irisAway || centerDeltaX > 0.07));

  return {
    away,
    reason: `yaw=${yaw.toFixed(2)} pitch=${pitch.toFixed(2)} dIrisX=${horizontalDelta.toFixed(2)} dIrisY=${verticalDelta.toFixed(2)} dCenterX=${centerDeltaX.toFixed(2)} iris=${irisAvailable ? "1" : "0"}`,
    rawYaw,
    rawPitch,
    yaw,
    pitch,
    horizontal,
    vertical,
    horizontalDelta,
    verticalDelta,
    irisAvailable,
    centerX,
    centerY,
    eyeBoxes
  };
}

function drawBox(ctx: CanvasRenderingContext2D, box: FaceBox, color: string, label: string) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.strokeRect(box.x, box.y, box.width, box.height);

  ctx.font = "13px 'JetBrains Mono', monospace";
  const textWidth = ctx.measureText(label).width;
  const padX = 5;
  const badgeWidth = textWidth + padX * 2;
  const x = clamp(box.x, 0, Math.max(ctx.canvas.width - badgeWidth, 0));
  const y = Math.max(18, box.y - 4);

  ctx.fillStyle = color;
  ctx.fillRect(x, y - 16, badgeWidth, 16);
  ctx.fillStyle = "#ffffff";
  ctx.fillText(label, x + padX, y - 4);
}

async function blobToDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Failed to read clip data"));
    };
    reader.onerror = () => reject(new Error("Failed to read clip data"));
    reader.readAsDataURL(blob);
  });
}

function sleep(ms: number) {
  return new Promise<void>((resolve) => window.setTimeout(resolve, ms));
}

export function LiveExamProctoring() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  const sessionGenerationRef = useRef(0);
  const runningRef = useRef(false);

  const landmarkDetectorRef = useRef<FaceLandmarkDetector | null>(null);
  const faceDetectorRef = useRef<FaceDetectorModel | null>(null);
  const objectDetectorRef = useRef<ObjectDetectorModel | null>(null);

  const analysisTimerRef = useRef<number | null>(null);
  const analysisInFlightRef = useRef(false);
  const motionCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previousMotionFrameRef = useRef<Uint8ClampedArray | null>(null);
  const edgeScanCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const edgeScanPassRef = useRef(0);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const recorderMimeTypeRef = useRef<string>("video/webm");
  const chunkBufferRef = useRef<Array<{ blob: Blob; at: number }>>([]);
  const tagInFlightRef = useRef(false);

  const multiFaceStreakRef = useRef(0);
  const gazeAwayStreakRef = useRef(0);
  const deviceStreakRef = useRef(0);
  const backgroundMotionStreakRef = useRef(0);
  const noFaceStreakRef = useRef(0);

  const hiddenTabStreakRef = useRef(0);

  const gazeBaselineRef = useRef<GazeBaseline | null>(null);
  const faceVerificationProfileRef = useRef<FaceVerificationProfile | null>(null);
  const gazeCalibrationSamplesRef = useRef<GazeBaseline[]>([]);
  const gazeSmoothingRef = useRef<GazeSmoothingState>({
    ready: false,
    yaw: 0,
    pitch: 0,
    horizontal: 0.5,
    vertical: 0.5,
    centerX: 0.5,
    centerY: 0.5
  });

  const lastMultipleFaceTagRef = useRef(0);
  const lastGazeAwayTagRef = useRef(0);
  const lastDeviceTagRef = useRef(0);
  const lastBackgroundMotionTagRef = useRef(0);

  const [examTitle, setExamTitle] = useState("Computer Networks Midterm");
  const [studentName, setStudentName] = useState("Demo Student");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [events, setEvents] = useState<FlaggedEvent[]>([]);
  const [detectorStatus, setDetectorStatus] = useState("Model not initialized");
  const [taggedClipCount, setTaggedClipCount] = useState(0);
  const [previewClip, setPreviewClip] = useState<string | null>(null);
  const [taggingInFlight, setTaggingInFlight] = useState(false);
  const [verificationState, setVerificationState] = useState<"idle" | "running" | "passed" | "failed">("idle");
  const [verificationProgress, setVerificationProgress] = useState(0);
  const [verificationMessage, setVerificationMessage] = useState(
    "Face verification will run before proctoring starts."
  );

  const statusLabel = useMemo(() => {
    if (verificationState === "running") return "Face verification in progress";
    if (verificationState === "failed") return "Verification failed";
    if (verificationState === "passed" && !running) return "Verification complete";
    if (running) return "Live proctoring active";
    return "Not started";
  }, [running, verificationState]);

  useEffect(() => {
    runningRef.current = running;
  }, [running]);

  function clearOverlay() {
    const canvas = overlayCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  function renderOverlay(params: {
    width: number;
    height: number;
    faceBoxes: FaceBox[];
    eyeBoxes: FaceBox[];
    gazeAway: boolean;
    objects: ObjectBox[];
  }) {
    const canvas = overlayCanvasRef.current;
    if (!canvas) return;

    if (canvas.width !== params.width || canvas.height !== params.height) {
      canvas.width = params.width;
      canvas.height = params.height;
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    for (const faceOverlay of selectFaceOverlayBoxes(params.faceBoxes)) {
      drawBox(ctx, faceOverlay.box, faceOverlay.color, faceOverlay.label);
    }

    if (shouldRenderEyeBoxes(params.gazeAway)) {
      for (const eye of params.eyeBoxes) {
        drawBox(ctx, eye, "#ef4444", "Eye Movement");
      }
    }

    for (const object of params.objects) {
      drawBox(ctx, object.box, "#ef4444", `${object.label} ${Math.round(object.score * 100)}%`);
    }
  }

  useEffect(() => {
    return () => {
      if (analysisTimerRef.current) window.clearInterval(analysisTimerRef.current);
      if (recorderRef.current && recorderRef.current.state !== "inactive") recorderRef.current.stop();
      if (streamRef.current) streamRef.current.getTracks().forEach((track) => track.stop());
      clearOverlay();
    };
  }, []);

  function collectClipParts(from: number, to: number) {
    return chunkBufferRef.current.filter((chunk) => chunk.at >= from && chunk.at <= to).map((chunk) => chunk.blob);
  }

  function requestRecorderChunk() {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state !== "recording") return;
    try {
      recorder.requestData();
    } catch {
      // Some browsers throw when requestData is not available in current state.
    }
  }

  function computeBackgroundMotionScore(video: HTMLVideoElement) {
    const canvas = motionCanvasRef.current ?? document.createElement("canvas");
    motionCanvasRef.current = canvas;
    canvas.width = MOTION_SAMPLE_WIDTH;
    canvas.height = MOTION_SAMPLE_HEIGHT;

    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return 0;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const frame = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const gray = new Uint8ClampedArray(canvas.width * canvas.height);
    for (let src = 0, dst = 0; src < frame.length; src += 4, dst += 1) {
      gray[dst] = Math.round(frame[src] * 0.299 + frame[src + 1] * 0.587 + frame[src + 2] * 0.114);
    }

    const motion = computeFrameMotionScore(previousMotionFrameRef.current, gray);
    previousMotionFrameRef.current = motion.current;
    return motion.score;
  }

  function smoothGaze(gaze: GazeTelemetry) {
    const prev = gazeSmoothingRef.current;
    if (!prev.ready) {
      gazeSmoothingRef.current = {
        ready: true,
        yaw: gaze.yaw,
        pitch: gaze.pitch,
        horizontal: gaze.horizontal,
        vertical: gaze.vertical,
        centerX: gaze.centerX,
        centerY: gaze.centerY
      };
      return gazeSmoothingRef.current;
    }

    const next: GazeSmoothingState = {
      ready: true,
      yaw: prev.yaw * (1 - GAZE_EMA_ALPHA) + gaze.yaw * GAZE_EMA_ALPHA,
      pitch: prev.pitch * (1 - GAZE_EMA_ALPHA) + gaze.pitch * GAZE_EMA_ALPHA,
      horizontal: prev.horizontal * (1 - GAZE_EMA_ALPHA) + gaze.horizontal * GAZE_EMA_ALPHA,
      vertical: prev.vertical * (1 - GAZE_EMA_ALPHA) + gaze.vertical * GAZE_EMA_ALPHA,
      centerX: prev.centerX * (1 - GAZE_EMA_ALPHA) + gaze.centerX * GAZE_EMA_ALPHA,
      centerY: prev.centerY * (1 - GAZE_EMA_ALPHA) + gaze.centerY * GAZE_EMA_ALPHA
    };

    gazeSmoothingRef.current = next;
    return next;
  }

  async function detectEdgeObjects(video: HTMLVideoElement): Promise<ObjectBox[]> {
    const detector = objectDetectorRef.current;
    if (!detector) return [];

    const frameWidth = video.videoWidth;
    const frameHeight = video.videoHeight;
    if (!frameWidth || !frameHeight) return [];

    const canvas = edgeScanCanvasRef.current ?? document.createElement("canvas");
    edgeScanCanvasRef.current = canvas;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return [];

    const pass = edgeScanPassRef.current;
    edgeScanPassRef.current += 1;

    const regions = buildEdgeRegions(frameWidth, frameHeight, pass);
    const collected: ObjectBox[] = [];

    for (const region of regions) {
      canvas.width = Math.max(1, Math.round(region.width));
      canvas.height = Math.max(1, Math.round(region.height));
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(
        video,
        region.x,
        region.y,
        region.width,
        region.height,
        0,
        0,
        canvas.width,
        canvas.height
      );

      let predictions: ObjectPrediction[] = [];
      try {
        predictions = await detectObjects(detector, canvas, 12, OBJECT_EDGE_MIN_SCORE);
      } catch {
        predictions = [];
      }
      for (const prediction of predictions) {
        const mapped = mapPredictionToRegion(prediction, region);
        if (!mapped) continue;
        const clamped = clampBoxToFrame(mapped.box, frameWidth, frameHeight);
        if (!clamped) continue;
        collected.push({
          ...mapped,
          box: clamped
        });
      }
    }

    return collected;
  }

  function normalizeLabel(label: string) {
    return label.trim().toLowerCase();
  }

  function objectCategory(label: string): "mobile" | "foreign" | "ignore" {
    const normalized = normalizeLabel(label);
    if (normalized === "person") return "ignore";
    if (MOBILE_OBJECT_CLASSES.has(normalized)) return "mobile";
    if (FOREIGN_OBJECT_CLASSES.has(normalized)) return "foreign";
    return "foreign";
  }

  async function runFaceVerification(video: HTMLVideoElement): Promise<{
    baseline: GazeBaseline;
    profile: FaceVerificationProfile;
    softPass: boolean;
  }> {
    if (!video.videoWidth || !video.videoHeight) {
      throw new Error("Camera stream is not ready yet. Please retry.");
    }
    if (!landmarkDetectorRef.current && !faceDetectorRef.current) {
      throw new Error("Face verification could not start because detector models did not load.");
    }

    setVerificationState("running");
    setVerificationProgress(0);
    setVerificationMessage("Center your face in the guide frame and look at the screen.");
    setDetectorStatus("Face verification in progress...");

    const samples: Array<GazeBaseline & { faceAreaRatio: number }> = [];
    const frameArea = video.videoWidth * video.videoHeight;

    for (let attempt = 0; attempt < VERIFICATION_MAX_ATTEMPTS; attempt += 1) {
      const [facePredictions, landmarkPredictions]: [FaceDetectionPrediction[], FaceLandmarkPrediction[]] = await Promise.all([
        faceDetectorRef.current
          ? detectFaces(faceDetectorRef.current, video)
          : Promise.resolve([] as FaceDetectionPrediction[]),
        landmarkDetectorRef.current
          ? detectLandmarks(landmarkDetectorRef.current, video)
          : Promise.resolve([] as FaceLandmarkPrediction[])
      ]);

      const detectorFaceBoxes = dedupeFaces(
        facePredictions
          .map((prediction) => ({ box: toFaceBoxFromDetection(prediction), score: getFaceScore(prediction) }))
          .filter((item) => Boolean(item.box) && item.score >= 0.5)
          .map((item) => item.box as FaceBox)
      );

      const landmarkFaces = landmarkPredictions
        .map((prediction) => ({ prediction, box: toFaceBox(prediction) }))
        .filter((item): item is { prediction: FaceLandmarkPrediction; box: FaceBox } => Boolean(item.box));

      const allFaceBoxes = dedupeFaces([...detectorFaceBoxes, ...landmarkFaces.map((item) => item.box)]).sort(
        (a, b) => area(b) - area(a)
      );
      const primary = allFaceBoxes[0] ?? null;
      const meshFace = landmarkFaces[0]?.prediction ?? null;
      const meshBox = landmarkFaces[0]?.box ?? primary;

      const hasStrongExtraFace =
        primary &&
        allFaceBoxes.slice(1).some((candidate) => area(candidate) >= Math.max(area(primary) * 0.18, frameArea * 0.004));
      const oneFaceVisible = Boolean(primary) && !hasStrongExtraFace;

      renderOverlay({
        width: video.videoWidth,
        height: video.videoHeight,
        faceBoxes: allFaceBoxes,
        eyeBoxes: [],
        gazeAway: false,
        objects: []
      });

      if (!oneFaceVisible || !primary) {
        setVerificationMessage(
          hasStrongExtraFace
            ? "Only one face should be visible during verification."
            : "Face not stable yet. Keep your full face inside the guide frame."
        );
        await sleep(VERIFICATION_INTERVAL_MS);
        continue;
      }

      const centerPoint = center(primary);
      const centerX = clamp(centerPoint.x / Math.max(video.videoWidth, 1), 0, 1);
      const centerY = clamp(centerPoint.y / Math.max(video.videoHeight, 1), 0, 1);
      const faceAreaRatio = area(primary) / Math.max(frameArea, 1);
      const centered =
        Math.abs(centerX - 0.5) <= VERIFICATION_CENTER_TOLERANCE_X &&
        Math.abs(centerY - 0.5) <= VERIFICATION_CENTER_TOLERANCE_Y;
      const sizeOk = faceAreaRatio >= VERIFICATION_MIN_FACE_RATIO;

      let rawYaw = 0;
      let rawPitch = 0;
      let horizontal = 0.5;
      let vertical = 0.5;

      if (meshFace && meshBox) {
        const gaze = computeGazeTelemetry(meshFace, null, { width: video.videoWidth, height: video.videoHeight }, meshBox);
        rawYaw = gaze.rawYaw;
        rawPitch = gaze.rawPitch;
        horizontal = gaze.horizontal;
        vertical = gaze.vertical;
      }

      const headStable = !meshFace || (Math.abs(rawYaw) < 0.32 && Math.abs(rawPitch) < 0.35);

      if (!centered || !sizeOk || !headStable) {
        setVerificationMessage(
          !sizeOk
            ? "Move a little closer to the camera for verification."
            : !centered
              ? "Keep your face roughly centered in the verification frame."
              : "Keep your head reasonably straight for a moment."
        );
        await sleep(VERIFICATION_INTERVAL_MS);
        continue;
      }

      samples.push({
        yaw: clamp(rawYaw, -0.45, 0.45),
        pitch: clamp(rawPitch, -0.45, 0.45),
        horizontal,
        vertical,
        centerX,
        centerY,
        faceAreaRatio
      });

      const progress = Math.round((samples.length / VERIFICATION_SAMPLES_TARGET) * 100);
      setVerificationProgress(clamp(progress, 0, 100));
      setVerificationMessage(`Verification sample ${samples.length}/${VERIFICATION_SAMPLES_TARGET} captured.`);

      if (samples.length >= VERIFICATION_SAMPLES_TARGET) break;
      await sleep(VERIFICATION_INTERVAL_MS);
    }

    const softPass = samples.length < VERIFICATION_SAMPLES_TARGET;
    if (samples.length < VERIFICATION_MIN_SAMPLES_SOFT_PASS) {
      const fallbackBaseline: GazeBaseline = {
        yaw: 0,
        pitch: 0,
        horizontal: 0.5,
        vertical: 0.5,
        centerX: 0.5,
        centerY: 0.5
      };
      const fallbackProfile: FaceVerificationProfile = {
        centerX: 0.5,
        centerY: 0.5,
        centerStdX: 0.07,
        centerStdY: 0.08,
        faceAreaRatio: 0.02,
        faceAreaStd: 0.01,
        yawStd: 0.06,
        pitchStd: 0.06
      };
      setVerificationState("passed");
      setVerificationProgress(25);
      setVerificationMessage("Verification fallback enabled. Proctoring started with generic calibration.");
      return {
        baseline: fallbackBaseline,
        profile: fallbackProfile,
        softPass: true
      };
    }

    const yawValues = samples.map((sample) => sample.yaw);
    const pitchValues = samples.map((sample) => sample.pitch);
    const horizontalValues = samples.map((sample) => sample.horizontal);
    const verticalValues = samples.map((sample) => sample.vertical);
    const centerXValues = samples.map((sample) => sample.centerX);
    const centerYValues = samples.map((sample) => sample.centerY);
    const faceAreaValues = samples.map((sample) => sample.faceAreaRatio);

    const baseline: GazeBaseline = {
      yaw: mean(yawValues),
      pitch: mean(pitchValues),
      horizontal: mean(horizontalValues),
      vertical: mean(verticalValues),
      centerX: mean(centerXValues),
      centerY: mean(centerYValues)
    };

    const profile: FaceVerificationProfile = {
      centerX: baseline.centerX,
      centerY: baseline.centerY,
      centerStdX: std(centerXValues),
      centerStdY: std(centerYValues),
      faceAreaRatio: mean(faceAreaValues),
      faceAreaStd: std(faceAreaValues),
      yawStd: std(yawValues),
      pitchStd: std(pitchValues)
    };

    setVerificationState("passed");
    if (softPass) {
      setVerificationProgress(clamp(Math.round((samples.length / VERIFICATION_SAMPLES_TARGET) * 100), 40, 95));
      setVerificationMessage("Partial verification captured. Starting with fallback calibration.");
    } else {
      setVerificationProgress(100);
      setVerificationMessage("Face verification complete. Starting exam proctoring...");
    }

    return { baseline, profile, softPass };
  }

  async function captureFallbackClipDataUrl() {
    const stream = streamRef.current;
    if (!stream || typeof window === "undefined" || !("MediaRecorder" in window)) return undefined;

    const captureStream = stream.clone();
    const mimePreferences = [
      recorderMimeTypeRef.current,
      "video/mp4",
      "video/webm",
      "video/webm;codecs=vp8",
      "video/webm;codecs=vp9"
    ].filter((value): value is string => Boolean(value));

    const selectedMime = mimePreferences.find((value) => MediaRecorder.isTypeSupported(value));
    const fallbackBitrate = Math.max(90_000, Math.floor(RECORDER_BITRATE * 0.8));

    let recorder: MediaRecorder;
    try {
      recorder = selectedMime
        ? new MediaRecorder(captureStream, {
            mimeType: selectedMime,
            videoBitsPerSecond: fallbackBitrate
          })
        : new MediaRecorder(captureStream, {
            videoBitsPerSecond: fallbackBitrate
          });
    } catch {
      try {
        recorder = new MediaRecorder(captureStream);
      } catch {
        captureStream.getTracks().forEach((track) => track.stop());
        return undefined;
      }
    }

    const chunks: Blob[] = [];

    const dataUrl = await new Promise<string | undefined>((resolve) => {
      const timeout = window.setTimeout(() => {
        if (recorder.state !== "inactive") recorder.stop();
      }, CLIP_FALLBACK_RECORD_MS + 800);

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data);
      };

      recorder.onerror = () => {
        window.clearTimeout(timeout);
        captureStream.getTracks().forEach((track) => track.stop());
        resolve(undefined);
      };

      recorder.onstop = async () => {
        window.clearTimeout(timeout);
        captureStream.getTracks().forEach((track) => track.stop());

        if (!chunks.length) {
          resolve(undefined);
          return;
        }

        const mimeType = recorder.mimeType || selectedMime || recorderMimeTypeRef.current || "video/webm";
        const blob = new Blob(chunks, { type: mimeType });
        if (!blob.size) {
          resolve(undefined);
          return;
        }

        try {
          const dataUrl = await blobToDataUrl(blob);
          if (dataUrl.length > MAX_CLIP_DATA_URL_LENGTH) {
            resolve(undefined);
            return;
          }
          resolve(dataUrl);
        } catch {
          resolve(undefined);
        }
      };

      try {
        recorder.start(250);
      } catch {
        window.clearTimeout(timeout);
        captureStream.getTracks().forEach((track) => track.stop());
        resolve(undefined);
        return;
      }

      window.setTimeout(() => {
        if (recorder.state !== "inactive") recorder.stop();
      }, CLIP_FALLBACK_RECORD_MS);
    });

    return dataUrl;
  }

  async function isPlayableClipDataUrl(dataUrl: string) {
    if (typeof document === "undefined") return true;

    return new Promise<boolean>((resolve) => {
      const video = document.createElement("video");
      let done = false;
      const finish = (ok: boolean) => {
        if (done) return;
        done = true;
        video.removeAttribute("src");
        video.load();
        resolve(ok);
      };

      const timeout = window.setTimeout(() => finish(false), CLIP_PLAYBACK_VALIDATE_TIMEOUT_MS);

      video.preload = "metadata";
      video.muted = true;
      video.onloadedmetadata = () => {
        window.clearTimeout(timeout);
        finish(Number.isFinite(video.duration) && video.duration > 0);
      };
      video.onerror = () => {
        window.clearTimeout(timeout);
        finish(false);
      };

      video.src = dataUrl;
      video.load();
    });
  }

  async function buildTaggedClipDataUrl(eventAtMs: number): Promise<string | undefined> {
    const recorder = recorderRef.current;
    if (!recorder) return captureFallbackClipDataUrl();

    await sleep(CLIP_POST_MS);

    const from = eventAtMs - CLIP_PRE_MS;
    let to = eventAtMs + CLIP_POST_MS;

    let parts = collectClipParts(from, to);

    const waitStarted = Date.now();
    while (parts.length < MIN_CLIP_CHUNKS && Date.now() - waitStarted < CLIP_BUFFER_WAIT_MAX_MS) {
      requestRecorderChunk();
      await sleep(CLIP_BUFFER_WAIT_STEP_MS);
      to = Date.now();
      parts = collectClipParts(from, to);
    }

    if (!parts.length) {
      if (recorder.state === "recording") {
        const fallbackClip = await captureFallbackClipDataUrl();
        if (fallbackClip) return fallbackClip;
      }
      return undefined;
    }

    const firstBufferedChunk = chunkBufferRef.current[0]?.blob;
    if (firstBufferedChunk && !parts.includes(firstBufferedChunk)) {
      parts = [firstBufferedChunk, ...parts];
    }

    const chunkType = parts.find((part) => part.type)?.type;
    const mimeType = chunkType || recorderMimeTypeRef.current || "video/webm";
    const blob = new Blob(parts, { type: mimeType });
    if (!blob.size) return captureFallbackClipDataUrl();

    const candidateDataUrl = await blobToDataUrl(blob);
    if (candidateDataUrl.length > MAX_CLIP_DATA_URL_LENGTH) {
      return captureFallbackClipDataUrl();
    }

    const playable = await isPlayableClipDataUrl(candidateDataUrl);
    if (playable) return candidateDataUrl;

    return captureFallbackClipDataUrl();
  }

  async function emitTaggedEvent(payload: Omit<ProctoringEventRequest, "clipDataUrl">) {
    const activeSessionId = sessionIdRef.current;
    const generation = sessionGenerationRef.current;
    if (!activeSessionId || tagInFlightRef.current || !runningRef.current) return;
    tagInFlightRef.current = true;
    setTaggingInFlight(true);

    try {
      const eventAt = Date.now();
      const clipDataUrl = await buildTaggedClipDataUrl(eventAt);
      if (!clipDataUrl) {
        setError("Unable to capture a tagged clip yet. Keep session running for 3-4 seconds and retry.");
        return;
      }

      if (!runningRef.current || sessionGenerationRef.current !== generation || sessionIdRef.current !== activeSessionId) {
        return;
      }

      const created = await publishProctoringEvent(activeSessionId, {
        ...payload,
        clipDataUrl
      });
      const eventWithClip = created.clipDataUrl ? created : { ...created, clipDataUrl };

      setError(null);
      setEvents((prev) => [eventWithClip, ...prev].slice(0, 25));
      setTaggedClipCount((prev) => prev + 1);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to tag event";
      if (message.toLowerCase().includes("session not found")) {
        runningRef.current = false;
        setRunning(false);
        sessionIdRef.current = null;
        setSessionId(null);
        setDetectorStatus("Session closed on server. Start a new exam session.");
        return;
      }
      setError(message);
    } finally {
      tagInFlightRef.current = false;
      setTaggingInFlight(false);
    }
  }

  async function analyzeFrame() {
    if (analysisInFlightRef.current) return;
    if (!runningRef.current || !videoRef.current) return;

    const video = videoRef.current;
    if (!video.videoWidth || !video.videoHeight) return;

    analysisInFlightRef.current = true;
    const nowMs = Date.now();

    try {
      if (document.hidden) {
        hiddenTabStreakRef.current += 1;
        if (
          hiddenTabStreakRef.current >= HIDDEN_TAB_CONFIRMATIONS &&
          nowMs - lastGazeAwayTagRef.current > GAZE_AWAY_COOLDOWN_MS
        ) {
          hiddenTabStreakRef.current = 0;
          lastGazeAwayTagRef.current = nowMs;
          void emitTaggedEvent({
            type: "gaze_away",
            riskLevel: "medium",
            confidence: 0.94,
            explanation: "The exam tab was hidden or backgrounded during the active session."
          });
        }
        return;
      }
      hiddenTabStreakRef.current = 0;

      const [facePredictions, landmarkPredictions, objectPredictions]: [
        FaceDetectionPrediction[],
        FaceLandmarkPrediction[],
        ObjectPrediction[]
      ] = await Promise.all([
        faceDetectorRef.current
          ? detectFaces(faceDetectorRef.current, video)
          : Promise.resolve([] as FaceDetectionPrediction[]),
        landmarkDetectorRef.current
          ? detectLandmarks(landmarkDetectorRef.current, video)
          : Promise.resolve([] as FaceLandmarkPrediction[]),
        objectDetectorRef.current
          ? detectObjects(objectDetectorRef.current, video, 20, OBJECT_BASE_MIN_SCORE)
          : Promise.resolve([] as ObjectPrediction[])
      ]);

      const frameArea = video.videoWidth * video.videoHeight;
      const motionScore = computeBackgroundMotionScore(video);
      const faceModelReady = Boolean(faceDetectorRef.current);
      const gazeModelReady = Boolean(landmarkDetectorRef.current);

      const faceBoxes = dedupeFaces(
        facePredictions
          .map((prediction) => ({ box: toFaceBoxFromDetection(prediction), score: getFaceScore(prediction) }))
          .filter((item) => Boolean(item.box) && item.score >= 0.58)
          .map((item) => item.box as FaceBox)
          .filter((box) => area(box) >= frameArea * 0.003)
      ).sort((a, b) => area(b) - area(a));

      const landmarkFaces = landmarkPredictions
        .map((prediction) => ({ prediction, box: toFaceBox(prediction) }))
        .filter((item): item is { prediction: FaceLandmarkPrediction; box: FaceBox } => Boolean(item.box))
        .filter((item) => area(item.box) >= frameArea * 0.0015)
        .sort((a, b) => area(b.box) - area(a.box));

      const meshFace = landmarkFaces[0]?.prediction ?? null;
      const meshBox = landmarkFaces[0]?.box ?? null;
      const landmarkFaceBoxes = landmarkFaces.map((item) => item.box);
      const baseFaceBoxes = dedupeFaces([...faceBoxes, ...landmarkFaceBoxes]).sort((a, b) => area(b) - area(a));

      const baseObjectBoxes = objectPredictions
        .map((prediction) => toObjectBox(prediction, false))
        .filter((item): item is ObjectBox => Boolean(item));

      const shouldRunEdgeScan =
        baseObjectBoxes.length === 0 || baseObjectBoxes.some((item) => isNearFrameEdge(item.box, video.videoWidth, video.videoHeight, 0.2));
      const edgeObjectBoxes = shouldRunEdgeScan && objectDetectorRef.current ? await detectEdgeObjects(video) : [];

      const objectBoxes = dedupeObjects([...baseObjectBoxes, ...edgeObjectBoxes]).map((item) => ({
        ...item,
        nearEdge: item.nearEdge || isNearFrameEdge(item.box, video.videoWidth, video.videoHeight)
      }));

      const personBoxes = objectBoxes
        .filter((item) => item.label.toLowerCase() === "person")
        .map((item) => item.box)
        .filter((box) => area(box) >= frameArea * 0.0024);

      const primaryFace = baseFaceBoxes[0] ?? null;
      const supplementalFaceBoxes = personBoxes
        .map(projectHeadBoxFromPerson)
        .filter((item) => {
          if (primaryFace && iou(item, primaryFace) > 0.3) return false;
          if (baseFaceBoxes.some((known) => iou(item, known) > 0.28)) return false;
          if (primaryFace && centerDistanceRatio(primaryFace, item, video.videoWidth) <= 0.1) return false;
          return area(item) >= frameArea * 0.0025;
        });

      const effectiveFaceBoxes = dedupeFaces([...baseFaceBoxes, ...supplementalFaceBoxes]).sort((a, b) => area(b) - area(a));

      const suspiciousObjects = objectBoxes.filter((item) => {
        const category = objectCategory(item.label);
        if (category === "ignore") return false;

        const objectArea = area(item.box);
        const objectAreaRatio = area(item.box) / Math.max(frameArea, 1);
        const edgeCandidate = item.nearEdge || isNearFrameEdge(item.box, video.videoWidth, video.videoHeight, 0.08);

        if (category === "mobile") {
          const minScore = edgeCandidate ? 0.2 : 0.34;
          const minArea = edgeCandidate ? frameArea * 0.00042 : frameArea * 0.00085;
          return item.score >= minScore && objectArea >= minArea;
        }

        if (FOREIGN_OBJECT_CLASSES.has(normalizeLabel(item.label))) {
          const minScore = edgeCandidate ? 0.16 : 0.28;
          const minArea = edgeCandidate ? frameArea * 0.00035 : frameArea * 0.0007;
          return item.score >= minScore && objectArea >= minArea;
        }

        if (edgeCandidate) return item.score >= 0.55 && objectAreaRatio >= 0.005;
        return item.score >= 0.68 && objectAreaRatio >= 0.02;
      });

      const verificationFaceAreaRatio = faceVerificationProfileRef.current?.faceAreaRatio ?? null;
      const verificationBasedSecondFace =
        effectiveFaceBoxes.length > 1 &&
        effectiveFaceBoxes.slice(1).some((face) => {
          const ratio = area(face) / Math.max(frameArea, 1);
          const minRatioFromProfile = verificationFaceAreaRatio ? verificationFaceAreaRatio * 0.08 : 0.0004;
          return ratio >= Math.max(minRatioFromProfile, 0.00035);
        });
      const hasStrongSecondFace =
        verificationBasedSecondFace || hasAdditionalFaceSignal(effectiveFaceBoxes, frameArea, video.videoWidth);

      let eyeBoxes: FaceBox[] = [];
      let gazeAway = false;
      let gazeReason = "not_computed";

      multiFaceStreakRef.current = updateStreak(multiFaceStreakRef.current, hasStrongSecondFace);

      if (
        hasStrongSecondFace &&
        shouldTagEvent({
          streak: multiFaceStreakRef.current,
          confirmations: MULTI_FACE_CONFIRMATIONS,
          nowMs,
          lastTaggedAtMs: lastMultipleFaceTagRef.current,
          cooldownMs: MULTI_FACE_COOLDOWN_MS
        })
      ) {
        lastMultipleFaceTagRef.current = nowMs;
        multiFaceStreakRef.current = 0;
        void emitTaggedEvent({
          type: "multiple_faces",
          riskLevel: "high",
          confidence: 0.92,
          explanation: "Two clearly separated faces were detected across consecutive frames."
        });
      }

      deviceStreakRef.current = updateStreak(deviceStreakRef.current, suspiciousObjects.length > 0);

      if (
        suspiciousObjects.length > 0 &&
        shouldTagEvent({
          streak: deviceStreakRef.current,
          confirmations: DEVICE_CONFIRMATIONS,
          nowMs,
          lastTaggedAtMs: lastDeviceTagRef.current,
          cooldownMs: DEVICE_COOLDOWN_MS
        })
      ) {
        lastDeviceTagRef.current = nowMs;
        deviceStreakRef.current = 0;

        const mobileObjects = suspiciousObjects.filter((object) => objectCategory(object.label) === "mobile");
        const foreignObjects = suspiciousObjects.filter((object) => objectCategory(object.label) === "foreign");
        const targetObjects = mobileObjects.length > 0 ? mobileObjects : foreignObjects;
        const labels = [...new Set(targetObjects.map((object) => object.label))].join(", ");
        const confidence = Math.max(...targetObjects.map((object) => object.score ?? 0.45));
        const edgeSeen = targetObjects.some((object) => object.nearEdge);
        const tagType = mobileObjects.length > 0 ? "phone_detected" : "foreign_object_detected";
        const explanationPrefix = mobileObjects.length > 0 ? "Mobile device detected" : "Foreign object detected";

        void emitTaggedEvent({
          type: tagType,
          riskLevel: "high",
          confidence: clamp(confidence, 0.75, 0.98),
          explanation: edgeSeen
            ? `${explanationPrefix} near frame edge: ${labels}.`
            : `${explanationPrefix} in frame: ${labels}.`
        });
      }

      const primaryFaceAvailable = Boolean(meshFace && meshBox && gazeModelReady);
      const anyFaceAvailable = effectiveFaceBoxes.length > 0;
      const anyFaceModelAvailable = faceModelReady || gazeModelReady;

      if (primaryFaceAvailable) {
        noFaceStreakRef.current = 0;

        const gaze = computeGazeTelemetry(
          meshFace,
          gazeBaselineRef.current,
          { width: video.videoWidth, height: video.videoHeight },
          meshBox
        );
        eyeBoxes = gaze.eyeBoxes;
        const smoothed = smoothGaze(gaze);
        const profile = faceVerificationProfileRef.current;
        const horizontalBaseline = gazeBaselineRef.current?.horizontal ?? 0.5;
        const verticalBaseline = gazeBaselineRef.current?.vertical ?? 0.5;
        const centerBaselineX = gazeBaselineRef.current?.centerX ?? 0.5;
        const centerBaselineY = gazeBaselineRef.current?.centerY ?? 0.5;
        const horizontalDelta = Math.abs(smoothed.horizontal - horizontalBaseline);
        const verticalDelta = Math.abs(smoothed.vertical - verticalBaseline);
        const centerDeltaX = Math.abs(smoothed.centerX - centerBaselineX);
        const centerDeltaY = Math.abs(smoothed.centerY - centerBaselineY);
        const irisDeviation = gaze.irisAvailable ? Math.max(horizontalDelta, verticalDelta) : 0;
        const headThresholdYaw = clamp(0.085 + (profile?.yawStd ?? 0) * 2.5, 0.085, 0.16);
        const headThresholdPitch = clamp(0.095 + (profile?.pitchStd ?? 0) * 2.5, 0.095, 0.17);
        const centerThresholdX = clamp(0.12 + (profile?.centerStdX ?? 0) * 4.8, 0.12, 0.28);
        const centerThresholdY = clamp(0.14 + (profile?.centerStdY ?? 0) * 4.8, 0.14, 0.28);
        const irisThreshold = clamp(0.085 + ((profile?.centerStdX ?? 0) + (profile?.centerStdY ?? 0)) * 0.7, 0.085, 0.15);

        const yawAway = Math.abs(smoothed.yaw) > headThresholdYaw;
        const pitchAway = Math.abs(smoothed.pitch) > headThresholdPitch;
        const strongHeadAway =
          Math.abs(smoothed.yaw) > headThresholdYaw * 1.35 || Math.abs(smoothed.pitch) > headThresholdPitch * 1.35;
        const centerAway = centerDeltaX > centerThresholdX || centerDeltaY > centerThresholdY;
        const irisAway = gaze.irisAvailable && irisDeviation > irisThreshold;
        const strongIrisAway = gaze.irisAvailable && irisDeviation > irisThreshold * 1.55;
        const headAway = yawAway || pitchAway;
        const smoothedAway = strongHeadAway || strongIrisAway || (headAway && (irisAway || centerAway)) || (irisAway && centerAway);

        gazeAway = smoothedAway;
        gazeReason = `${gaze.reason} smoothYaw=${smoothed.yaw.toFixed(2)} smoothPitch=${smoothed.pitch.toFixed(2)} smoothCenter=${smoothed.centerX.toFixed(2)},${smoothed.centerY.toFixed(2)} thY=${headThresholdYaw.toFixed(2)} thP=${headThresholdPitch.toFixed(2)}`;

        if (!gazeBaselineRef.current) {
          if (!hasStrongSecondFace && suspiciousObjects.length === 0 && !gazeAway) {
            gazeCalibrationSamplesRef.current.push({
              yaw: clamp(gaze.rawYaw, -0.45, 0.45),
              pitch: clamp(gaze.rawPitch, -0.45, 0.45),
              horizontal: gaze.horizontal,
              vertical: gaze.vertical,
              centerX: gaze.centerX,
              centerY: gaze.centerY
            });
            if (gazeCalibrationSamplesRef.current.length > GAZE_BASELINE_SAMPLES) {
              gazeCalibrationSamplesRef.current = gazeCalibrationSamplesRef.current.slice(-GAZE_BASELINE_SAMPLES);
            }
          }

          if (gazeCalibrationSamplesRef.current.length >= GAZE_BASELINE_SAMPLES) {
            const samples = gazeCalibrationSamplesRef.current.slice(0, GAZE_BASELINE_SAMPLES);
            const yawMean = samples.reduce((sum, item) => sum + item.yaw, 0) / samples.length;
            const pitchMean = samples.reduce((sum, item) => sum + item.pitch, 0) / samples.length;
            const horizontalMean = samples.reduce((sum, item) => sum + item.horizontal, 0) / samples.length;
            const verticalMean = samples.reduce((sum, item) => sum + item.vertical, 0) / samples.length;
            const centerXMean = samples.reduce((sum, item) => sum + item.centerX, 0) / samples.length;
            const centerYMean = samples.reduce((sum, item) => sum + item.centerY, 0) / samples.length;
            gazeBaselineRef.current = {
              yaw: yawMean,
              pitch: pitchMean,
              horizontal: horizontalMean,
              vertical: verticalMean,
              centerX: centerXMean,
              centerY: centerYMean
            };
          }
        }

        gazeAwayStreakRef.current = updateStreak(gazeAwayStreakRef.current, gazeAway);

        if (
          shouldTagEvent({
            streak: gazeAwayStreakRef.current,
            confirmations: GAZE_AWAY_CONFIRMATIONS,
            nowMs,
            lastTaggedAtMs: lastGazeAwayTagRef.current,
            cooldownMs: GAZE_AWAY_COOLDOWN_MS
          })
        ) {
          lastGazeAwayTagRef.current = nowMs;
          gazeAwayStreakRef.current = 0;
          void emitTaggedEvent({
            type: "gaze_away",
            riskLevel: "medium",
            confidence: 0.88,
            explanation: `Gaze and head orientation stayed away from screen center (${gaze.reason}).`
          });
        }
      } else if (anyFaceAvailable) {
        gazeSmoothingRef.current.ready = false;
        noFaceStreakRef.current = 0;
        gazeAway = false;
        gazeAwayStreakRef.current = 0;
        gazeReason = gazeModelReady ? "insufficient_landmarks" : "gaze-model-unavailable";
      } else if (anyFaceModelAvailable) {
        gazeSmoothingRef.current.ready = false;
        gazeAwayStreakRef.current = 0;
        noFaceStreakRef.current += 1;

        if (noFaceStreakRef.current >= NO_FACE_CONFIRMATIONS && nowMs - lastGazeAwayTagRef.current > GAZE_AWAY_COOLDOWN_MS) {
          lastGazeAwayTagRef.current = nowMs;
          noFaceStreakRef.current = 0;
          void emitTaggedEvent({
            type: "gaze_away",
            riskLevel: "medium",
            confidence: 0.84,
            explanation: "No face was visible for a sustained period during active proctoring."
          });
        }
      } else {
        gazeSmoothingRef.current.ready = false;
        noFaceStreakRef.current = 0;
        gazeAwayStreakRef.current = 0;
        gazeReason = "face-model-unavailable";
      }

      const backgroundMotionSignal =
        motionScore > BACKGROUND_MOTION_THRESHOLD &&
        anyFaceAvailable &&
        !gazeAway &&
        !hasStrongSecondFace &&
        suspiciousObjects.length === 0;

      backgroundMotionStreakRef.current = updateStreak(backgroundMotionStreakRef.current, backgroundMotionSignal);
      if (
        shouldTagEvent({
          streak: backgroundMotionStreakRef.current,
          confirmations: BACKGROUND_MOTION_CONFIRMATIONS,
          nowMs,
          lastTaggedAtMs: lastBackgroundMotionTagRef.current,
          cooldownMs: BACKGROUND_MOTION_COOLDOWN_MS
        })
      ) {
        lastBackgroundMotionTagRef.current = nowMs;
        backgroundMotionStreakRef.current = 0;
        void emitTaggedEvent({
          type: "head_turn",
          riskLevel: "low",
          confidence: clamp(motionScore / 40, 0.62, 0.84),
          explanation: `Significant background motion detected (motion=${motionScore.toFixed(1)}).`
        });
      }

      renderOverlay({
        width: video.videoWidth,
        height: video.videoHeight,
        faceBoxes: effectiveFaceBoxes,
        eyeBoxes,
        gazeAway,
        objects: suspiciousObjects
      });

      const statusParts: string[] = [];
      if (effectiveFaceBoxes.length > 0) statusParts.push(`faces:${effectiveFaceBoxes.length}`);
      else statusParts.push(`no-face-streak:${noFaceStreakRef.current}`);

      if (gazeBaselineRef.current) statusParts.push(`gaze-streak:${gazeAwayStreakRef.current}`);
      else statusParts.push(`calibrating gaze (${gazeCalibrationSamplesRef.current.length}/${GAZE_BASELINE_SAMPLES})`);

      if (suspiciousObjects.length > 0) {
        const labels = [...new Set(suspiciousObjects.map((item) => item.label))].join(",");
        const edgeMarker = suspiciousObjects.some((item) => item.nearEdge) ? "+edge" : "";
        statusParts.push(`object:${labels}${edgeMarker} (${deviceStreakRef.current})`);
      }
      statusParts.push(`motion:${motionScore.toFixed(1)} (${backgroundMotionStreakRef.current})`);

      if (hasStrongSecondFace) statusParts.push(`multi-face-streak:${multiFaceStreakRef.current}`);
      if (gazeReason !== "not_computed") statusParts.push(gazeReason);

      setDetectorStatus(statusParts.join(" | "));
    } catch {
      setDetectorStatus("Model inference failed on this frame");
    } finally {
      analysisInFlightRef.current = false;
    }
  }

  async function startSession() {
    if (runningRef.current) return;

    setError(null);
    setEvents([]);
    setPreviewClip(null);
    setTaggedClipCount(0);
    chunkBufferRef.current = [];
    sessionGenerationRef.current += 1;

    sessionIdRef.current = null;
    setSessionId(null);

    multiFaceStreakRef.current = 0;
    gazeAwayStreakRef.current = 0;
    deviceStreakRef.current = 0;
    backgroundMotionStreakRef.current = 0;
    noFaceStreakRef.current = 0;
    hiddenTabStreakRef.current = 0;
    previousMotionFrameRef.current = null;
    edgeScanPassRef.current = 0;
    edgeScanCanvasRef.current = null;

    lastMultipleFaceTagRef.current = 0;
    lastGazeAwayTagRef.current = 0;
    lastDeviceTagRef.current = 0;
    lastBackgroundMotionTagRef.current = 0;

    gazeBaselineRef.current = null;
    faceVerificationProfileRef.current = null;
    gazeCalibrationSamplesRef.current = [];
    gazeSmoothingRef.current = {
      ready: false,
      yaw: 0,
      pitch: 0,
      horizontal: 0.5,
      vertical: 0.5,
      centerX: 0.5,
      centerY: 0.5
    };
    setVerificationState("idle");
    setVerificationProgress(0);
    setVerificationMessage("Face verification will run before proctoring starts.");

    let activeSession: string | null = null;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 960, max: 1280 },
          height: { ideal: 540, max: 720 },
          frameRate: { ideal: 15, max: 24 }
        },
        audio: false
      });
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      setDetectorStatus("Loading detector models...");

      const [landmarksLoad, facesLoad, objectsLoad] = await Promise.allSettled([
        loadFaceLandmarkDetector(),
        loadFaceDetector(),
        loadObjectDetector()
      ]);

      landmarkDetectorRef.current = landmarksLoad.status === "fulfilled" ? landmarksLoad.value : null;
      faceDetectorRef.current = facesLoad.status === "fulfilled" ? facesLoad.value : null;
      objectDetectorRef.current = objectsLoad.status === "fulfilled" ? objectsLoad.value : null;

      const loaded = [
        landmarkDetectorRef.current ? "FaceMesh" : null,
        faceDetectorRef.current ? "FaceDetector" : null,
        objectDetectorRef.current ? "ObjectDetector" : null
      ].filter(Boolean);

      if (!loaded.length) {
        throw new Error("Could not load detector models.");
      } else {
        setDetectorStatus(`Models loaded: ${loaded.join(", ")}`);
      }

      if (videoRef.current) {
        const verification = await runFaceVerification(videoRef.current);
        gazeBaselineRef.current = verification.baseline;
        faceVerificationProfileRef.current = verification.profile;
        setDetectorStatus(
          verification.softPass
            ? "Verification partial. Live detector started with fallback profile."
            : "Verification complete. Live detector started."
        );
      }

      const session = await startProctoringSession({ examTitle, studentName });
      activeSession = session.id;
      sessionIdRef.current = session.id;
      setSessionId(session.id);
      runningRef.current = true;
      setRunning(true);

      try {
        const initialEvents = await sessionEvents(session.id);
        setEvents(initialEvents.slice(0, 25));
      } catch {
        setEvents([]);
      }

      if (typeof window !== "undefined" && "MediaRecorder" in window) {
        let recorder: MediaRecorder;
        const preferred = ["video/mp4", "video/webm", "video/webm;codecs=vp8", "video/webm;codecs=vp9"];

        const mimeType = preferred.find((type) => MediaRecorder.isTypeSupported(type));

        try {
          recorder = new MediaRecorder(stream, {
            mimeType,
            videoBitsPerSecond: RECORDER_BITRATE
          });
        } catch {
          recorder = new MediaRecorder(stream);
        }

        recorderMimeTypeRef.current = recorder.mimeType || mimeType || "video/webm";

        recorder.ondataavailable = (event) => {
          if (event.data.size > 0) {
            chunkBufferRef.current.push({ blob: event.data, at: Date.now() });
            const cutoff = Date.now() - BUFFER_WINDOW_MS;
            chunkBufferRef.current = chunkBufferRef.current.filter((chunk) => chunk.at >= cutoff);
          }
        };

        recorder.start(CHUNK_TIMESLICE_MS);
        recorderRef.current = recorder;
      }

      if (analysisTimerRef.current) window.clearInterval(analysisTimerRef.current);
      analysisTimerRef.current = window.setInterval(() => {
        void analyzeFrame();
      }, DETECT_INTERVAL_MS);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to start live proctoring";
      setError(message);
      setVerificationState((prev) => (prev === "running" ? "failed" : prev));
      setVerificationMessage(message);
      setDetectorStatus("Verification failed");

      runningRef.current = false;
      setRunning(false);
      sessionIdRef.current = null;
      setSessionId(null);

      if (analysisTimerRef.current) {
        window.clearInterval(analysisTimerRef.current);
        analysisTimerRef.current = null;
      }

      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        recorderRef.current.stop();
      }
      recorderRef.current = null;

      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }

      if (activeSession) {
        try {
          await stopProctoringSession(activeSession);
        } catch {
          // no-op in demo mode
        }
      }

      clearOverlay();
    }
  }

  async function stopSession() {
    runningRef.current = false;
    setRunning(false);
    sessionGenerationRef.current += 1;

    try {
      if (analysisTimerRef.current) {
        window.clearInterval(analysisTimerRef.current);
        analysisTimerRef.current = null;
      }

      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        recorderRef.current.stop();
      }
      recorderRef.current = null;

      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }

      landmarkDetectorRef.current = null;
      faceDetectorRef.current = null;
      objectDetectorRef.current = null;
      analysisInFlightRef.current = false;
      previousMotionFrameRef.current = null;
      edgeScanPassRef.current = 0;
      edgeScanCanvasRef.current = null;
      gazeBaselineRef.current = null;
      faceVerificationProfileRef.current = null;
      gazeCalibrationSamplesRef.current = [];
      gazeSmoothingRef.current = {
        ready: false,
        yaw: 0,
        pitch: 0,
        horizontal: 0.5,
        vertical: 0.5,
        centerX: 0.5,
        centerY: 0.5
      };
      setVerificationState("idle");
      setVerificationProgress(0);
      setVerificationMessage("Face verification will run before proctoring starts.");
      setDetectorStatus("Model stopped");

      clearOverlay();

      const activeSessionId = sessionIdRef.current;
      sessionIdRef.current = null;
      setSessionId(null);

      if (activeSessionId) {
        try {
          await stopProctoringSession(activeSessionId);
        } catch (err) {
          const message = err instanceof Error ? err.message : "Failed to stop session";
          if (!message.toLowerCase().includes("session not found")) {
            throw err;
          }
          setDetectorStatus("Session was already closed on server");
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to stop session";
      setError(message);
    }
  }

  return (
    <section className="grid cols-2">
      <article className="card">
        <h3>Live Camera Feed</h3>
        <p className="muted">Status: {statusLabel}</p>

        <div style={{ position: "relative", width: "100%" }}>
          <video
            ref={videoRef}
            muted
            playsInline
            autoPlay
            style={{
              width: "100%",
              borderRadius: 12,
              border: "1px solid var(--line)",
              background: "#0f172a",
              display: "block"
            }}
          />
          <canvas
            ref={overlayCanvasRef}
            style={{
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
              pointerEvents: "none"
            }}
          />
          {verificationState === "running" ? (
            <div
              style={{
                position: "absolute",
                inset: 0,
                pointerEvents: "none",
                display: "flex",
                alignItems: "center",
                justifyContent: "center"
              }}
            >
              <div
                style={{
                  width: "58%",
                  height: "72%",
                  border: "2px dashed #22c55e",
                  borderRadius: 14,
                  boxShadow: "0 0 0 9999px rgba(2, 6, 23, 0.28)"
                }}
              />
            </div>
          ) : null}
        </div>

        <div style={{ display: "grid", gap: 8, marginTop: 12 }}>
          <label className="muted">
            Exam Title
            <input
              value={examTitle}
              onChange={(event) => setExamTitle(event.target.value)}
              disabled={running || verificationState === "running"}
              style={{ width: "100%", marginTop: 4 }}
            />
          </label>
          <label className="muted">
            Student Name
            <input
              value={studentName}
              onChange={(event) => setStudentName(event.target.value)}
              disabled={running || verificationState === "running"}
              style={{ width: "100%", marginTop: 4 }}
            />
          </label>
        </div>

        <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
          <button onClick={startSession} disabled={running || verificationState === "running"}>
            {verificationState === "running" ? "Verifying Face..." : "Start Exam Proctoring"}
          </button>
          <button onClick={stopSession} disabled={!running}>
            Stop Session
          </button>
          <button
            onClick={() => {
              void emitTaggedEvent({
                type: "multiple_faces",
                riskLevel: "high",
                confidence: 0.9,
                explanation: "Manual QA tag to validate end-to-end clip capture and review flow."
              });
            }}
            disabled={!running || taggingInFlight}
          >
            {taggingInFlight ? "Tagging..." : "Manual Tag Test"}
          </button>
        </div>

        <p className="muted" style={{ marginTop: 8 }}>
          Session: <code>{sessionId ?? "not created"}</code> | Tagged clips saved: {taggedClipCount}
        </p>
        <p className="muted">
          Verification: {verificationMessage}
          {verificationState === "running" ? ` (${verificationProgress}%)` : ""}
        </p>
        <p className="muted">Detector: {detectorStatus}</p>
        {error ? <p style={{ color: "#b91c1c" }}>{error}</p> : null}
      </article>

      <article className="card">
        <h3>Live Tagged Events</h3>
        <p className="muted">Only tagged snippets are saved. Full-session recording is not persisted.</p>
        {events.length === 0 ? (
          <p className="muted">No events yet. Start the session to begin monitoring.</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Type</th>
                <th>Risk</th>
                <th>Confidence</th>
                <th>Time</th>
                <th>Clip</th>
              </tr>
            </thead>
            <tbody>
              {events.map((event) => (
                <tr key={event.id}>
                  <td>{event.type}</td>
                  <td>
                    <span className={`badge ${event.riskLevel}`}>{event.riskLevel}</span>
                  </td>
                  <td>{Math.round(event.confidence * 100)}%</td>
                  <td>{new Date(event.timestamp).toLocaleTimeString()}</td>
                  <td>
                    {event.clipDataUrl ? (
                      <button onClick={() => setPreviewClip(event.clipDataUrl!)}>View Clip</button>
                    ) : (
                      <span className="muted">Pending</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {previewClip ? (
          <div style={{ marginTop: 12 }}>
            <h3>Tagged Clip Preview</h3>
            <video controls src={previewClip} style={{ width: "100%", borderRadius: 12 }} />
          </div>
        ) : null}
      </article>
    </section>
  );
}
