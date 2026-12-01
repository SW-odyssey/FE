import type { DiscoveryLanguage } from "../model.ts";
import { getV2Data } from "./v2-client.ts";

/** Google Maps source labels and URLs returned with the grounded text. */
export type PlaceSummary = {
  summary: string;
  sources: { name: string; url: string }[];
};

/** Return the attributed BE summary, or null when no grounded summary exists. */
export async function getPlaceSummary(
  id: string,
  language: DiscoveryLanguage,
  signal?: AbortSignal,
): Promise<PlaceSummary | null> {
  const { summary, sources } = await getV2Data<
    Omit<PlaceSummary, "summary"> & { summary: string | null }
  >(
    `places/${encodeURIComponent(id)}/summary`,
    signal,
    new URLSearchParams({ lang: language }),
  );
  return summary ? { summary, sources } : null;
}
