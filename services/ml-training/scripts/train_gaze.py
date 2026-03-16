#!/usr/bin/env python3
"""Train a gaze-away classifier from CSV manifests.

Manifest schema:
- image_path
- label (on_screen / away)
"""

from __future__ import annotations

import argparse
from pathlib import Path
from typing import Any

import albumentations as A
import cv2
import numpy as np
import pandas as pd
import timm
import torch
import torch.nn as nn
import torch.optim as optim
import yaml
from albumentations.pytorch import ToTensorV2
from sklearn.metrics import classification_report
from torch.utils.data import DataLoader, Dataset

LABEL_TO_ID = {"on_screen": 0, "away": 1}
ID_TO_LABEL = {v: k for k, v in LABEL_TO_ID.items()}


class GazeDataset(Dataset):
    def __init__(self, csv_path: str, image_size: int, train: bool) -> None:
        self.df = pd.read_csv(csv_path)
        self.train = train
        self.transform = A.Compose(
            [
                A.Resize(image_size, image_size),
                A.HorizontalFlip(p=0.5 if train else 0.0),
                A.RandomBrightnessContrast(p=0.2 if train else 0.0),
                A.Normalize(),
                ToTensorV2(),
            ]
        )

    def __len__(self) -> int:
        return len(self.df)

    def __getitem__(self, idx: int):
        row = self.df.iloc[idx]
        image_path = str(row["image_path"])
        label = str(row["label"])

        if label not in LABEL_TO_ID:
            raise ValueError(f"Invalid label '{label}' in {image_path}")

        image = cv2.imread(image_path)
        if image is None:
            raise FileNotFoundError(f"Failed to read image: {image_path}")

        image = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
        tensor = self.transform(image=image)["image"]
        target = torch.tensor(LABEL_TO_ID[label], dtype=torch.long)
        return tensor, target


def load_config(path: str) -> dict[str, Any]:
    with open(path, "r", encoding="utf-8") as f:
        return yaml.safe_load(f)


def evaluate(model: nn.Module, loader: DataLoader, device: torch.device) -> float:
    model.eval()
    all_preds: list[int] = []
    all_targets: list[int] = []

    with torch.no_grad():
        for x, y in loader:
            x = x.to(device)
            y = y.to(device)
            logits = model(x)
            preds = torch.argmax(logits, dim=1)
            all_preds.extend(preds.cpu().tolist())
            all_targets.extend(y.cpu().tolist())

    report = classification_report(all_targets, all_preds, target_names=["on_screen", "away"], digits=4)
    print(report)

    acc = float(np.mean(np.array(all_preds) == np.array(all_targets)))
    return acc


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", default="services/ml-training/configs/gaze_training.yaml")
    args = parser.parse_args()

    cfg = load_config(args.config)

    torch.manual_seed(int(cfg.get("seed", 42)))

    train_ds = GazeDataset(cfg["train_manifest"], int(cfg["image_size"]), train=True)
    val_ds = GazeDataset(cfg["val_manifest"], int(cfg["image_size"]), train=False)

    train_loader = DataLoader(
        train_ds,
        batch_size=int(cfg["batch_size"]),
        shuffle=True,
        num_workers=int(cfg.get("num_workers", 4)),
        pin_memory=True,
    )
    val_loader = DataLoader(
        val_ds,
        batch_size=int(cfg["batch_size"]),
        shuffle=False,
        num_workers=int(cfg.get("num_workers", 4)),
        pin_memory=True,
    )

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")

    model = timm.create_model(cfg.get("backbone", "resnet18"), pretrained=True, num_classes=2)
    model.to(device)

    criterion = nn.CrossEntropyLoss()
    optimizer = optim.AdamW(model.parameters(), lr=float(cfg["learning_rate"]))

    output_dir = Path(cfg["output_dir"])
    output_dir.mkdir(parents=True, exist_ok=True)

    best_acc = 0.0

    for epoch in range(int(cfg["epochs"])):
        model.train()
        running_loss = 0.0

        for x, y in train_loader:
            x = x.to(device)
            y = y.to(device)

            optimizer.zero_grad(set_to_none=True)
            logits = model(x)
            loss = criterion(logits, y)
            loss.backward()
            optimizer.step()

            running_loss += float(loss.item())

        avg_loss = running_loss / max(1, len(train_loader))
        print(f"Epoch {epoch + 1}: train_loss={avg_loss:.4f}")

        val_acc = evaluate(model, val_loader, device)
        print(f"Epoch {epoch + 1}: val_acc={val_acc:.4f}")

        if val_acc > best_acc:
            best_acc = val_acc
            ckpt_path = output_dir / "best_gaze_model.pt"
            torch.save(model.state_dict(), ckpt_path)
            print(f"Saved checkpoint -> {ckpt_path}")

    print(f"Training complete. Best val_acc={best_acc:.4f}")


if __name__ == "__main__":
    main()
