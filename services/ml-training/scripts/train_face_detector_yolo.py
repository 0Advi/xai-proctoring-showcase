#!/usr/bin/env python3
"""Fine-tune a face detector (single class: face) using YOLO.

Expected dataset config follows YOLO format.
"""

from __future__ import annotations

import argparse
from pathlib import Path
from typing import Any

import yaml
from ultralytics import YOLO


def load_config(path: str) -> dict[str, Any]:
    with open(path, "r", encoding="utf-8") as f:
        return yaml.safe_load(f)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", default="services/ml-training/configs/face_detection_finetune.yaml")
    args = parser.parse_args()

    cfg = load_config(args.config)

    output_dir = Path(cfg.get("output_dir", "services/ml-training/models/multiface"))
    output_dir.mkdir(parents=True, exist_ok=True)

    model = YOLO(cfg.get("base_model", "yolo11n.pt"))
    model.train(
        data=cfg["dataset_yaml"],
        imgsz=int(cfg.get("img_size", 640)),
        epochs=int(cfg.get("epochs", 50)),
        batch=int(cfg.get("batch", 16)),
        device=cfg.get("device", "cpu"),
        project=str(output_dir),
        name="train",
        exist_ok=True,
    )

    print("Face detector fine-tuning complete")


if __name__ == "__main__":
    main()
