#!/usr/bin/env python3
"""Prepare train/val CSV manifests for gaze-away classification.

Input CSV should contain:
- image_path
- label (on_screen or away)
- split (train or val)
"""

from __future__ import annotations

import argparse
from pathlib import Path

import pandas as pd


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input-csv", required=True)
    parser.add_argument("--output-dir", default="services/ml-training/data")
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    df = pd.read_csv(args.input_csv)

    required = {"image_path", "label", "split"}
    missing = required - set(df.columns)
    if missing:
        raise ValueError(f"Missing required columns: {sorted(missing)}")

    allowed_labels = {"on_screen", "away"}
    if not set(df["label"].unique()).issubset(allowed_labels):
        raise ValueError("label must be one of: on_screen, away")

    out_dir = Path(args.output_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    train_df = df[df["split"] == "train"].copy()
    val_df = df[df["split"] == "val"].copy()

    train_path = out_dir / "gaze_train.csv"
    val_path = out_dir / "gaze_val.csv"

    train_df.to_csv(train_path, index=False)
    val_df.to_csv(val_path, index=False)

    print(f"Saved {len(train_df)} rows -> {train_path}")
    print(f"Saved {len(val_df)} rows -> {val_path}")


if __name__ == "__main__":
    main()
