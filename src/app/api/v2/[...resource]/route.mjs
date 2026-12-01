import { handleOdysseyProxy } from "../../../../../server/odyssey-proxy.ts";

export const dynamic = "force-dynamic";

export function GET(request) {
  return handleOdysseyProxy(request, process.env);
}
