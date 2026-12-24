"""Regression checks for model paths and decisions on existing fluids in a JSON batch."""

import unittest

from preview_parts_import import preview_parts_import


class CatalogBranchPathsTests(unittest.TestCase):
    def test_deep_path_uses_only_the_selected_model_and_full_path(self):
        target = {"brandSlug": "kia", "modelSlug": "rio"}
        other = {**target, "modelSlug": "ceed"}
        path = {"category": "engine", "path": ["Привод", "Ремень", "Натяжитель", "Ролик"]}
        part = {"brand": "Kia", "article": "A1", "name": "Ролик", "isOem": True}
        catalog = {
            "schemaVersion": 1,
            "masterModels": [{**model, "modifications": [{"id": "test"}]} for model in (target, other)],
            "catalogNodes": [
                {**target, "category": "engine", "title": "Привод", "assembly": "Ремень", "items": [part]},
                {**other, **path, "items": [part]},
            ],
        }
        batch = {
            "schemaVersion": 1,
            "target": {**target, "branches": [path], "compatibleModifications": ["test"]},
            "parts": [part],
        }
        report = preview_parts_import(batch, catalog, "parts")
        self.assertTrue(report["valid"])
        self.assertEqual(report["rows"][0]["placements"][0]["action"], "create")
        self.assertEqual(report["newBranches"][0]["path"], path["path"])
        self.assertEqual(report["rows"][0]["catalogPartPayload"]["nodes"][0]["path"], path["path"])

    def test_explicit_two_level_path_matches_legacy_node(self):
        target = {"brandSlug": "kia", "modelSlug": "rio"}
        path = {"category": "engine", "path": ["Привод", "Ремень"]}
        part = {"brand": "Kia", "article": "A2", "name": "Ремень", "isOem": True}
        catalog = {
            "schemaVersion": 1,
            "masterModels": [{**target, "modifications": [{"id": "test"}]}],
            "catalogNodes": [
                {**target, "category": "engine", "title": "Привод", "assembly": "Ремень", "items": [part]},
            ],
        }
        batch = {
            "schemaVersion": 1,
            "target": {**target, "branches": [path], "compatibleModifications": ["test"]},
            "parts": [part],
        }
        report = preview_parts_import(batch, catalog, "parts")
        self.assertTrue(report["valid"])
        self.assertEqual(report["rows"][0]["placements"][0]["action"], "existing")
        self.assertEqual(report["newBranches"], [])


class FluidImportDecisionsTests(unittest.TestCase):
    def setUp(self):
        self.branch = {"category": "fluids", "title": "Моторное масло"}
        self.target = {"brandSlug": "kia", "modelSlug": "rio"}
        self.saved = {"brand": "Hyundai/Kia", "article": "0510000441", "name": "Старое название",
                      "isOem": True, "fluidSpec": "ACEA A5/B5", "packageVolumeLiters": 4,
                      "compatibleModifications": ["old"]}
        self.catalog = {
            "schemaVersion": 1,
            "masterModels": [{**self.target, "modifications": [{"id": "old"}, {"id": "new"}]}],
            "catalogNodes": [{**self.target, **self.branch, "id": "engine-oil", "items": [self.saved]}],
        }
        self.batch = {
            "schemaVersion": 1,
            "target": {**self.target, "branches": [self.branch], "compatibleModifications": ["new"]},
            "parts": [
                {"brand": "Hyundai/Kia", "article": "05100-00441", "name": "Новое название",
                 "isOem": True, "packageVolumeLiters": 4},
                {"brand": "ZIC", "article": "162619", "name": "X9 FE 5W-30",
                 "isOem": False, "fluidAnalogDetached": True},
            ],
        }

    def preview(self, decisions=None):
        return preview_parts_import(self.batch, self.catalog, "fluids", decisions)

    def test_preview_identifies_both_versions_and_requires_an_explicit_choice(self):
        report = self.preview()
        self.assertFalse(report["valid"])
        matched, new = report["rows"]
        self.assertEqual(matched["matches"][0]["name"], "Старое название")
        self.assertEqual(matched["part"]["name"], "Новое название")
        self.assertTrue(matched["canReplace"])
        self.assertEqual(matched["placements"][0]["applicabilityToAdd"], ["new"])
        self.assertNotIn("catalogPartPayload", matched)
        self.assertIn("catalogPartPayload", new)

    def test_skip_preserves_original_row_numbers_and_only_returns_the_new_product(self):
        report = self.preview([{"row": 1, "action": "skip"}])
        self.assertTrue(report["valid"])
        self.assertEqual([row["row"] for row in report["rows"]], [2])
        self.assertEqual(report["rows"][0]["catalogPartPayload"]["part"]["article"], "162619")

    def test_confirmed_replace_revalidates_current_catalog(self):
        match = self.preview()["rows"][0]["matches"]
        decisions = [{"row": 1, "action": "replace", "expectedMatches": match}]
        report = self.preview(decisions)
        self.assertTrue(report["valid"])
        self.assertEqual(report["rows"][0]["catalogPartPayload"]["part"]["name"], "Новое название")
        self.assertNotIn("fluidSpec", report["rows"][0]["catalogPartPayload"]["part"])

        self.saved["fluidSpec"] = "Другой допуск"
        report = self.preview(decisions)
        self.assertFalse(report["valid"])
        self.assertNotIn("catalogPartPayload", report["rows"][0])

    def test_oem_role_conflict_can_only_be_skipped(self):
        self.batch["parts"][0].update(isOem=False, fluidAnalogDetached=True)
        row = self.preview()["rows"][0]
        self.assertFalse(row["canReplace"])
        replacement = {"row": 1, "action": "replace", "expectedMatches": row["matches"]}
        self.assertFalse(self.preview([replacement])["valid"])
        self.assertTrue(self.preview([{"row": 1, "action": "skip"}])["valid"])

    def test_keep_both_produces_a_version_only_after_confirmation(self):
        matches = self.preview()["rows"][0]["matches"]
        decisions = [{"row": 1, "action": "keep-both", "expectedMatches": matches}]
        report = self.preview(decisions)
        self.assertTrue(report["valid"])
        self.assertTrue(report["rows"][0]["catalogPartPayload"]["keepFluidVersion"])
        self.assertNotIn("keepFluidVersion", report["rows"][1]["catalogPartPayload"])
        self.saved["name"] = "Изменено в каталоге"
        self.assertFalse(self.preview(decisions)["valid"])

    def test_identical_match_can_add_applicability_without_replacement(self):
        self.batch["parts"][0]["name"] = self.saved["name"]
        report = self.preview()
        self.assertTrue(report["valid"])
        self.assertFalse(report["rows"][0]["canReplace"])
        self.assertEqual(report["rows"][0]["catalogPartPayload"]["compatibleModifications"], ["new"])


if __name__ == "__main__":
    unittest.main()
