import { hasSession } from "./session.js";

const LIVE_PAGES = new Set([
  "/demo_report_map",
  "/specialty_demand_live",
  "/specialty_demand_preview",
  "/specialty_county_report",
  "/urgent_care_live"
]);
const LIVE_APIS = new Set([
  "/api/neighborhood-summary",
  "/api/places-aggregate",
  "/api/report-basemap",
  "/api/report-boundaries",
  "/api/county-boundaries",
  "/api/report-location",
  "/api/specialty-demographics",
  "/api/urgent-care"
]);

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  let path;
  try {
    const decoded = decodeURIComponent(url.pathname).replace(/[/\\]+/g, "/");
    path = new URL(url.origin + decoded).pathname.replace(/\/+$/, "").toLowerCase();
  } catch {
    return new Response("Invalid URL", { status: 400 });
  }
  const isLivePage = LIVE_PAGES.has(path.replace(/\.html$/, ""));
  const isLiveData = LIVE_APIS.has(path) || path.startsWith("/data/") ||
    /^\/reports\/(meps-|acs2024-)/.test(path);

  if (!isLivePage && !isLiveData) return context.next();

  const headers = { "Cache-Control": "private, no-store" };
  if (!(await hasSession(request, env))) {
    if (isLivePage) {
      return new Response(null, { status: 302, headers: { ...headers, Location: "/?login=1" } });
    }
    return Response.json({ error: "Sign in required" }, { status: 401, headers });
  }

  const upstream = await context.next();
  const response = new Response(upstream.body, upstream);
  response.headers.set("Cache-Control", headers["Cache-Control"]);
  return response;
}
