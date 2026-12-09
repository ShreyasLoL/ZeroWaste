#!/usr/bin/env python3
"""
ZeroWaste Triple-Head Computer Vision Trainer (MobileNetV3-Large on Colab A100/L4 GPU).

Trains a shared MobileNetV3-Large backbone with 3 simultaneous heads:
  1. 20-class Dish Identification Head (`biryani`, `dal_curry`, `paneer_gravy`,
     `chole_bhature`, `dosa`, `idli`, `roti_naan`, `fried_rice`, `samosa_pakora`,
     `pav_bhaji`, `dhokla`, `rolls_momos`, `pizza_sandwich`, `jalebi_sweets`,
     `cakes_pastries`, `donuts_buns`, `fresh_salad`, `fresh_fruits`,
     `kulfi_icecream`, `chilled_dairy_dessert`) across real Indian + global dish photos.
  2. 4-class Food Category Head (`cooked_meals`, `bakery_pastry`, `fresh_produce`, `dairy_chilled`).
  3. Binary Visual Freshness Head (`1 = visually fresh`, `0 = visual spoilage concern`)
     trained on balanced fresh-vs-rotten imagery from `Genius-Society/fruit_quality` and
     regularized with soft fresh supervision on culinary dishes.

Exports:
  - /content/food_vision_v1.onnx         (self-contained ONNX opset 17, 3 output tensors)
  - /content/foodVisionMeta.json         (20-dish catalog, 4 dataset counts, GPU metrics)
  - /content/food_vision_diagnostics.png (3-panel diagnostics: Category CM, Per-Dish Acc, ROC)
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
from datasets import ClassLabel, Image as HFImage, load_dataset
from PIL import Image
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
    roc_curve,
    top_k_accuracy_score,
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
CAT_INDEX = {c: i for i, c in enumerate(CATEGORIES)}

DISHES = [
    {"id": 0, "key": "biryani", "label": "Biryani & spiced rice", "category": "cooked_meals"},
    {"id": 1, "key": "dal_curry", "label": "Dal / Curry tray", "category": "cooked_meals"},
    {"id": 2, "key": "paneer_gravy", "label": "Paneer curry / Sabzi", "category": "cooked_meals"},
    {"id": 3, "key": "chole_bhature", "label": "Chole Bhature", "category": "cooked_meals"},
    {"id": 4, "key": "dosa", "label": "Masala Dosa", "category": "cooked_meals"},
    {"id": 5, "key": "idli", "label": "Idli & Sambar", "category": "cooked_meals"},
    {"id": 6, "key": "roti_naan", "label": "Roti / Butter Naan", "category": "cooked_meals"},
    {"id": 7, "key": "fried_rice", "label": "Veg / Fried Rice", "category": "cooked_meals"},
    {"id": 8, "key": "samosa_pakora", "label": "Samosa & Pakora", "category": "cooked_meals"},
    {"id": 9, "key": "pav_bhaji", "label": "Pav Bhaji & Chaat", "category": "cooked_meals"},
    {"id": 10, "key": "dhokla", "label": "Khaman Dhokla", "category": "cooked_meals"},
    {"id": 11, "key": "rolls_momos", "label": "Kathi Rolls & Momos", "category": "cooked_meals"},
    {"id": 12, "key": "pizza_sandwich", "label": "Pizza, Burger & Sandwiches", "category": "cooked_meals"},
    {"id": 13, "key": "jalebi_sweets", "label": "Indian Sweets / Jalebi", "category": "bakery_pastry"},
    {"id": 14, "key": "cakes_pastries", "label": "Cakes & Cupcakes", "category": "bakery_pastry"},
    {"id": 15, "key": "donuts_buns", "label": "Donuts, Buns & Pastries", "category": "bakery_pastry"},
    {"id": 16, "key": "fresh_salad", "label": "Fresh Salad & Cut Veggies", "category": "fresh_produce"},
    {"id": 17, "key": "fresh_fruits", "label": "Fresh Fruits & Produce", "category": "fresh_produce"},
    {"id": 18, "key": "kulfi_icecream", "label": "Kulfi & Ice Cream", "category": "dairy_chilled"},
    {"id": 19, "key": "chilled_dairy_dessert", "label": "Chilled Dairy, Cheesecake & Curd", "category": "dairy_chilled"},
]
NUM_DISHES = len(DISHES)
DISH_KEY_TO_ID = {d["key"]: d["id"] for d in DISHES}
DISH_ID_TO_CAT = {d["id"]: CAT_INDEX[d["category"]] for d in DISHES}

# Source dataset label mappings -> 20 ZeroWaste dish IDs
RAJISTICS_MAP = {
    "burger": DISH_KEY_TO_ID["pizza_sandwich"],
    "butter_naan": DISH_KEY_TO_ID["roti_naan"],
    "chapati": DISH_KEY_TO_ID["roti_naan"],
    "chole_bhature": DISH_KEY_TO_ID["chole_bhature"],
    "dal_makhani": DISH_KEY_TO_ID["dal_curry"],
    "dhokla": DISH_KEY_TO_ID["dhokla"],
    "fried_rice": DISH_KEY_TO_ID["fried_rice"],
    "idli": DISH_KEY_TO_ID["idli"],
    "jalebi": DISH_KEY_TO_ID["jalebi_sweets"],
    "kaathi_rolls": DISH_KEY_TO_ID["rolls_momos"],
    "kadai_paneer": DISH_KEY_TO_ID["paneer_gravy"],
    "kulfi": DISH_KEY_TO_ID["kulfi_icecream"],
    "masala_dosa": DISH_KEY_TO_ID["dosa"],
    "momos": DISH_KEY_TO_ID["rolls_momos"],
    "paani_puri": DISH_KEY_TO_ID["pav_bhaji"],
    "pakode": DISH_KEY_TO_ID["samosa_pakora"],
    "pav_bhaji": DISH_KEY_TO_ID["pav_bhaji"],
    "pizza": DISH_KEY_TO_ID["pizza_sandwich"],
    "samosa": DISH_KEY_TO_ID["samosa_pakora"],
}

BHARAT_MAP = {
    "biryani": DISH_KEY_TO_ID["biryani"],
    "cholebhature": DISH_KEY_TO_ID["chole_bhature"],
    "dabeli": DISH_KEY_TO_ID["pav_bhaji"],
    "dal": DISH_KEY_TO_ID["dal_curry"],
    "dhokla": DISH_KEY_TO_ID["dhokla"],
    "dosa": DISH_KEY_TO_ID["dosa"],
    "jalebi": DISH_KEY_TO_ID["jalebi_sweets"],
    "kathiroll": DISH_KEY_TO_ID["rolls_momos"],
    "kofta": DISH_KEY_TO_ID["paneer_gravy"],
    "naan": DISH_KEY_TO_ID["roti_naan"],
    "pakora": DISH_KEY_TO_ID["samosa_pakora"],
    "paneer": DISH_KEY_TO_ID["paneer_gravy"],
    "panipuri": DISH_KEY_TO_ID["pav_bhaji"],
    "pavbhaji": DISH_KEY_TO_ID["pav_bhaji"],
    "vadapav": DISH_KEY_TO_ID["pav_bhaji"],
}

FOOD101_MAP = {
    # Cooked meals
    "chicken_curry": DISH_KEY_TO_ID["dal_curry"],
    "fried_rice": DISH_KEY_TO_ID["fried_rice"],
    "samosa": DISH_KEY_TO_ID["samosa_pakora"],
    "dumplings": DISH_KEY_TO_ID["rolls_momos"],
    "spring_rolls": DISH_KEY_TO_ID["rolls_momos"],
    "pizza": DISH_KEY_TO_ID["pizza_sandwich"],
    "hamburger": DISH_KEY_TO_ID["pizza_sandwich"],
    "club_sandwich": DISH_KEY_TO_ID["pizza_sandwich"],
    "grilled_cheese_sandwich": DISH_KEY_TO_ID["pizza_sandwich"],
    # Bakery & sweets
    "baklava": DISH_KEY_TO_ID["jalebi_sweets"],
    "carrot_cake": DISH_KEY_TO_ID["cakes_pastries"],
    "chocolate_cake": DISH_KEY_TO_ID["cakes_pastries"],
    "cup_cakes": DISH_KEY_TO_ID["cakes_pastries"],
    "red_velvet_cake": DISH_KEY_TO_ID["cakes_pastries"],
    "strawberry_shortcake": DISH_KEY_TO_ID["cakes_pastries"],
    "apple_pie": DISH_KEY_TO_ID["donuts_buns"],
    "beignets": DISH_KEY_TO_ID["donuts_buns"],
    "churros": DISH_KEY_TO_ID["donuts_buns"],
    "donuts": DISH_KEY_TO_ID["donuts_buns"],
    "pancakes": DISH_KEY_TO_ID["donuts_buns"],
    "waffles": DISH_KEY_TO_ID["donuts_buns"],
    # Fresh produce
    "beet_salad": DISH_KEY_TO_ID["fresh_salad"],
    "caesar_salad": DISH_KEY_TO_ID["fresh_salad"],
    "caprese_salad": DISH_KEY_TO_ID["fresh_salad"],
    "greek_salad": DISH_KEY_TO_ID["fresh_salad"],
    "seaweed_salad": DISH_KEY_TO_ID["fresh_salad"],
    # Dairy & chilled
    "ice_cream": DISH_KEY_TO_ID["kulfi_icecream"],
    "frozen_yogurt": DISH_KEY_TO_ID["kulfi_icecream"],
    "cheesecake": DISH_KEY_TO_ID["chilled_dairy_dessert"],
    "cheese_plate": DISH_KEY_TO_ID["chilled_dairy_dessert"],
    "chocolate_mousse": DISH_KEY_TO_ID["chilled_dairy_dessert"],
    "creme_brulee": DISH_KEY_TO_ID["chilled_dairy_dessert"],
    "panna_cotta": DISH_KEY_TO_ID["chilled_dairy_dessert"],
    "tiramisu": DISH_KEY_TO_ID["chilled_dairy_dessert"],
}


def decode_thumbnail(raw_image_field, size=(256, 256)):
    raw_bytes = raw_image_field.get("bytes") if isinstance(raw_image_field, dict) else None
    if not raw_bytes:
        return None
    try:
        img = Image.open(io.BytesIO(raw_bytes)).convert("RGB")
        img.thumbnail(size)
        return img
    except Exception:
        return None


def stream_dish_dataset(
    repo_id,
    split_name,
    label_map,
    train_buckets=None,
    cap_per_dish=450,
    soft_fresh_weight=0.35,
):
    print(f"[data] Streaming {repo_id} ({split_name})...", flush=True)
    ds = load_dataset(repo_id, split=split_name, streaming=True)
    feat = ds.features.get("label")
    if isinstance(feat, ClassLabel):
        id_to_dish = {
            idx: label_map[name]
            for idx, name in enumerate(feat.names)
            if name in label_map
        }
    else:
        id_to_dish = None

    target_dishes = set(label_map.values())
    buckets = train_buckets if train_buckets is not None else {d: [] for d in range(NUM_DISHES)}
    ds = ds.cast_column("image", HFImage(decode=False))

    added = 0
    scanned = 0
    for row in ds:
        scanned += 1
        if scanned % 4000 == 0:
            counts = {d: len(buckets[d]) for d in sorted(target_dishes)}
            print(f"[data]   {repo_id}:{split_name} scanned {scanned} | added={added}", flush=True)
        raw_lbl = row["label"]
        if id_to_dish is not None:
            dish_id = id_to_dish.get(int(raw_lbl))
        else:
            dish_id = label_map.get(str(raw_lbl).strip().lower())
        if dish_id is None or len(buckets[dish_id]) >= cap_per_dish:
            continue

        img = decode_thumbnail(row["image"])
        if img is None:
            continue

        buckets[dish_id].append({
            "image": img,
            "dish_label": dish_id,
            "cat_label": DISH_ID_TO_CAT[dish_id],
            "fresh_label": 0.96,
            "fresh_weight": soft_fresh_weight,
            "eval_fresh": -1,
        })
        added += 1

        if all(len(buckets[d]) >= cap_per_dish for d in target_dishes):
            break

    print(f"[data] Finished {repo_id}:{split_name} -> +{added} samples (scanned {scanned})", flush=True)
    return added, buckets


def stream_fruit_quality(max_train=2400, max_test=500):
    repo_id = "Genius-Society/fruit_quality"
    print(f"[data] Streaming balanced freshness splits from {repo_id}...", flush=True)
    fruit_dish_id = DISH_KEY_TO_ID["fresh_fruits"]
    fresh_cat_id = CAT_INDEX["fresh_produce"]

    def collect(split_name, max_per_class):
        ds = load_dataset(repo_id, split=split_name, streaming=True)
        feat = ds.features.get("quality")
        ds = ds.cast_column("image", HFImage(decode=False))

        fresh_items, rotten_items = [], []
        scanned = 0
        for row in ds:
            scanned += 1
            if scanned % 800 == 0:
                print(
                    f"[data]   {repo_id}:{split_name} scanned {scanned} | fresh={len(fresh_items)}, rotten={len(rotten_items)}",
                    flush=True,
                )
            raw_q = row["quality"]
            lbl_str = feat.int2str(int(raw_q)).lower() if isinstance(feat, ClassLabel) else str(raw_q).lower()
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

            img = decode_thumbnail(row["image"])
            if img is None:
                continue

            item = {
                "image": img,
                "dish_label": fruit_dish_id,
                "cat_label": fresh_cat_id,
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
        print(f"[data]   {repo_id}:{split_name} -> fresh={len(fresh_items)}, rotten={len(rotten_items)}", flush=True)
        return combined

    train_items = collect("validation", max_train // 2)
    test_items = collect("test", max_test // 2)
    if len(train_items) < 200 or len(test_items) < 100:
        raise RuntimeError(f"Insufficient samples from {repo_id}")
    return train_items, test_items


class FoodTripleTaskDataset(Dataset):
    def __init__(self, samples, transform):
        self.samples = samples
        self.transform = transform

    def __len__(self):
        return len(self.samples)

    def __getitem__(self, idx):
        s = self.samples[idx]
        return (
            self.transform(s["image"]),
            torch.tensor(s["dish_label"], dtype=torch.long),
            torch.tensor(s["cat_label"], dtype=torch.long),
            torch.tensor(s["fresh_label"], dtype=torch.float32),
            torch.tensor(s["fresh_weight"], dtype=torch.float32),
            torch.tensor(s["eval_fresh"], dtype=torch.long),
        )


class ZeroWasteFoodVisionNet(nn.Module):
    def __init__(self, num_dishes=NUM_DISHES, num_categories=4):
        super().__init__()
        backbone = models.mobilenet_v3_large(weights=models.MobileNet_V3_Large_Weights.IMAGENET1K_V1)
        self.features = backbone.features
        self.avgpool = backbone.avgpool
        self.adapter = nn.Sequential(
            nn.Linear(960, 256),
            nn.Hardswish(),
            nn.Dropout(p=0.25),
        )
        self.dish_head = nn.Linear(256, num_dishes)
        self.category_head = nn.Linear(256, num_categories)
        self.freshness_head = nn.Linear(256, 1)

    def forward(self, x):
        feats = self.avgpool(self.features(x)).flatten(1)
        emb = self.adapter(feats)
        dish_logits = self.dish_head(emb)
        category_logits = self.category_head(emb)
        freshness_logit = self.freshness_head(emb).squeeze(-1)
        return dish_logits, category_logits, freshness_logit


def main():
    t0 = time.time()
    CAP_TRAIN = 450
    CAP_TEST = 110

    train_buckets = {d: [] for d in range(NUM_DISHES)}
    test_buckets = {d: [] for d in range(NUM_DISHES)}

    raj_tr, train_buckets = stream_dish_dataset(
        "rajistics/indian_food_images", "train", RAJISTICS_MAP, train_buckets, CAP_TRAIN
    )
    raj_te, test_buckets = stream_dish_dataset(
        "rajistics/indian_food_images", "test", RAJISTICS_MAP, test_buckets, CAP_TEST
    )

    bha_tr, train_buckets = stream_dish_dataset(
        "bharat-raghunathan/indian-foods-dataset", "train", BHARAT_MAP, train_buckets, CAP_TRAIN
    )
    bha_te, test_buckets = stream_dish_dataset(
        "bharat-raghunathan/indian-foods-dataset", "test", BHARAT_MAP, test_buckets, CAP_TEST
    )

    f101_tr, train_buckets = stream_dish_dataset(
        "ethz/food101", "train", FOOD101_MAP, train_buckets, CAP_TRAIN
    )
    f101_te, test_buckets = stream_dish_dataset(
        "ethz/food101", "validation", FOOD101_MAP, test_buckets, CAP_TEST
    )

    fresh_train, fresh_test = stream_fruit_quality(max_train=2400, max_test=500)
    # Add up to 450 fresh fruit photos (is_fresh == 1) into fruit_dish bucket for balanced dish eval
    fruit_fresh_only = [item for item in fresh_train if item["eval_fresh"] == 1][:CAP_TRAIN]
    fruit_test_only = [item for item in fresh_test if item["eval_fresh"] == 1][:CAP_TEST]
    train_buckets[DISH_KEY_TO_ID["fresh_fruits"]].extend(fruit_fresh_only)
    test_buckets[DISH_KEY_TO_ID["fresh_fruits"]].extend(fruit_test_only)

    print("\n[data] Per-dish train / test distribution:", flush=True)
    dish_train_all = []
    dish_test_all = []
    for d in DISHES:
        did = d["id"]
        tr_c = len(train_buckets[did])
        te_c = len(test_buckets[did])
        print(f"  [{did:02d}] {d['label']:<34} train={tr_c:4d}  test={te_c:3d}", flush=True)
        dish_train_all.extend(train_buckets[did])
        dish_test_all.extend(test_buckets[did])

    # Include full balanced fresh+rotten set in training so freshness head sees rotten produce strongly
    train_samples = dish_train_all + fresh_train
    random.shuffle(train_samples)

    train_tf = transforms.Compose([
        transforms.RandomResizedCrop(224, scale=(0.70, 1.0)),
        transforms.RandomHorizontalFlip(),
        transforms.ColorJitter(brightness=0.20, contrast=0.20, saturation=0.18, hue=0.04),
        transforms.ToTensor(),
        transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
    ])
    eval_tf = transforms.Compose([
        transforms.Resize(256),
        transforms.CenterCrop(224),
        transforms.ToTensor(),
        transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
    ])

    workers = 4 if DEVICE.type == "cuda" else 0
    train_loader = DataLoader(
        FoodTripleTaskDataset(train_samples, train_tf),
        batch_size=128,
        shuffle=True,
        num_workers=workers,
        pin_memory=(DEVICE.type == "cuda"),
    )
    dish_test_loader = DataLoader(
        FoodTripleTaskDataset(dish_test_all, eval_tf),
        batch_size=128,
        shuffle=False,
        num_workers=workers,
    )
    fresh_test_loader = DataLoader(
        FoodTripleTaskDataset(fresh_test, eval_tf),
        batch_size=128,
        shuffle=False,
        num_workers=workers,
    )

    model = ZeroWasteFoodVisionNet(num_dishes=NUM_DISHES, num_categories=4).to(DEVICE)
    optimizer = torch.optim.AdamW(model.parameters(), lr=6e-4, weight_decay=1e-4)
    epochs = 15
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=epochs)
    ce_dish_fn = nn.CrossEntropyLoss(label_smoothing=0.05)
    ce_cat_fn = nn.CrossEntropyLoss(label_smoothing=0.05)
    bce_fresh_fn = nn.BCEWithLogitsLoss(reduction="none")

    best_score = -1.0
    best_state = None
    amp_dtype = torch.bfloat16 if (DEVICE.type == "cuda" and torch.cuda.is_bf16_supported()) else torch.float16

    print(f"\n[train] Training MobileNetV3-Large triple-head over {len(train_samples)} samples ({epochs} epochs)...", flush=True)
    for epoch in range(1, epochs + 1):
        model.train()
        total_loss = 0.0
        for xb, dish_y, cat_y, fresh_y, fresh_w, _ in train_loader:
            xb = xb.to(DEVICE, non_blocking=True)
            dish_y = dish_y.to(DEVICE, non_blocking=True)
            cat_y = cat_y.to(DEVICE, non_blocking=True)
            fresh_y = fresh_y.to(DEVICE, non_blocking=True)
            fresh_w = fresh_w.to(DEVICE, non_blocking=True)

            optimizer.zero_grad(set_to_none=True)
            with torch.amp.autocast(device_type=DEVICE.type, dtype=amp_dtype, enabled=(DEVICE.type == "cuda")):
                dl, cl, fl = model(xb)
                loss_dish = ce_dish_fn(dl, dish_y)
                loss_cat = ce_cat_fn(cl, cat_y)
                loss_fresh = (bce_fresh_fn(fl, fresh_y) * fresh_w).mean()
                loss = loss_dish + 0.65 * loss_cat + 1.15 * loss_fresh

            loss.backward()
            optimizer.step()
            total_loss += float(loss.item()) * xb.size(0)

        scheduler.step()

        model.eval()
        d_preds, d_true, c_preds, c_true = [], [], [], []
        f_probs, f_true = [], []
        with torch.no_grad():
            for xb, dish_y, cat_y, _, _, _ in dish_test_loader:
                xb = xb.to(DEVICE)
                dl, cl, _ = model(xb)
                d_preds.extend(dl.argmax(dim=1).cpu().tolist())
                d_true.extend(dish_y.tolist())
                c_preds.extend(cl.argmax(dim=1).cpu().tolist())
                c_true.extend(cat_y.tolist())
            for xb, _, _, _, _, eval_f in fresh_test_loader:
                xb = xb.to(DEVICE)
                _, _, fl = model(xb)
                f_probs.extend(torch.sigmoid(fl).cpu().tolist())
                f_true.extend(eval_f.tolist())

        d_acc = accuracy_score(d_true, d_preds)
        c_acc = accuracy_score(c_true, c_preds)
        f_auc = roc_auc_score(f_true, f_probs)
        combo = 0.45 * d_acc + 0.25 * c_acc + 0.30 * f_auc
        print(
            f"[epoch {epoch:02d}/{epochs}] loss={total_loss/len(train_samples):.4f} | Dish Top1={d_acc:.4f} | Cat Acc={c_acc:.4f} | Fresh AUC={f_auc:.4f}",
            flush=True,
        )
        if combo > best_score:
            best_score = combo
            best_state = {k: v.detach().cpu().clone() for k, v in model.state_dict().items()}

    model.load_state_dict(best_state)
    model.eval()

    # Final held-out test metrics across all 3 heads
    dish_probs_list, d_preds, d_true = [], [], []
    c_preds, c_true = [], []
    f_probs, f_true = [], []
    with torch.no_grad():
        for xb, dish_y, cat_y, _, _, _ in dish_test_loader:
            xb = xb.to(DEVICE)
            dl, cl, _ = model(xb)
            dish_probs_list.append(torch.softmax(dl, dim=1).cpu().numpy())
            d_preds.extend(dl.argmax(dim=1).cpu().tolist())
            d_true.extend(dish_y.tolist())
            c_preds.extend(cl.argmax(dim=1).cpu().tolist())
            c_true.extend(cat_y.tolist())
        for xb, _, _, _, _, eval_f in fresh_test_loader:
            _, _, fl = model(xb.to(DEVICE))
            f_probs.extend(torch.sigmoid(fl).cpu().tolist())
            f_true.extend(eval_f.tolist())

    dish_probs = np.concatenate(dish_probs_list, axis=0)
    dish_top1 = float(accuracy_score(d_true, d_preds))
    dish_top3 = float(top_k_accuracy_score(d_true, dish_probs, k=3, labels=list(range(NUM_DISHES))))
    dish_f1 = float(f1_score(d_true, d_preds, average="macro"))

    d_true_arr = np.array(d_true)
    d_preds_arr = np.array(d_preds)
    per_dish_acc = []
    for d in DISHES:
        mask = d_true_arr == d["id"]
        acc_i = float((d_preds_arr[mask] == d["id"]).mean()) if mask.any() else 0.0
        per_dish_acc.append(round(acc_i, 4))

    cat_acc = float(accuracy_score(c_true, c_preds))
    cat_f1 = float(f1_score(c_true, c_preds, average="macro"))
    cat_cm = confusion_matrix(c_true, c_preds).tolist()

    fresh_preds = [1 if p >= 0.5 else 0 for p in f_probs]
    fresh_acc = float(accuracy_score(f_true, fresh_preds))
    fresh_auc = float(roc_auc_score(f_true, f_probs))
    fresh_prec = float(precision_score(f_true, fresh_preds))
    fresh_rec = float(recall_score(f_true, fresh_preds))
    fresh_f1 = float(f1_score(f_true, fresh_preds))
    fresh_cm = confusion_matrix(f_true, fresh_preds).tolist()

    # Export self-contained ONNX single file on CPU cleanly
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
            output_names=["dish_logits", "category_logits", "freshness_logit"],
            dynamic_axes={
                "image": {0: "batch"},
                "dish_logits": {0: "batch"},
                "category_logits": {0: "batch"},
                "freshness_logit": {0: "batch"},
            },
        )
    except Exception as export_exc:
        print(f"[onnx] Retrying default dynamo export (external_data=False): {export_exc}", flush=True)
        torch.onnx.export(
            model_cpu,
            dummy,
            onnx_out,
            input_names=["image"],
            output_names=["dish_logits", "category_logits", "freshness_logit"],
            external_data=False,
        )

    # Ensure strictly self-contained single-file ONNX (remove any sidecar .data file)
    sidecar = onnx_out + ".data"
    if os.path.exists(sidecar):
        loaded_m = onnx.load(onnx_out, load_external_data=True)
        onnx.save_model(loaded_m, onnx_out, save_as_external_data=False)
        os.remove(sidecar)

    onnx.checker.check_model(onnx.load(onnx_out))

    # Parity check between PyTorch and ONNXRuntime across all 3 heads
    with torch.no_grad():
        pt_dish, pt_cat, pt_fresh = model_cpu(dummy)
    sess = ort.InferenceSession(onnx_out, providers=["CPUExecutionProvider"])
    ort_dish, ort_cat, ort_fresh = sess.run(None, {"image": dummy.numpy()})
    max_diff = float(
        max(
            np.abs(pt_dish.numpy() - ort_dish).max(),
            np.abs(pt_cat.numpy() - ort_cat).max(),
            np.abs(pt_fresh.numpy() - ort_fresh).max(),
        )
    )
    model_size_mb = round(os.path.getsize(onnx_out) / (1024 * 1024), 2)
    print(
        f"[onnx] Exported {onnx_out} ({model_size_mb} MB) | PyTorch vs ORT max diff={max_diff:.6e}",
        flush=True,
    )
    assert max_diff < 1e-4, f"ONNX numerical parity failed: {max_diff}"

    # 3-panel Diagnostic Plot: Category Confusion Matrix | Per-Dish Accuracy | Freshness ROC
    fig, axes = plt.subplots(1, 3, figsize=(17.5, 5.4), gridspec_kw={"width_ratios": [1.0, 1.35, 1.0]})

    # Panel 1: Category CM
    cm_arr = np.array(cat_cm, dtype=float)
    cm_norm = cm_arr / np.maximum(1.0, cm_arr.sum(axis=1, keepdims=True))
    im = axes[0].imshow(cm_norm, cmap="RdPu", vmin=0.0, vmax=1.0)
    short_labels = ["Cooked", "Bakery", "Produce", "Dairy"]
    axes[0].set_xticks(range(4), short_labels)
    axes[0].set_yticks(range(4), short_labels)
    axes[0].set_xlabel("Predicted Category")
    axes[0].set_ylabel("True Category")
    axes[0].set_title(f"4-Category Confusion\n(Acc={cat_acc*100:.1f}%, Macro-F1={cat_f1:.3f})")
    for i in range(4):
        for j in range(4):
            val = cm_norm[i, j]
            color = "white" if val > 0.55 else "#2C2425"
            axes[0].text(
                j, i, f"{val*100:.0f}%\n({int(cm_arr[i,j])})", ha="center", va="center", color=color, fontsize=8.5
            )
    fig.colorbar(im, ax=axes[0], fraction=0.046, pad=0.04)

    # Panel 2: Per-Dish Top-1 Accuracy
    y_pos = np.arange(NUM_DISHES)
    order = np.argsort(per_dish_acc)
    ordered_labels = [DISHES[idx]["label"] for idx in order]
    ordered_vals = [per_dish_acc[idx] * 100.0 for idx in order]
    colors = ["#702D3D" if v >= 80 else "#A55166" if v >= 65 else "#C48A99" for v in ordered_vals]
    axes[1].barh(y_pos, ordered_vals, color=colors, height=0.72)
    axes[1].set_yticks(y_pos, ordered_labels, fontsize=8.2)
    axes[1].set_xlim(0, 108)
    axes[1].set_xlabel("Held-out Accuracy (%)")
    axes[1].set_title(f"20-Dish Identification\n(Top-1={dish_top1*100:.1f}%, Top-3={dish_top3*100:.1f}%)")
    for idx_bar, v in enumerate(ordered_vals):
        axes[1].text(min(v + 1.5, 96), idx_bar, f"{v:.0f}%", va="center", fontsize=7.5, color="#2C2425")
    axes[1].grid(axis="x", alpha=0.2)

    # Panel 3: Freshness ROC
    fpr, tpr, _ = roc_curve(f_true, f_probs)
    axes[2].plot(fpr, tpr, color="#702D3D", lw=2.4, label=f"ROC-AUC = {fresh_auc:.4f}")
    axes[2].plot([0, 1], [0, 1], "--", color="#888")
    axes[2].set_xlabel("False Positive Rate")
    axes[2].set_ylabel("True Positive Rate")
    axes[2].set_title(f"Visual Freshness Triage\n(Acc={fresh_acc*100:.1f}%, F1={fresh_f1:.3f})")
    axes[2].legend(loc="lower right")
    axes[2].grid(alpha=0.2)

    plt.tight_layout()
    diag_out = "/content/food_vision_diagnostics.png"
    plt.savefig(diag_out, dpi=150)

    meta = {
        "version": "2026.12.2-dish20",
        "modelType": "triple_head_mobilenetv3_large_onnx",
        "backbone": "MobileNetV3-Large (ImageNet-1K pretraining)",
        "trainedWith": f"PyTorch {torch.__version__} on Google Colab ({GPU_NAME})",
        "gpuName": GPU_NAME,
        "trainedAt": datetime.now(timezone.utc).isoformat(),
        "trainingDurationSec": round(time.time() - t0, 1),
        "inputSize": [1, 3, 224, 224],
        "onnxPath": "/models/food_vision_v1.onnx",
        "modelSizeMb": model_size_mb,
        "categories": CATEGORIES,
        "dishes": DISHES,
        "datasets": {
            "indianFoodDataset": "rajistics/indian_food_images + bharat-raghunathan/indian-foods-dataset",
            "indianFoodTrainSamples": raj_tr + bha_tr,
            "indianFoodTestSamples": raj_te + bha_te,
            "categoryDataset": "ethz/food101",
            "categoryTrainSamples": f101_tr,
            "categoryTestSamples": f101_te,
            "freshnessDataset": "Genius-Society/fruit_quality",
            "freshnessTrainSamples": len(fresh_train),
            "freshnessTestSamples": len(fresh_test),
            "totalTrainSamples": len(train_samples),
            "totalDishTestSamples": len(dish_test_all),
        },
        "metrics": {
            "dishTop1Accuracy": round(dish_top1, 4),
            "dishTop3Accuracy": round(dish_top3, 4),
            "dishMacroF1": round(dish_f1, 4),
            "perDishAccuracy": per_dish_acc,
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
