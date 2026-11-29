import type {
  AreaId,
  DiscoveryArea,
  DiscoveryLanguage,
  VisitSlot,
} from "./model";
export const LANGUAGE_KEY = "local-seoul-language-v1";
/** FE translations for server area IDs. Unknown IDs fall back to the server name. */
export const areaLabels: Record<
  DiscoveryLanguage,
  Record<
    "all" | "jongno" | "ikseon" | "insadong" | "euljiro" | "myeongdong",
    string
  >
> = {
  en: {
    all: "All areas",
    jongno: "Jongno",
    ikseon: "Ikseon-dong",
    insadong: "Insadong",
    euljiro: "Euljiro",
    myeongdong: "Myeongdong",
  },
  ko: {
    all: "전체 지역",
    jongno: "종로",
    ikseon: "익선동",
    insadong: "인사동",
    euljiro: "을지로",
    myeongdong: "명동",
  },
  ja: {
    all: "すべてのエリア",
    jongno: "鍾路",
    ikseon: "益善洞",
    insadong: "仁寺洞",
    euljiro: "乙支路",
    myeongdong: "明洞",
  },
  zh: {
    all: "全部区域",
    jongno: "钟路",
    ikseon: "益善洞",
    insadong: "仁寺洞",
    euljiro: "乙支路",
    myeongdong: "明洞",
  },
};
/** Area IDs offered when no server metadata is used, such as the /guide preview. */
export const fallbackAreaIds: readonly AreaId[] = [
  "jongno",
  "ikseon",
  "insadong",
  "euljiro",
  "myeongdong",
];
/**
 * @param area A server area ID or `all`
 * @param language UI language
 * @param serverName The Korean `areas[].name` from metadata, used for new IDs
 * @returns A display name; never an empty string for a known or named area
 */
export function areaLabel(
  area: DiscoveryArea,
  language: DiscoveryLanguage,
  serverName?: string,
): string {
  return (
    (areaLabels[language] as Record<string, string>)[area] ?? serverName ?? area
  );
}
/** Legacy URL area values from before the server area IDs (#77). */
const legacyAreas: Record<string, DiscoveryArea> = {
  insa: "insadong",
  eulji: "euljiro",
  bukchon: "all",
};
/**
 * @param value The `area` URL value
 * @returns A known server area ID. Old `insa`/`eulji` links move to the server
 * IDs; Bukchon, which the service does not cover, and unknown values open all
 * areas. Whether the ID is still published is checked against the metadata.
 */
export function readAreaParam(value: string | null): DiscoveryArea {
  if (!value) return "all";
  const legacy = legacyAreas[value];
  if (legacy) return legacy;
  return fallbackAreaIds.includes(value) ? value : "all";
}
export const slotLabels = {
  en: {
    lunch: "Lunch",
    afternoon: "Afternoon",
    evening: "Evening",
    late: "Late night",
  },
  ko: { lunch: "점심", afternoon: "오후", evening: "저녁", late: "심야" },
  ja: { lunch: "昼食", afternoon: "午後", evening: "夕方", late: "深夜" },
  zh: { lunch: "午间", afternoon: "下午", evening: "傍晚", late: "深夜" },
};
export type Modal = "area" | "filters" | "time" | "menu" | null;
export type VisitTimeChoice = {
  autoTime: boolean;
  day: number;
  slot: VisitSlot;
};
/** Radius of GET /api/v2/recommendations around the sent point (BE contract). */
export const nearbyRadiusMeters = 300;
/**
 * @param clock Current instant
 * @param next The next slot window that has data
 * @param slotName Localized name of that slot
 * @param language UI language
 * @returns A notice that the current time has no data and which slot is shown
 */
export function formatClosedTime(
  clock: Date,
  next: { from: string; toExclusive: string },
  slotName: string,
  language: DiscoveryLanguage,
): string {
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Seoul",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(clock);
  const hours = `${next.from}–${next.toExclusive}`;
  return {
    en: `No visit data at ${time}. Showing ${slotName.toLowerCase()} (${hours}).`,
    ko: `지금(${time})은 방문 데이터가 없는 시간이에요. ${slotName}(${hours}) 추천을 보여 드려요.`,
    ja: `現在（${time}）は来訪データがない時間帯です。${slotName}（${hours}）のおすすめを表示しています。`,
    zh: `当前（${time}）没有到访数据。正在显示${slotName}（${hours}）的推荐。`,
  }[language];
}
