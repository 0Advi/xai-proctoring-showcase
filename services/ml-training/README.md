# ML Training Pipeline (Gaze + Multi-Face + Device Detection)

This folder contains training scripts and configs to build stronger proctoring models.

## Targets

1. `gaze_away` classifier
- Binary model: `on_screen` vs `away`
- Input: cropped face images or full-frame face-centered images

2. `face` detector fine-tune
- One-class detector (`face`) on classroom/exam domain data
- Multi-face tag is triggered from counting detected faces with quality thresholds

3. `forbidden_object` detector fine-tune
- Detect phone and foreign objects in exam frame
- Suggested classes: `cell_phone`, `book`, `laptop`, `remote`, `tablet`

## Recommended Datasets

- Gaze estimation / attention:
  - Gaze360
  - ETH-XGaze
  - MPIIFaceGaze
  - RT-GENE (optional domain adaptation)
- Face detection:
  - WIDER FACE
  - UFDD (for robustness under blur/occlusion)
- Forbidden objects:
  - COCO (subset classes for device/object categories)
  - Open Images V7 (phone/laptop/book)
  - Roboflow proctoring/phone datasets (if licensed for your use)

## Public Model Repos (Reference Baselines)

- Gaze estimation (official): `https://github.com/Ahmednull/L2CS-Net`
- MediaPipe real-time landmarks and face tasks: `https://github.com/google-ai-edge/mediapipe`
- YOLO object detection training/inference: `https://github.com/ultralytics/ultralytics`
- Video action backbones for advanced behavior modeling: `https://github.com/facebookresearch/pytorchvideo`

## Setup

```bash
cd /path/to/xai-proctoring-showcase
python3 -m venv .venv
source .venv/bin/activate
pip install -r services/ml-training/requirements.txt
```

## 1) Prepare Gaze Manifests

Build a CSV with columns:
- `image_path`
- `label` (`on_screen` or `away`)
- `split` (`train` or `val`)

Then run:

```bash
python services/ml-training/scripts/prepare_gaze_manifest.py \
  --input-csv /absolute/path/to/gaze_labels.csv \
  --output-dir services/ml-training/data
```

## 2) Train Gaze Classifier

```bash
python services/ml-training/scripts/train_gaze.py \
  --config services/ml-training/configs/gaze_training.yaml
```

Output checkpoint:
- `services/ml-training/models/gaze/best_gaze_model.pt`

## 3) Fine-Tune Face Detector

Create YOLO-format dataset yaml at:
- `services/ml-training/data/widerface_dataset.yaml`

Then run:

```bash
python services/ml-training/scripts/train_face_detector_yolo.py \
  --config services/ml-training/configs/face_detection_finetune.yaml
```

Output artifacts:
- `services/ml-training/models/multiface/train/`

## 4) Fine-Tune Forbidden Object Detector

Create YOLO-format dataset yaml at:
- `services/ml-training/data/forbidden_objects.yaml`

Then run:

```bash
python services/ml-training/scripts/train_forbidden_object_detector.py \
  --config services/ml-training/configs/forbidden_object_detector.yaml
```

Output artifacts:
- `services/ml-training/models/forbidden-objects/train/`

## Integration Notes

- Deploy the trained models in a Python inference service (FastAPI/Triton/TorchServe).
- Emit model outputs as events to `/api/proctoring/:sessionId/event` with evidence clips (`gaze_away`, `multiple_faces`, `phone_detected`).
- Keep browser-side model as fallback only; production scoring should use server-side models.
