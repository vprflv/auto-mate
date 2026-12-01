"""Publish a lightweight, versioned brand index from an Auto-Mate catalog export."""

import argparse
import hashlib
import json
import os
import re
import sys
import tempfile
from pathlib import Path

from decode_vin import read_models


MODEL_FIELDS = ("brandSlug", "brandName", "modelSlug", "modelName", "years", "verified")
MODIFICATION_FIELDS = ("id", "name", "attributes", "vinRules", "vinExceptions", "frameRules")


def build_brand_index(snapshot, brand_slug):
    models = []
    seen_models = set()
    for model in read_models(snapshot):
        if not isinstance(model, dict) or model.get("brandSlug") != brand_slug:
            continue
        slug = model.get("modelSlug")
        changes = model.get("modifications")
        if not isinstance(slug, str) or not slug or slug in seen_models or not isinstance(changes, list):
            raise ValueError(f"Некорректная или повторяющаяся модель марки {brand_slug}.")
        seen_models.add(slug)
        modifications = []
        seen_ids = set()
        for modification in changes:
            mod_id = modification.get("id") if isinstance(modification, dict) else None
            if (not isinstance(mod_id, str) or not mod_id or mod_id in seen_ids
                    or not isinstance(modification.get("name"), str)
                    or not isinstance(modification.get("attributes"), dict)):
                raise ValueError(f"Некорректная или повторяющаяся модификация {brand_slug}/{slug}.")
            seen_ids.add(mod_id)
            modifications.append({key: modification[key] for key in MODIFICATION_FIELDS if key in modification})
        models.append({
            **{key: model[key] for key in MODEL_FIELDS if key in model},
            "modifications": modifications,
        })
    if not models:
        raise ValueError(f"Марка {brand_slug} отсутствует в выгрузке.")
    content = {"schemaVersion": 1, "brandSlug": brand_slug, "masterModels": models}
    encoded = json.dumps(content, ensure_ascii=False, sort_keys=True, separators=(",", ":"), allow_nan=False)
    return {**content, "revision": hashlib.sha256(encoded.encode("utf-8")).hexdigest()}


def publish(index, destination):
    destination.parent.mkdir(parents=True, exist_ok=True)
    temporary_path = None
    try:
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=destination.parent, delete=False) as temporary:
            temporary_path = Path(temporary.name)
            json.dump(index, temporary, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
            temporary.write("\n")
        os.replace(temporary_path, destination)
    finally:
        if temporary_path is not None:
            temporary_path.unlink(missing_ok=True)


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description="Собрать серверный индекс марки Auto-Mate из полной выгрузки.")
    parser.add_argument("snapshot", type=Path, help="Полная выгрузка каталога")
    parser.add_argument("brand", help="Идентификатор марки, например toyota")
    parser.add_argument("--out-dir", type=Path, default=Path("data/catalog/pilot/brands"))
    args = parser.parse_args()
    if not re.fullmatch(r"[a-zа-я0-9]+(?:-[a-zа-я0-9]+)*", args.brand):
        parser.error("Укажите идентификатор марки из каталога.")
    destination = args.out_dir / (args.brand + ".json")
    if destination.resolve() == args.snapshot.resolve():
        parser.error("Выходной файл должен отличаться от исходной выгрузки.")
    try:
        index = build_brand_index(json.loads(args.snapshot.read_text(encoding="utf-8-sig")), args.brand)
        publish(index, destination)
    except (OSError, ValueError) as error:
        parser.error(str(error))
    print(destination)


if __name__ == "__main__":
    main()
