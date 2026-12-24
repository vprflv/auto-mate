"""Preview a parts batch against an Auto-Mate catalogue export without writing to it."""

import argparse
import json
import re
import sys
from pathlib import Path


def object_at(value, label):
    if not isinstance(value, dict):
        raise ValueError(f"{label}: ожидается объект")
    return value


def array_at(value, label):
    if not isinstance(value, list):
        raise ValueError(f"{label}: ожидается массив")
    return value


def required(value, label):
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"{label}: ожидается непустая строка")
    return value.strip()


def normalize_article(value):
    return re.sub(r"[\s-]", "", value.strip().upper())


def article(value, label):
    value = required(value, label)
    if not normalize_article(value):
        raise ValueError(f"{label}: укажите артикул")
    return " ".join(value.upper().split())


def product_key(part):
    return " ".join(part["brand"].split()).lower(), normalize_article(part["article"])


def branch_path(value):
    value = object_at(value, "Ветка")
    if "path" in value:
        category = required(value.get("category"), "category")
        segments = [" ".join(required(item, "Раздел в path").split()) for item in array_at(value["path"], "path")]
        path = {"category": category, "title": segments[0] if segments else category, "path": segments}
        if len(segments) > 1:
            path["assembly"] = segments[1]
        return path
    path = {field: required(value.get(field), field) for field in ("category", "title")}
    if value.get("assembly") is not None:
        path["assembly"] = " ".join(required(value["assembly"], "assembly").split())
    return path


def branch_key(path):
    segments = path.get("path")
    if segments is None:
        assembly = path.get("assembly")
        segments = [path["title"], assembly] if assembly else [path["title"]]
    return (path["category"].strip(), *(value.strip().lower() if index == 0 else " ".join(value.lower().split())
                                       for index, value in enumerate(segments)))


def section(path):
    return "fluids" if path["category"].strip() == "fluids" else "parts"


def resolve_branch_paths(values, paths):
    branches = {}
    for value in array_at(values, "branches"):
        path = branch_path(value)
        key = branch_key(path)
        branches[key] = paths.get(key, path)
    return branches


def validate_modification_details(values, selected):
    details = {}
    for value in array_at(values, "modificationDetails"):
        entry = object_at(value, "Описание модификации")
        mod_id = required(entry.get("id"), "ID в modificationDetails")
        if mod_id in details:
            raise ValueError(f"В modificationDetails повторяется ID {mod_id}")
        details[mod_id] = entry
    if details.keys() != selected.keys():
        missing = ", ".join(sorted(selected.keys() - details.keys()))
        extra = ", ".join(sorted(details.keys() - selected.keys()))
        differences = [text for text in (
            f"нет описаний для ID {missing}" if missing else "",
            f"указаны невыбранные ID {extra}" if extra else "",
        ) if text]
        raise ValueError("Указанные описания и выбранные модификации расходятся. " + ". ".join(differences) + ".")

    labels = {"engine": "Двигатель", "transmission": "КПП", "drivetrain": "Привод", "trim": "Комплектация"}
    for mod_id, entry in details.items():
        current = selected[mod_id]
        attributes = object_at(entry.get("attributes", {}), "Характеристики модификации")
        fields = [(labels.get(key, key), value, (current.get("attributes") or {}).get(key))
                  for key, value in attributes.items()]
        if "name" in entry:
            fields.insert(0, ("Название", entry["name"], current.get("name")))
        for label, supplied, actual in fields:
            if isinstance(supplied, str) and isinstance(actual, str):
                equal = supplied.split() == actual.split()
            else:
                equal = type(supplied) is type(actual) and supplied == actual
            if not equal:
                name = current.get("name") or mod_id
                raise ValueError(f"{label} · {name} ({mod_id}). В файле «{supplied or 'не указано'}», "
                                 f"в каталоге «{actual or 'не указано'}». Проверьте модификацию и скачайте свежий шаблон.")


def read_target(batch, catalog, rows):
    target = object_at(batch.get("target"), "target")
    identity = {key: required(target.get(key), key) for key in ("brandSlug", "modelSlug")}
    models = array_at(catalog.get("masterModels"), "masterModels")
    matches = [model for model in models if all(model.get(key) == value for key, value in identity.items())]
    if len(matches) != 1:
        raise ValueError("Целевая модель отсутствует или неоднозначна")
    available = {mod["id"]: mod for mod in array_at(matches[0].get("modifications"), "modifications")}
    ids = list(dict.fromkeys(required(value, "ID модификации") for value in array_at(
        target.get("compatibleModifications"), "compatibleModifications"
    )))
    if not ids:
        raise ValueError("compatibleModifications: укажите ID целевых модификаций")
    if "all" in ids and ids != ["all"]:
        raise ValueError("compatibleModifications: нельзя сочетать 'all' с отдельными ID")
    if ids != ["all"]:
        unknown = [mod_id for mod_id in ids if mod_id not in available]
        if unknown:
            model_key = f"{identity['brandSlug']}/{identity['modelSlug']}"
            raise ValueError(f"В модели {model_key} не найдены ID модификаций: {', '.join(unknown)}")

    selected = available if ids == ["all"] else {mod_id: available[mod_id] for mod_id in ids}
    if "modificationDetails" in target:
        validate_modification_details(target["modificationDetails"], selected)
    target_modifications = [
        {"id": mod_id, "name": mod.get("name") or mod_id, "engine": (mod.get("attributes") or {}).get("engine")}
        for mod_id, mod in selected.items()
    ]

    nodes = array_at(catalog.get("catalogNodes"), "catalogNodes")
    model_nodes = [node for node in nodes if all(node.get(key) == value for key, value in identity.items())]
    paths = {}
    for branch in model_nodes + array_at(catalog.get("catalogBranches", []), "catalogBranches"):
        path = branch_path(branch)
        paths.setdefault(branch_key(path), path)
    defaults = resolve_branch_paths(target.get("branches", []), paths)
    for value in array_at(target.get("branchIds", []), "branchIds"):
        node_id = required(value, "ID ветки")
        found = [node for node in model_nodes if node.get("id") == node_id]
        if len(found) != 1:
            raise ValueError(f"Ветка отсутствует или неоднозначна у целевой модели: {node_id}")
        path = branch_path(found[0])
        defaults[branch_key(path)] = path

    row_branches = {}
    branches = {}
    for row, value in rows.items():
        try:
            chosen = resolve_branch_paths(value["branches"], paths) if isinstance(value, dict) and "branches" in value else defaults
            if not chosen:
                raise ValueError("укажите branches у детали или в target")
        except ValueError as error:
            raise ValueError(f"Строка {row}: {error}") from error
        row_branches[row] = list(chosen.values())
        branches.update(chosen)
    if len({section(path) for path in branches.values()}) != 1:
        raise ValueError("Выберите ветки в пределах одного раздела каталога")

    selected_nodes = [node for node in model_nodes if branch_key(node) in branches]
    for node in selected_nodes:
        allowed = node.get("allowedModificationIds")
        if allowed is not None and not selected.keys() <= set(allowed):
            raise ValueError(f"Ветка {node['title']} ограничена другими модификациями")
    installations = {}
    for mod_id, positions in object_at(target.get("installationsByModification", {}), "Расположение").items():
        if mod_id not in selected:
            raise ValueError(f"Расположение указано для невыбранной модификации: {mod_id}")
        cleaned = []
        for position in array_at(positions, mod_id):
            position = object_at(position, mod_id)
            axle, side = position.get("axle"), position.get("side")
            if (not position or set(position) - {"axle", "side"}
                    or ("axle" in position and axle not in ("front", "rear", "both"))
                    or ("side" in position and side not in ("left", "right", "both"))):
                raise ValueError(f"Некорректная ось или сторона: {mod_id}")
            if position not in cleaned:
                cleaned.append(position)
        if cleaned:
            installations[mod_id] = cleaned
    model_path_keys = {branch_key(node) for node in model_nodes}
    model_categories = {node["category"] for node in model_nodes}
    new_branches = [path for key, path in branches.items() if key not in model_path_keys]
    new_categories = list(dict.fromkeys(path["category"] for path in new_branches
                                        if path["category"] not in model_categories))
    return identity, row_branches, ids, installations, selected_nodes, nodes, new_branches, new_categories, target_modifications


def read_liters(value, label):
    if (type(value) not in (int, float) or not 0 < value <= sys.float_info.max
            or round(value, 3) != value):
        raise ValueError(f"{label}: укажите объём больше нуля с точностью до 0,001 л")
    return value


FILL_METHODS = ("unspecified", "partial", "full", "withFilter")


def read_fill_amount(value):
    if not isinstance(value, dict):
        return read_liters(value, "Заправочный объём")
    if value.keys() - set(FILL_METHODS):
        raise ValueError("Неизвестный способ замены. Используйте " + ", ".join(FILL_METHODS))
    return {method: read_liters(liters, "Заправочный объём") for method, liters in value.items() if liters is not None}


def read_part(value, is_fluid):
    value = object_at(value, "Деталь")
    part = {field: required(value.get(field), field) for field in ("brand", "name")}
    part["brand"] = " ".join(part["brand"].split())
    part["article"] = article(value.get("article"), "article")
    if type(value.get("isOem")) is not bool:
        raise ValueError("isOem: ожидается true или false")
    part["isOem"] = value["isOem"]
    crosses = {}
    for cross in array_at(value.get("oemCrosses", []), "oemCrosses"):
        number = article(cross, "OEM-кросс")
        crosses.setdefault(normalize_article(number), number)
    legacy_cross = value.get("oemCross")
    if isinstance(legacy_cross, str):
        legacy_cross = legacy_cross.strip() or None
    if legacy_cross is not None:
        number = article(legacy_cross, "oemCross")
        crosses.setdefault(normalize_article(number), number)
    if part["isOem"] and normalize_article(part["article"]) in crosses:
        raise ValueError("Собственный артикул оригинала нельзя указать как OEM-кросс")
    detached = value.get("fluidAnalogDetached", False)
    if type(detached) is not bool or detached and (not is_fluid or part["isOem"] or crosses):
        raise ValueError("Самостоятельная позиция допустима только для жидкости без OEM-кроссов")
    if detached:
        part["fluidAnalogDetached"] = True
    spec = value.get("fluidSpec")
    volume = value.get("packageVolumeLiters")
    if not is_fluid and (spec is not None or volume is not None or "fillCapacitiesByModification" in value):
        raise ValueError("Допуск и объёмы можно указать только для жидкостей")
    if spec is not None:
        if not isinstance(spec, str):
            raise ValueError("fluidSpec: ожидается строка")
        if spec.strip():
            part["fluidSpec"] = spec.strip()
    if volume is not None:
        part["packageVolumeLiters"] = read_liters(volume, "Объём упаковки")
    if not part["isOem"] and not crosses and not detached:
        raise ValueError("Укажите хотя бы один OEM-номер для аналога")
    return part, list(crosses.values())


def read_fluid_decisions(values, row_count, expected_section):
    decisions = {}
    for value in array_at(values, "Решения по строкам"):
        decision = object_at(value, "Решение по строке")
        row = decision.get("row")
        action = decision.get("action")
        if type(row) is not int or not 1 <= row <= row_count or row in decisions:
            raise ValueError("Укажите уникальные номера строк для пропуска или замены")
        if action not in ("skip", "replace", "keep-both"):
            raise ValueError(f"Строка {row}: неизвестное действие")
        if action != "skip" and not isinstance(decision.get("expectedMatches"), list):
            raise ValueError(f"Строка {row}: для сохранения версии нужен свежий предпросмотр")
        decisions[row] = decision
    if decisions and expected_section != "fluids":
        raise ValueError("Выбор действий доступен только при импорте жидкостей")
    return decisions


def fluid_match(branch, saved):
    return {
        "branch": branch,
        "name": saved["name"].strip(),
        "fluidSpec": saved.get("fluidSpec") or None,
        "packageVolumeLiters": saved.get("packageVolumeLiters"),
        "isOem": saved["isOem"],
        "fluidAnalogDetached": saved.get("fluidAnalogDetached", False) is True,
    }


def fluid_fields_differ(part, saved):
    return part["name"] != saved["name"] or any(
        field in part and saved[field] is not None and part[field] != saved[field]
        for field in ("fluidSpec", "packageVolumeLiters")
    )


def preview_parts_import(batch, catalog, expected_section=None, fluid_decisions=None):
    if expected_section not in (None, "parts", "fluids"):
        raise ValueError("Неизвестный раздел импорта")
    for data, label in ((batch, "Партия"), (catalog, "Выгрузка")):
        version = object_at(data, label).get("schemaVersion")
        if type(version) is not int or version != 1:
            raise ValueError(f"{label}: поддерживается только schemaVersion 1")
    rows = array_at(batch.get("parts"), "parts")
    if not rows:
        raise ValueError("Партия не содержит деталей")
    decisions = read_fluid_decisions([] if fluid_decisions is None else fluid_decisions, len(rows), expected_section)
    selected_rows = {row: value for row, value in enumerate(rows, 1)
                     if decisions.get(row, {}).get("action") != "skip"}
    if not selected_rows:
        raise ValueError("Выберите хотя бы одну строку для импорта")
    (identity, row_branches, ids, installations, selected_nodes, nodes,
     new_branches, new_categories, target_modifications) = read_target(batch, catalog, selected_rows)
    selected_section = section(next(iter(row_branches.values()))[0])
    parsed, errors, duplicates, original_brands = {}, [], {}, {}
    if expected_section is not None and selected_section != expected_section:
        importer = ("Импорт масел и технических жидкостей" if selected_section == "fluids"
                    else "Импорт запчастей и OEM-номеров")
        raise ValueError(f"Этот JSON нужно загрузить через раздел «{importer}»")
    selected_ids = {modification["id"] for modification in target_modifications}
    branch_capacities = {}
    for row, raw in selected_rows.items():
        try:
            part, crosses = read_part(raw, selected_section == "fluids")
            capacities = {}
            for mod_id, value in object_at(raw.get("fillCapacitiesByModification", {}), "Заправочные объёмы").items():
                if value is None:
                    continue
                amount = read_fill_amount(value)
                if amount:
                    capacities[mod_id] = amount
            if capacities.keys() - selected_ids:
                raise ValueError("Заправочный объём указан для невыбранной модификации")
            if capacities:
                if len(row_branches[row]) != 1:
                    raise ValueError("Для заправочных объёмов укажите одну ветку")
                path_key = branch_key(row_branches[row][0])
                previous = branch_capacities.setdefault(path_key, {})
                methods = {}
                for mod_id, amount in capacities.items():
                    by_method = amount if isinstance(amount, dict) else {"unspecified": amount}
                    methods.update({(mod_id, method): liters for method, liters in by_method.items()})
                if any(key in previous and previous[key] != liters for key, liters in methods.items()):
                    raise ValueError("В партии указаны разные заправочные объёмы для одной ветки, модификации и способа замены")
                previous.update(methods)
            key = product_key(part)
            parsed[row] = (part, crosses, key, capacities)
            duplicates.setdefault(key, []).append(row)
        except ValueError as error:
            errors.append({"row": row, "message": str(error)})

    existing = {}
    for node in nodes:
        if section(node) != selected_section:
            continue
        for part in node["items"]:
            key = product_key(part)
            if part.get("isOem") and not part.get("fluidAnalogDetached"):
                original_brands.setdefault(key[1], set()).add(key[0])
            if any(node is selected_node for selected_node in selected_nodes):
                existing.setdefault((branch_key(node), key), []).append(part)
    for part, _, key, _ in parsed.values():
        if part["isOem"]:
            original_brands.setdefault(key[1], set()).add(key[0])

    result = []
    for row, (part, crosses, key, capacities) in parsed.items():
        if len(duplicates[key]) > 1:
            errors.append({"row": row, "message": f"Артикул повторяется в строках {duplicates[key]}"})
            continue
        branches = row_branches[row]
        placements, conflicts, matches = [], [], []
        for branch in branches:
            found = existing.get((branch_key(branch), key), [])
            placement = {"branch": branch, "action": "existing" if found else "create"}
            placements.append(placement)
            if len(found) > 1:
                conflicts.append("В ветке уже несколько карточек с этим артикулом")
            for saved in found:
                if saved["isOem"] != part["isOem"]:
                    conflicts.append("Статус оригинала или аналога отличается от сохранённого")
                if selected_section == "fluids":
                    matches.append(fluid_match(branch, saved))
                elif saved["name"].strip() != part["name"]:
                    conflicts.append("Название отличается от сохранённого")
                if part.get("fluidAnalogDetached") and (saved.get("oemCrosses") or saved.get("oemCross")):
                    conflicts.append("У существующей жидкости уже указаны OEM-кроссы")
                common = saved.get("installation")
                if common and any(len(positions) != 1 or positions[0] != common for positions in installations.values()):
                    conflicts.append("Указанное расположение конфликтует с общим расположением карточки")
                previous = saved.get("compatibleModifications") or []
                placement["applicabilityToAdd"] = [] if "all" in previous else [mod_id for mod_id in ids if mod_id not in previous]
        needs_replacement = any(fluid_fields_differ(part, match) for match in matches)
        can_replace = needs_replacement and not conflicts
        decision = decisions.get(row)
        approved = False
        if decision:
            approved = can_replace and decision["expectedMatches"] == matches
            if not approved:
                conflicts.append("Сохранённая позиция изменилась или выбрано недопустимое действие. Проверьте партию заново")
        if can_replace and not decision:
            errors.append({
                "row": row,
                "message": "Данные жидкости отличаются от сохранённых. Выберите действие для строки",
                "replaceable": True,
            })
        for message in dict.fromkeys(conflicts):
            errors.append({"row": row, "message": message})
        warnings = []
        for number in crosses:
            brands = original_brands.get(normalize_article(number), set())
            if not brands:
                warnings.append(f"Для кросса {number} нет оригинальной карточки в разделе")
            elif len(brands) > 1:
                message = f"Кросс {number} встречается у нескольких брендов"
                if part["isOem"]:
                    message += " и не будет автоматически добавлен аналогам"
                warnings.append(message)
        if part["isOem"] and crosses:
            if len(original_brands.get(key[1], ())) > 1:
                warnings.append("Собственный OEM-номер встречается у нескольких брендов. Импорт сохранит кроссы у оригинала без обновления аналогов")
            else:
                warnings.append("Кроссы сохранятся у оригинала. Однозначные номера могут дополнить кроссы связанных аналогов")
        payload = {"part": part if part["isOem"] else {**part, "oemCrosses": crosses},
                   "nodes": branches, "compatibleModifications": ids, "installationsByModification": installations}
        if approved and decision["action"] == "keep-both":
            payload["keepFluidVersion"] = True
        if capacities:
            payload["fillCapacitiesByModification"] = capacities
        entry = {"row": row, "part": part, "placements": placements, "warnings": warnings}
        if matches:
            entry["matches"] = matches
            entry["canReplace"] = can_replace
        if not conflicts and (not needs_replacement or approved):
            entry["catalogPartPayload"] = payload
            if part["isOem"] and crosses:
                entry["oemCrossesToAdd"] = crosses
        result.append(entry)
    return {"schemaVersion": 1, "target": identity, "valid": not errors, "rows": result,
            "targetModifications": target_modifications, "appliesToAllModifications": ids == ["all"],
            "newBranches": new_branches, "newCategories": new_categories,
            "errors": sorted(errors, key=lambda entry: entry["row"])}


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description="Предпросмотр импорта запчастей Auto-Mate")
    parser.add_argument("catalog", type=Path, nargs="?", help="Выгрузка каталога Auto-Mate")
    parser.add_argument("batch", type=Path, nargs="?", help="JSON с партией деталей")
    parser.add_argument("--stdin", action="store_true", help="Запрос предпросмотра из интерфейса")
    args = parser.parse_args()
    if args.stdin:
        if args.catalog is not None or args.batch is not None:
            parser.error("В режиме --stdin файлы не передаются")
        sys.stdin.reconfigure(encoding="utf-8")
        try:
            request = object_at(json.load(sys.stdin), "Запрос")
            report = preview_parts_import(request.get("batch"), request.get("catalog"),
                                          request.get("section"), request.get("fluidDecisions"))
        except (ValueError, TypeError, KeyError, AttributeError) as error:
            report = {"error": str(error)}
        print(json.dumps(report, ensure_ascii=False))
        return 0

    if args.catalog is None or args.batch is None:
        parser.error("Укажите выгрузку каталога и JSON с партией")
    try:
        report = preview_parts_import(json.loads(args.batch.read_text(encoding="utf-8-sig")),
                                      json.loads(args.catalog.read_text(encoding="utf-8-sig")))
    except (OSError, ValueError, TypeError, KeyError, AttributeError) as error:
        parser.error(str(error))
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 0 if report["valid"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
