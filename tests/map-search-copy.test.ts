import assert from "node:assert/strict";
import { test } from "node:test";
import { localText } from "../src/features/discovery/localization.ts";
import { nearbyRadiusMeters } from "../src/features/discovery/presentation.ts";

const languages = ["en", "ko", "ja", "zh"] as const;

test("the map re-search names the 300 m centre radius in four languages", () => {
  assert.equal(nearbyRadiusMeters, 300);
  const labels = languages.map((language) =>
    localText(
      language,
      "Search 300 m around the map centre",
      "지도 중심 300m 안에서 다시 검색",
    ),
  );
  assert.deepEqual(labels, [
    "Search 300 m around the map centre",
    "지도 중심 300m 안에서 다시 검색",
    "中心300m以内を再検索",
    "搜索地图中心300米内",
  ]);
  for (const label of labels) {
    assert.match(label, /300/);
    assert.doesNotMatch(label, /this area|이 지도에서|このエリア|此区域/);
  }
});
