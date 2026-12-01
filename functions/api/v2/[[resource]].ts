import { handleOdysseyProxy } from "../../../server/odyssey-proxy";
import type { PlaceServerEnv } from "../../../server/place-request";

/** Use the visitor address assigned by the Pages runtime. */
export function onRequest({
  request,
  env,
}: {
  request: Request;
  env: PlaceServerEnv;
}) {
  return handleOdysseyProxy(
    request,
    env,
    request.headers.get("CF-Connecting-IP"),
  );
}
