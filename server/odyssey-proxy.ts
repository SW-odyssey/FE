import {
  isLocalPlaceRequest,
  odysseyRequestHeaders,
  readPlaceConfig,
  type PlaceServerEnv,
} from "./place-request.ts";

const publicPath =
  /^\/api\/v2\/(?:meta|recommendations|area-recommendations|course-recommendations|place-search|places\/[1-9]\d{0,15}(?:\/summary)?|cells\/\d+\/visit-pattern)$/;

function fail(status: number, code: string, headers?: HeadersInit) {
  return Response.json(
    { success: false, data: null, error: { code } },
    { status, headers },
  );
}

/** Forward an existing public v2 GET, adding locally configured origin headers. */
export async function handleOdysseyProxy(
  request: Request,
  env: PlaceServerEnv,
  cloudflareClientIp?: string | null,
): Promise<Response> {
  if (request.method !== "GET")
    return fail(405, "METHOD_NOT_ALLOWED", { Allow: "GET" });
  const url = new URL(request.url);
  if (!publicPath.test(url.pathname)) return fail(404, "NOT_FOUND");

  const config = readPlaceConfig(env);
  if (!config) return fail(500, "PROXY_CONFIG_INVALID");
  if (!isLocalPlaceRequest(request, url, config.allowedHosts))
    return fail(404, "NOT_FOUND");

  const upstreamUrl = new URL(url.pathname + url.search, config.apiOrigin);
  try {
    const upstream = await fetch(upstreamUrl, {
      headers: odysseyRequestHeaders(env, cloudflareClientIp),
      redirect: "manual",
      signal: request.signal,
    });
    if (upstream.status >= 300 && upstream.status < 400)
      return fail(502, "ODYSSEY_UNAVAILABLE");

    const headers = new Headers({ "Cache-Control": "no-store" });
    for (const name of ["Content-Type", "Retry-After"]) {
      const value = upstream.headers.get(name);
      if (value) headers.set(name, value);
    }
    return new Response(upstream.body, { status: upstream.status, headers });
  } catch {
    return fail(502, "ODYSSEY_UNAVAILABLE");
  }
}
