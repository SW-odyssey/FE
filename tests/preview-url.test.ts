import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test } from "node:test";
import {
  readPreviewUrl,
  serializePreviewUrl,
  type PreviewUrlSelection,
} from "../src/features/discovery/state/preview-url.ts";

const now = new Date("2026-10-24T06:20:00.000Z");
const defaults: PreviewUrlSelection = {
  view: "discover",
  area: "jongno",
  place: null,
  language: "en",
  query: "",
  category: "all",
  autoTime: true,
  slot: "afternoon",
  day: 0,
  activity: "any",
  spaces: [],
  modal: null,
  sheet: "half",
};

test("an empty URL restores Jongno, automatic time and the default language", () => {
  assert.deepEqual(readPreviewUrl("", now, null), {
    ...defaults,
    currentArea: true,
    sheet: undefined,
    slot: undefined,
    draftTime: { autoTime: true, day: 0, slot: "afternoon" },
  });
  assert.equal(
    serializePreviewUrl(defaults).toString(),
    "view=discover&area=jongno&lang=en",
  );
});

test("a map detail link restores its date, filters, modal and sheet", () => {
  const state = readPreviewUrl(
    "?view=map&area=ikseon&place=cheongsudang&lang=ko&q=%EC%B2%AD+%EC%88%98%EB%8B%B9&category=cafe&slot=late&day=6&activity=quiet&space=retro,hanok,unknown,retro&panel=filters&sheet=expanded",
    now,
    "ja",
  );
  assert.deepEqual(state, {
    view: "map",
    area: "ikseon",
    currentArea: false,
    place: "cheongsudang",
    modal: "filters",
    sheet: "expanded",
    query: "청 수당",
    autoTime: false,
    slot: "late",
    day: 6,
    draftTime: { autoTime: false, day: 6, slot: "late" },
    activity: "quiet",
    spaces: ["hanok", "retro"],
    category: "cafe",
    language: "ko",
  });
});

test("URL language takes precedence, including an explicitly invalid language", () => {
  for (const language of ["en", "ko", "ja", "zh"]) {
    assert.equal(readPreviewUrl("", now, language).language, language);
    assert.equal(
      readPreviewUrl(`?lang=${language}`, now, "zh").language,
      language,
    );
  }
  for (const language of ["", "fr", "KO"]) {
    assert.equal(readPreviewUrl(`?lang=${language}`, now, "ja").language, "en");
    assert.equal(readPreviewUrl("", now, language).language, "en");
  }
});

test("shared URLs preserve every selected language over the recipient's stored language", () => {
  for (const language of ["en", "ko", "ja", "zh"] as const) {
    const params = serializePreviewUrl({ ...defaults, language });
    assert.equal(params.get("lang"), language);
    assert.equal(
      readPreviewUrl(params.toString(), now, "ko").language,
      language,
    );
  }
});

test("only active preview filter categories are written to shared URLs", () => {
  for (const category of ["all", "cafe", "food", "culture"] as const) {
    const params = serializePreviewUrl({ ...defaults, category });
    const supported = category === "cafe" || category === "food";
    assert.equal(params.get("category"), supported ? category : null);
    assert.equal(
      readPreviewUrl(params.toString(), now, null).category,
      supported ? category : "all",
    );
  }
});

test("a missing area follows the device and an explicit area survives reloading", () => {
  const nearby = serializePreviewUrl({ ...defaults, currentArea: true });
  assert.equal(nearby.has("area"), false);
  assert.equal(readPreviewUrl(nearby.toString(), now, null).currentArea, true);
  for (const area of ["", "unknown", "all"]) {
    const state = readPreviewUrl(`?area=${area}`, now, null);
    assert.equal(state.area, "all");
    assert.equal(state.currentArea, false);
  }
  for (const area of [
    "jongno",
    "ikseon",
    "insadong",
    "euljiro",
    "myeongdong",
  ]) {
    const explicit = serializePreviewUrl({
      ...defaults,
      area,
      currentArea: false,
    });
    const state = readPreviewUrl(explicit.toString(), now, null);
    assert.equal(state.area, area);
    assert.equal(state.currentArea, false);
  }
  // Links made before the server area IDs keep working (#77).
  for (const [legacy, area] of [
    ["insa", "insadong"],
    ["eulji", "euljiro"],
    ["bukchon", "all"],
  ]) {
    const state = readPreviewUrl(`?area=${legacy}`, now, null);
    assert.equal(state.area, area);
    assert.equal(state.currentArea, false);
  }
});

test("invalid values retain the controller's fallbacks and leave place validation to its data source", () => {
  const state = readPreviewUrl(
    "?view=unknown&area=unknown&place=nogari&panel=other&sheet=full&slot=dinner&day=oops&activity=moderate&category=culture&space=unknown&lang=fr&q=++",
    now,
    "ko",
  );
  assert.deepEqual(state, {
    view: "discover",
    area: "all",
    currentArea: false,
    place: "nogari",
    modal: null,
    sheet: undefined,
    query: "  ",
    autoTime: true,
    slot: undefined,
    day: 0,
    draftTime: { autoTime: true, day: 0, slot: "afternoon" },
    activity: "any",
    spaces: [],
    category: "all",
    language: "en",
  });
});

test("course detail links restore the course, selected place and discovery context", () => {
  const params = serializePreviewUrl({
    ...defaults,
    view: "course",
    place: "cheongsudang",
    query: "coffee",
    category: "cafe",
    language: "ko",
  });
  const state = readPreviewUrl(params.toString(), now, null);
  assert.equal(state.view, "course");
  assert.equal(state.place, "cheongsudang");
  assert.equal(state.query, "coffee");
  assert.equal(state.category, "cafe");
  assert.equal(state.language, "ko");
  assert.equal(params.has("sheet"), false);
});

test("course map links retain the course layer and accept old saved-course links", () => {
  const params = serializePreviewUrl({
    ...defaults,
    view: "map",
    courseMap: true,
    place: "ssamziegil",
  });
  const restored = readPreviewUrl(params.toString(), now, null);
  assert.equal(restored.courseMap, true);
  assert.equal(restored.place, "ssamziegil");
  assert.equal(params.has("course"), false);
  assert.deepEqual(
    readPreviewUrl(`${params}&course=saved`, now, null),
    restored,
  );
});

test("every course chip selection round-trips on the itinerary and map layer", () => {
  const combinations = [
    { afternoon: "cafe", lateNight: false, walk: "default" },
    { afternoon: "shop", lateNight: true, walk: "short" },
    { afternoon: "cafe", lateNight: true, walk: "short" },
    { afternoon: "mixed", lateNight: true, walk: "short" },
  ] as const;
  for (const view of ["course", "map"] as const) {
    for (const courseOptions of combinations) {
      const params = serializePreviewUrl({
        ...defaults,
        view,
        courseMap: view === "map",
        courseOptions,
        activity: "quiet",
        spaces: ["retro"],
      });
      assert.equal(
        params.get("afternoon"),
        courseOptions.afternoon === "cafe" ? null : courseOptions.afternoon,
      );
      assert.equal(params.get("late"), courseOptions.lateNight ? "1" : null);
      assert.equal(
        params.get("walk"),
        courseOptions.walk === "short" ? "short" : null,
      );
      const state = readPreviewUrl(params.toString(), now, null);
      assert.deepEqual(state.courseOptions, courseOptions);
      assert.equal(state.modal, null);
      assert.equal(state.activity, "quiet");
      assert.deepEqual(state.spaces, ["retro"]);
    }
  }
});

test("a map search center survives navigation and invalid or partial coordinates are ignored", () => {
  const mapSearchOrigin = { lat: 37.5673, lng: 126.9911 };
  const params = serializePreviewUrl({
    ...defaults,
    view: "map",
    mapSearchOrigin,
  });
  assert.deepEqual(
    readPreviewUrl(params.toString(), now, null).mapSearchOrigin,
    mapSearchOrigin,
  );
  assert.equal(
    readPreviewUrl("?mapLat=37.5673", now, null).mapSearchOrigin,
    undefined,
  );
  assert.equal(
    readPreviewUrl("?mapLat=91&mapLng=126", now, null).mapSearchOrigin,
    undefined,
  );
});

test("older course links keep their selection and open the chips directly", () => {
  for (const panel of ["course-options", "filters"]) {
    const course = readPreviewUrl(
      `?view=course&panel=${panel}&afternoon=browse&late=yes`,
      now,
      null,
    );
    assert.equal(course.modal, null);
    assert.deepEqual(course.courseOptions, {
      afternoon: "shop",
      lateNight: false,
      walk: "default",
    });
  }
  const places = readPreviewUrl(
    "?view=map&afternoon=browse&late=1&panel=filters",
    now,
    null,
  );
  assert.equal(places.modal, "filters");
  assert.equal(places.courseOptions, undefined);
});

test("day restoration preserves numeric coercion and clamps only to zero through six", () => {
  for (const [value, day] of [
    ["", 0],
    ["NaN", 0],
    ["-2", 0],
    ["Infinity", 6],
    ["-Infinity", 0],
    ["12", 6],
    ["1.5", 1.5],
    ["6", 6],
  ] as const) {
    const state = readPreviewUrl(`?slot=evening&day=${value}`, now, null);
    assert.equal(state.day, day, value);
    assert.equal(state.draftTime.day, day, value);
  }
});

test("automatic draft slots use the supplied clock and explicit slots override it", () => {
  for (const [hour, slot] of [
    // BE slot windows (#87): gaps resolve to the next window with data.
    [0, "late"],
    [4, "lunch"],
    [5, "lunch"],
    [13, "afternoon"],
    [14, "afternoon"],
    [17, "evening"],
    [18, "evening"],
    [21, "late"],
    [22, "late"],
  ] as const) {
    const clock = new Date(Date.UTC(2026, 9, 24, hour - 9));
    const before = clock.getTime();
    const state = readPreviewUrl("?slot=invalid&day=3", clock, null);
    assert.equal(state.slot, undefined);
    assert.equal(state.autoTime, true);
    assert.deepEqual(state.draftTime, { autoTime: true, day: 3, slot });
    assert.equal(clock.getTime(), before);
  }
  for (const slot of ["lunch", "afternoon", "evening", "late"] as const) {
    const state = readPreviewUrl(`?slot=${slot}`, now, null);
    assert.equal(state.slot, slot);
    assert.equal(state.autoTime, false);
    assert.equal(state.draftTime.slot, slot);
  }
});

test("valid panel and sheet values restore independently of the active view", () => {
  for (const modal of ["area", "filters", "time", "menu"] as const) {
    for (const sheet of ["collapsed", "half", "expanded"] as const) {
      const state = readPreviewUrl(`?panel=${modal}&sheet=${sheet}`, now, null);
      assert.equal(state.view, "discover");
      assert.equal(state.modal, modal);
      assert.equal(state.sheet, sheet);
    }
  }
  const previousSheet = "expanded";
  for (const search of ["", "?sheet=invalid", "?sheet="]) {
    assert.equal(
      readPreviewUrl(search, now, null).sheet ?? previousSheet,
      previousSheet,
    );
  }
});

test("serialization keeps the exact replacement key order and URL encoding", () => {
  const state: PreviewUrlSelection = {
    ...defaults,
    view: "map",
    area: "ikseon",
    place: "cheongsudang",
    language: "ko",
    query: "청 수당&tea",
    category: "cafe",
    autoTime: false,
    slot: "late",
    day: 6,
    activity: "quiet",
    spaces: ["hanok", "retro"],
    modal: "filters",
    sheet: "expanded",
  };
  assert.equal(
    serializePreviewUrl(state).toString(),
    "view=map&area=ikseon&place=cheongsudang&lang=ko&q=%EC%B2%AD+%EC%88%98%EB%8B%B9%26tea&category=cafe&slot=late&day=6&activity=quiet&space=hanok%2Cretro&panel=filters&sheet=expanded",
  );
  assert.deepEqual(state.spaces, ["hanok", "retro"]);
});

test("automatic time omits both date keys and discover view omits the sheet", () => {
  const params = serializePreviewUrl({
    ...defaults,
    place: "",
    slot: "late",
    day: 6,
    sheet: "expanded",
  });
  assert.equal(params.toString(), "view=discover&area=jongno&lang=en");
  const state = readPreviewUrl(params.toString(), now, null);
  assert.equal(state.autoTime, true);
  assert.equal(state.day, 0);
  assert.equal(state.slot, undefined);
});

test("back navigation restores the earlier map, date and filter URL without later state leaking in", () => {
  const earlier: PreviewUrlSelection = {
    ...defaults,
    view: "map",
    area: "euljiro",
    language: "ja",
    query: "coffee",
    category: "food",
    autoTime: false,
    slot: "evening",
    day: 6,
    activity: "lively",
    spaces: ["courtyard", "cozy"],
    sheet: "collapsed",
  };
  const history = [
    serializePreviewUrl(earlier).toString(),
    serializePreviewUrl({
      ...earlier,
      place: "hanyakbang",
      modal: "menu",
    }).toString(),
  ];
  const detail = readPreviewUrl(history[1], now, "ko");
  assert.equal(detail.place, "hanyakbang");
  assert.equal(detail.modal, "menu");
  const restored = readPreviewUrl(history[0], now, "ko");
  assert.deepEqual(restored, {
    ...earlier,
    currentArea: false,
    draftTime: { autoTime: false, day: 6, slot: "evening" },
  });
  assert.equal(
    serializePreviewUrl({ ...earlier, ...restored }).toString(),
    history[0],
  );
});

test("automatic draft slots stay on Seoul time across device timezones", () => {
  const moduleUrl = new URL(
    "../src/features/discovery/state/preview-url.ts",
    import.meta.url,
  ).href;
  const script = `import { readPreviewUrl } from ${JSON.stringify(moduleUrl)};
const times = ['2026-10-24T04:59:00Z', '2026-10-24T05:00:00Z', '2026-10-24T09:00:00Z', '2026-10-24T13:00:00Z', '2026-12-31T15:30:00Z'];
process.stdout.write(JSON.stringify(times.map(time => readPreviewUrl('?slot=invalid', new Date(time), null).draftTime.slot)));`;
  for (const timezone of [
    "UTC",
    "Asia/Seoul",
    "America/Los_Angeles",
    "Pacific/Kiritimati",
  ]) {
    const result = execFileSync(
      process.execPath,
      ["--experimental-strip-types", "--input-type=module", "-e", script],
      {
        env: { ...process.env, TZ: timezone },
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    assert.deepEqual(
      JSON.parse(result),
      ["afternoon", "afternoon", "evening", "late", "late"],
      timezone,
    );
  }
});

test("duplicate query keys use their first value, matching URLSearchParams restoration", () => {
  const state = readPreviewUrl(
    "?view=map&view=discover&area=insa&area=jongno&lang=zh&lang=ko&slot=lunch&slot=late&day=2&day=5&q=first&q=second&space=retro&space=hanok",
    now,
    null,
  );
  assert.equal(state.view, "map");
  assert.equal(state.area, "insadong");
  assert.equal(state.language, "zh");
  assert.equal(state.slot, "lunch");
  assert.equal(state.day, 2);
  assert.equal(state.query, "first");
  assert.deepEqual(state.spaces, ["retro"]);
});

test("course map URLs recover the departure, seed, previous stores and suffix selections", async () => {
  const { readCourseLink, writeCourseLink } =
    await import("../src/features/discovery/state/course-url.ts");
  const link = {
    seed: Number.MAX_SAFE_INTEGER,
    datasetId: "2025-12-published",
    visitDate: "2026-11-27",
    startSlot: "lunch" as const,
    origin: { lat: 37.5804, lng: 126.9849 },
    previousStopIds: ["41", "42"],
    replacements: [{ slot: "evening" as const, excludeIds: ["44", "55"] }],
  };
  const params = new URLSearchParams("view=map&layer=course");
  writeCourseLink(params, link);
  assert.deepEqual(readCourseLink(params), link);
  assert.deepEqual(
    readPreviewUrl(params.toString(), now, null).courseLink,
    link,
  );
  for (const [lat, lng] of [
    ["", "126.9849"],
    ["91", "126.9849"],
    ["37.5804", "-181"],
  ]) {
    params.set("courseLat", lat);
    params.set("courseLng", lng);
    assert.equal(readCourseLink(params)?.origin, undefined);
  }
  for (const previousStopIds of [
    "",
    "0,42",
    "9007199254740992",
    "1,2,3,4,5,6,7",
  ]) {
    params.set("previousStopIds", previousStopIds);
    assert.equal(readCourseLink(params)?.previousStopIds, undefined);
  }
  params.delete("layer");
  assert.equal(
    readPreviewUrl(params.toString(), now, null).courseLink,
    undefined,
  );
});

test("course links preserve valid place IDs while dropping invalid ones", async () => {
  const { readCourseLink, writeCourseLink } =
    await import("../src/features/discovery/state/course-url.ts");
  const params = new URLSearchParams();
  const maxId = String(Number.MAX_SAFE_INTEGER);
  writeCourseLink(params, {
    seed: 7,
    previousStopIds: ["0", "42", "-3", maxId],
    replacements: [
      { slot: "lunch", excludeIds: ["-1"] },
      { slot: "evening", excludeIds: ["55", "9007199254740992"] },
    ],
  });
  assert.equal(params.get("previousStopIds"), `42,${maxId}`);
  assert.equal(params.get("courseChanges"), "evening:55");
  const restored = readCourseLink(params);
  assert.deepEqual(restored?.previousStopIds, ["42", maxId]);
  assert.deepEqual(restored?.replacements, [
    { slot: "evening", excludeIds: ["55"] },
  ]);
});
