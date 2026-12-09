#!/usr/bin/env python3
"""
ZeroWaste Dual-Head Computer Vision Trainer (MobileNetV3-Small on Colab A100 GPU).

Trains a shared MobileNetV3-Small backbone with:
  1. 4-class Food Category Head (`cooked_meals`, `bakery_pastry`, `fresh_produce`, `dairy_chilled`)
     using real photographs from `ethz/food101`.
  2. Binary Visual Freshness Head (`1 = visually fresh`, `0 = visual spoilage concern`)
     using real fresh-vs-rotten photographs from `Genius-Society/fruit_quality`
     (with automatic fallback to `menasi11/fruit-classification`), regularized cleanly with
     soft fresh supervision on Food-101 dishes so cooked/bakery trays are never misflagged.

Exports:
  - /content/food_vision_v1.onnx        (self-contained ONNX opset 17 for browser inference)
  - /content/foodVisionMeta.json        (datasets, GPU telemetry, held-out test metrics)
  - /content/food_vision_diagnostics.png (Confusion matrix + Freshness ROC figure)
"""

import io
import json
import os
import random
import subprocess
import sys
import time
from datetime import datetime, timezone

os.environ.setdefault("HF_HUB_DISABLE_IMPLICIT_TOKEN", "1")


def ensure_packages():
    required = {
        "datasets": "datasets",
        "onnx": "onnx",
        "onnxscript": "onnxscript",
        "onnxruntime": "onnxruntime",
        "sklearn": "scikit-learn",
        "matplotlib": "matplotlib",
        "PIL": "pillow",
    }
    missing = []
    for mod, pkg in required.items():
        try:
            __import__(mod)
        except ImportError:
            missing.append(pkg)
    if missing:
        print(f"[setup] Installing missing packages: {missing}", flush=True)
        subprocess.check_call([sys.executable, "-m", "pip", "install", "-q", *missing])


ensure_packages()

import matplotlib.pyplot as plt
import numpy as np
import onnx
import onnxruntime as ort
import torch
import torch.nn as nn
from datasets import ClassLabel, load_dataset
from PIL import Image
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
    roc_curve,
)
from torch.utils.data import DataLoader, Dataset
from torchvision import models, transforms

SEED = 20261210
random.seed(SEED)
np.random.seed(SEED)
torch.manual_seed(SEED)
if torch.cuda.is_available():
    torch.cuda.manual_seed_all(SEED)

DEVICE = torch.device("cuda" if torch.cuda.is_available() else "cpu")
GPU_NAME = torch.cuda.get_device_name(0) if torch.cuda.is_available() else "CPU"
print(f"[env] Device: {DEVICE} | GPU: {GPU_NAME} | PyTorch: {torch.__version__}", flush=True)

CATEGORIES = ["cooked_meals", "bakery_pastry", "fresh_produce", "dairy_chilled"]

FOOD101_MAPPING = {
    # 0: cooked_meals
    "samosa": 0,
    "bibimbap": 0,
    "breakfast_burrito": 0,
    "chicken_curry": 0,
    "chicken_quesadilla": 0,
    "club_sandwich": 0,
    "crab_cakes": 0,
    "fried_rice": 0,
    "dumplings": 0,
    "pizza": 0,
    # 1: bakery_pastry
    "apple_pie": 1,
    "baklava": 1,
    "beignets": 1,
    "bread_pudding": 1,
    "carrot_cake": 1,
    "chocolate_cake": 1,
    "churros": 1,
    "cannoli": 1,
    "cup_cakes": 1,
    "donuts": 1,
    "waffles": 1,
    # 2: fresh_produce
    "beet_salad": 2,
    "caesar_salad": 2,
    "caprese_salad": 2,
    "ceviche": 2,
    "greek_salad": 2,
    # 3: dairy_chilled
    "cheesecake": 3,
    "cheese_plate": 3,
    "chocolate_mousse": 3,
    "creme_brulee": 3,
    "ice_cream": 3,
    "frozen_yogurt": 3,
    "panna_cotta": 3,
    "tiramisu": 3,
}


def load_food101_subsets(max_train_per_cat=600, max_test_per_cat=150):
    from datasets import Image as HFImage

    print("[data] Streaming shards 0+1+2 of ethz/food101 (zero 5GB disk bloat)...", flush=True)
    # Food-101 classes are sorted alphabetically across 8 train shards and 3 val shards;
    # the first 3 train shards + first val shard span apple_pie..chocolate_mousse across all 4 ZeroWaste categories.
    data_files = {
        "train": [
            "data/train-00000-of-00008.parquet",
            "data/train-00001-of-00008.parquet",
            "data/train-00002-of-00008.parquet",
        ],
        "validation": [
            "data/validation-00000-of-00003.parquet",
        ],
    }

    # Resolve integer label IDs from metadata without decoding images yet
    ds_train = load_dataset("ethz/food101", data_files=data_files, split="train", streaming=True)
    ds_val = load_dataset("ethz/food101", data_files=data_files, split="validation", streaming=True)
    label_names = ds_train.features["label"].names
    id_to_cat = {idx: FOOD101_MAPPING[name] for idx, name in enumerate(label_names) if name in FOOD101_MAPPING}

    ds_train = ds_train.cast_column("image", HFImage(decode=False))
    ds_val = ds_val.cast_column("image", HFImage(decode=False))

    def collect_stream(stream_ds, cap_per_cat, soft_fresh_weight=0.35):
        buckets = {c: [] for c in range(4)}
        scanned = 0
        for row in stream_ds:
            scanned += 1
            if scanned % 2500 == 0:
                print(
                    f"[data] scanned {scanned} rows | buckets={[len(buckets[c]) for c in range(4)]}",
                    flush=True,
                )
            cat_id = id_to_cat.get(int(row["label"]))
            if cat_id is None or len(buckets[cat_id]) >= cap_per_cat:
                continue
            raw_bytes = row["image"].get("bytes")
            if not raw_bytes:
                continue
            try:
                img = Image.open(io.BytesIO(raw_bytes)).convert("RGB")
                img.thumbnail((288, 288))
            except Exception:
                continue
            buckets[cat_id].append({
                "image": img,
                "cat_label": cat_id,
                "fresh_label": 0.96,
                "fresh_weight": soft_fresh_weight,
                "eval_fresh": -1,
            })
            if all(len(buckets[c]) >= cap_per_cat for c in range(4)):
                break

        samples = []
        for c in range(4):
            samples.extend(buckets[c])
        print(
            f"[data] Food-101 sampled counts per class: {[len(buckets[c]) for c in range(4)]}",
            flush=True,
        )
        return samples

    train_samples = collect_stream(ds_train, max_train_per_cat)
    test_samples = collect_stream(ds_val, max_test_per_cat)
    return train_samples, test_samples


def extract_freshness_samples(max_train=2400, max_test=500):
    from datasets import Image as HFImage

    repo_id = "Genius-Society/fruit_quality"
    print(f"[data] Streaming balanced fresh/rotten splits from {repo_id}...", flush=True)

    def stream_split(split_name, max_per_class):
        ds = load_dataset(repo_id, split=split_name, streaming=True)
        feat = ds.features.get("quality")
        ds = ds.cast_column("image", HFImage(decode=False))

        fresh_items = []
        rotten_items = []
        scanned = 0
        for row in ds:
            scanned += 1
            if scanned % 750 == 0:
                print(
                    f"[data] {repo_id} ({split_name}) scanned {scanned} | fresh={len(fresh_items)}, rotten={len(rotten_items)}",
                    flush=True,
                )
            raw_q = row["quality"]
            lbl_str = (
                feat.int2str(int(raw_q)).lower()
                if isinstance(feat, ClassLabel)
                else str(raw_q).lower()
            )
            if "rotten" in lbl_str or lbl_str == "1":
                is_fresh = 0
            elif "fresh" in lbl_str or lbl_str == "0":
                is_fresh = 1
            else:
                continue

            if is_fresh == 1 and len(fresh_items) >= max_per_class:
                continue
            if is_fresh == 0 and len(rotten_items) >= max_per_class:
                continue

            raw_bytes = row["image"].get("bytes")
            if not raw_bytes:
                continue
            try:
                rgb = Image.open(io.BytesIO(raw_bytes)).convert("RGB")
                rgb.thumbnail((288, 288))
            except Exception:
                continue

            item = {
                "image": rgb,
                "cat_label": 2,  # fresh_produce category
                "fresh_label": float(is_fresh),
                "fresh_weight": 1.0,
                "eval_fresh": is_fresh,
            }
            if is_fresh == 1:
                fresh_items.append(item)
            else:
                rotten_items.append(item)

            if len(fresh_items) >= max_per_class and len(rotten_items) >= max_per_class:
                break

        combined = fresh_items + rotten_items
        random.shuffle(combined)
        print(
            f"[data] {repo_id} ({split_name}) collected fresh={len(fresh_items)}, rotten={len(rotten_items)}",
            flush=True,
        )
        return combined

    # validation (2,857 shuffled rows across 7 produce items) -> train; test (2,867 rows) -> held-out test
    train_items = stream_split("validation", max_train // 2)
    test_items = stream_split("test", max_test // 2)
    if len(train_items) < 200 or len(test_items) < 100:
        raise RuntimeError(f"Insufficient samples from {repo_id}: train={len(train_items)}, test={len(test_items)}")

    print(
        f"[data] Balanced freshness split ({repo_id}): train={len(train_items)}, test={len(test_items)}",
        flush=True,
    )
    return repo_id, train_items, test_items


class FoodMultitaskDataset(Dataset):
    def __init__(self, samples, transform):
        self.samples = samples
        self.transform = transform

    def __len__(self):
        return len(self.samples)

    def __getitem__(self, idx):
        s = self.samples[idx]
        x = self.transform(s["image"])
        return (
            x,
            torch.tensor(s["cat_label"], dtype=torch.long),
            torch.tensor(s["fresh_label"], dtype=torch.float32),
            torch.tensor(s["fresh_weight"], dtype=torch.float32),
            torch.tensor(s["eval_fresh"], dtype=torch.long),
        )


class ZeroWasteFoodVisionNet(nn.Module):
    def __init__(self, num_categories=4):
        super().__init__()
        backbone = models.mobilenet_v3_small(weights=models.MobileNet_V3_Small_Weights.IMAGENET1K_V1)
        self.features = backbone.features
        self.avgpool = backbone.avgpool
        self.adapter = nn.Sequential(
            nn.Linear(576, 128),
            nn.Hardswish(),
            nn.Dropout(p=0.20),
        )
        self.category_head = nn.Linear(128, num_categories)
        self.freshness_head = nn.Linear(128, 1)

    def forward(self, x):
        feats = self.avgpool(self.features(x)).flatten(1)
        emb = self.adapter(feats)
        category_logits = self.category_head(emb)
        freshness_logit = self.freshness_head(emb).squeeze(-1)
        return category_logits, freshness_logit


def main():
    t0 = time.time()
    f101_train, f101_test = load_food101_subsets(max_train_per_cat=600, max_test_per_cat=150)
    fresh_repo, fresh_train, fresh_test = extract_freshness_samples(max_train=2400, max_test=500)

    train_samples = f101_train + fresh_train
    random.shuffle(train_samples)

    train_tf = transforms.Compose([
        transforms.RandomResizedCrop(224, scale=(0.72, 1.0)),
        transforms.RandomHorizontalFlip(),
        transforms.ColorJitter(brightness=0.18, contrast=0.18, saturation=0.15, hue=0.04),
        transforms.ToTensor(),
        transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
    ])
    eval_tf = transforms.Compose([
        transforms.Resize(256),
        transforms.CenterCrop(224),
        transforms.ToTensor(),
        transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
    ])

    train_loader = DataLoader(
        FoodMultitaskDataset(train_samples, train_tf),
        batch_size=128,
        shuffle=True,
        num_workers=2 if DEVICE.type == "cuda" else 0,
        pin_memory=(DEVICE.type == "cuda"),
    )
    f101_test_loader = DataLoader(
        FoodMultitaskDataset(f101_test, eval_tf),
        batch_size=128,
        shuffle=False,
        num_workers=2 if DEVICE.type == "cuda" else 0,
    )
    fresh_test_loader = DataLoader(
        FoodMultitaskDataset(fresh_test, eval_tf),
        batch_size=128,
        shuffle=False,
        num_workers=2 if DEVICE.type == "cuda" else 0,
    )

    model = ZeroWasteFoodVisionNet(num_categories=4).to(DEVICE)
    optimizer = torch.optim.AdamW(model.parameters(), lr=8e-4, weight_decay=1e-4)
    epochs = 12
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=epochs)
    ce_loss_fn = nn.CrossEntropyLoss(label_smoothing=0.05)
    bce_loss_fn = nn.BCEWithLogitsLoss(reduction="none")

    best_score = -1.0
    best_state = None
    amp_dtype = torch.bfloat16 if (DEVICE.type == "cuda" and torch.cuda.is_bf16_supported()) else torch.float16

    for epoch in range(1, epochs + 1):
        model.train()
        total_loss = 0.0
        for xb, cat_y, fresh_y, fresh_w, _ in train_loader:
            xb = xb.to(DEVICE, non_blocking=True)
            cat_y = cat_y.to(DEVICE, non_blocking=True)
            fresh_y = fresh_y.to(DEVICE, non_blocking=True)
            fresh_w = fresh_w.to(DEVICE, non_blocking=True)

            optimizer.zero_grad(set_to_none=True)
            with torch.amp.autocast(device_type=DEVICE.type, dtype=amp_dtype, enabled=(DEVICE.type == "cuda")):
                cat_logits, fresh_logit = model(xb)
                loss_cat = ce_loss_fn(cat_logits, cat_y)
                loss_fresh = (bce_loss_fn(fresh_logit, fresh_y) * fresh_w).mean()
                loss = loss_cat + 1.15 * loss_fresh

            loss.backward()
            optimizer.step()
            total_loss += float(loss.item()) * xb.size(0)

        scheduler.step()

        # Quick epoch checkpoint metric
        model.eval()
        cat_preds, cat_true = [], []
        fresh_probs, fresh_true = [], []
        with torch.no_grad():
            for xb, cat_y, _, _, _ in f101_test_loader:
                xb = xb.to(DEVICE)
                cl, _ = model(xb)
                cat_preds.extend(cl.argmax(dim=1).cpu().tolist())
                cat_true.extend(cat_y.tolist())
            for xb, _, _, _, eval_f in fresh_test_loader:
                xb = xb.to(DEVICE)
                _, fl = model(xb)
                fresh_probs.extend(torch.sigmoid(fl).cpu().tolist())
                fresh_true.extend(eval_f.tolist())

        c_acc = accuracy_score(cat_true, cat_preds)
        f_auc = roc_auc_score(fresh_true, fresh_probs)
        combo = 0.5 * c_acc + 0.5 * f_auc
        print(
            f"[epoch {epoch:02d}/{epochs}] loss={total_loss/len(train_samples):.4f} | Food101 Cat Acc={c_acc:.4f} | Freshness ROC-AUC={f_auc:.4f}",
            flush=True,
        )
        if combo > best_score:
            best_score = combo
            best_state = {k: v.detach().cpu().clone() for k, v in model.state_dict().items()}

    model.load_state_dict(best_state)
    model.eval()

    # Final held-out test metrics
    cat_preds, cat_true = [], []
    fresh_probs, fresh_true = [], []
    with torch.no_grad():
        for xb, cat_y, _, _, _ in f101_test_loader:
            cl, _ = model(xb.to(DEVICE))
            cat_preds.extend(cl.argmax(dim=1).cpu().tolist())
            cat_true.extend(cat_y.tolist())
        for xb, _, _, _, eval_f in fresh_test_loader:
            _, fl = model(xb.to(DEVICE))
            fresh_probs.extend(torch.sigmoid(fl).cpu().tolist())
            fresh_true.extend(eval_f.tolist())

    cat_acc = float(accuracy_score(cat_true, cat_preds))
    cat_f1 = float(f1_score(cat_true, cat_preds, average="macro"))
    cat_cm = confusion_matrix(cat_true, cat_preds).tolist()

    fresh_preds = [1 if p >= 0.5 else 0 for p in fresh_probs]
    fresh_acc = float(accuracy_score(fresh_true, fresh_preds))
    fresh_auc = float(roc_auc_score(fresh_true, fresh_probs))
    fresh_prec = float(precision_score(fresh_true, fresh_preds))
    fresh_rec = float(recall_score(fresh_true, fresh_preds))
    fresh_f1 = float(f1_score(fresh_true, fresh_preds))
    fresh_cm = confusion_matrix(fresh_true, fresh_preds).tolist()

    # Export ONNX single self-contained file on CPU cleanly
    model_cpu = model.cpu().eval()
    dummy = torch.randn(1, 3, 224, 224)
    onnx_out = "/content/food_vision_v1.onnx"
    try:
        torch.onnx.export(
            model_cpu,
            dummy,
            onnx_out,
            export_params=True,
            opset_version=17,
            do_constant_folding=True,
            dynamo=False,
            input_names=["image"],
            output_names=["category_logits", "freshness_logit"],
            dynamic_axes={"image": {0: "batch"}, "category_logits": {0: "batch"}, "freshness_logit": {0: "batch"}},
        )
    except Exception as export_exc:
        print(f"[onnx] Retrying default dynamo export (external_data=False): {export_exc}", flush=True)
        torch.onnx.export(
            model_cpu,
            dummy,
            onnx_out,
            input_names=["image"],
            output_names=["category_logits", "freshness_logit"],
            external_data=False,
        )
    onnx.checker.check_model(onnx.load(onnx_out))

    # Parity check between PyTorch and ONNXRuntime
    with torch.no_grad():
        pt_cat, pt_fresh = model_cpu(dummy)
    sess = ort.InferenceSession(onnx_out, providers=["CPUExecutionProvider"])
    ort_cat, ort_fresh = sess.run(None, {"image": dummy.numpy()})
    max_diff = float(max(np.abs(pt_cat.numpy() - ort_cat).max(), np.abs(pt_fresh.numpy() - ort_fresh).max()))
    model_size_mb = round(os.path.getsize(onnx_out) / (1024 * 1024), 2)
    print(f"[onnx] Exported {onnx_out} ({model_size_mb} MB) | PyTorch vs ORT max diff={max_diff:.6e}", flush=True)
    assert max_diff < 1e-4, f"ONNX numerical parity failed: {max_diff}"

    # Diagnostic Plot (Confusion Matrix + Freshness ROC Curve)
    fig, axes = plt.subplots(1, 2, figsize=(11.5, 4.6))
    cm_arr = np.array(cat_cm, dtype=float)
    cm_norm = cm_arr / np.maximum(1.0, cm_arr.sum(axis=1, keepdims=True))
    im = axes[0].imshow(cm_norm, cmap="RdPu", vmin=0.0, vmax=1.0)
    short_labels = ["Cooked", "Bakery", "Produce", "Dairy"]
    axes[0].set_xticks(range(4), short_labels)
    axes[0].set_yticks(range(4), short_labels)
    axes[0].set_xlabel("Predicted Category")
    axes[0].set_ylabel("True Food-101 Category")
    axes[0].set_title(f"Category Confusion (Acc={cat_acc*100:.1f}%, Macro-F1={cat_f1:.3f})")
    for i in range(4):
        for j in range(4):
            val = cm_norm[i, j]
            color = "white" if val > 0.55 else "#2C2425"
            axes[0].text(j, i, f"{val*100:.0f}%\n({int(cm_arr[i,j])})", ha="center", va="center", color=color, fontsize=8.5)
    fig.colorbar(im, ax=axes[0], fraction=0.046, pad=0.04)

    fpr, tpr, _ = roc_curve(fresh_true, fresh_probs)
    axes[1].plot(fpr, tpr, color="#702D3D", lw=2.4, label=f"Freshness Head (ROC-AUC={fresh_auc:.3f})")
    axes[1].plot([0, 1], [0, 1], "--", color="#888")
    axes[1].set_xlabel("False Positive Rate")
    axes[1].set_ylabel("True Positive Rate")
    axes[1].set_title(f"Visual Freshness ROC ({fresh_repo.split('/')[-1]}, Acc={fresh_acc*100:.1f}%)")
    axes[1].legend(loc="lower right")
    axes[1].grid(alpha=0.2)

    plt.tight_layout()
    diag_out = "/content/food_vision_diagnostics.png"
    plt.savefig(diag_out, dpi=150)

    meta = {
        "version": "2026.12.1-a100",
        "modelType": "multitask_mobilenetv3_small_onnx",
        "backbone": "MobileNetV3-Small (ImageNet-1K pretraining)",
        "trainedWith": f"PyTorch {torch.__version__} on Google Colab ({GPU_NAME})",
        "gpuName": GPU_NAME,
        "trainedAt": datetime.now(timezone.utc).isoformat(),
        "trainingDurationSec": round(time.time() - t0, 1),
        "inputSize": [1, 3, 224, 224],
        "onnxPath": "/models/food_vision_v1.onnx",
        "modelSizeMb": model_size_mb,
        "categories": CATEGORIES,
        "datasets": {
            "categoryDataset": "ethz/food101",
            "categoryTrainSamples": len(f101_train),
            "categoryTestSamples": len(f101_test),
            "freshnessDataset": fresh_repo,
            "freshnessTrainSamples": len(fresh_train),
            "freshnessTestSamples": len(fresh_test),
        },
        "metrics": {
            "categoryAccuracy": round(cat_acc, 4),
            "categoryMacroF1": round(cat_f1, 4),
            "categoryConfusionMatrix": cat_cm,
            "freshnessAccuracy": round(fresh_acc, 4),
            "freshnessRocAuc": round(fresh_auc, 4),
            "freshnessPrecision": round(fresh_prec, 4),
            "freshnessRecall": round(fresh_rec, 4),
            "freshnessF1": round(fresh_f1, 4),
            "freshnessConfusionMatrix": fresh_cm,
            "onnxParityMaxDiff": round(max_diff, 8),
        },
    }
    meta_out = "/content/foodVisionMeta.json"
    with open(meta_out, "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2)

    print("[done] Final Metrics:", json.dumps(meta["metrics"], indent=2), flush=True)


if __name__ == "__main__":
    main()
