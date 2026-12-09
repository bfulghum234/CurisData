import { createSessionCookie, hasSession } from "./session.js";

function json(payload, status = 200, headers = {}) {
  return Response.json(payload, {
    status,
    headers: { "Cache-Control": "no-store", ...headers }
  });
}

export async function onRequest({ request, env }) {
  if (request.method === "GET") {
    if (!(await hasSession(request, env))) {
      return json({ success: false, error: "Sign in required" }, 401);
    }
    return json({
      success: true,
      googleMapsApiKey: env.GOOGLE_MAPS_API_KEY || "",
      censusApiKey: env.CENSUS_API_KEY || ""
    });
  }

  if (request.method !== "POST") {
    return json({ success: false, error: "Method not allowed" }, 405, { Allow: "GET, POST" });
  }
  const origin = request.headers.get("Origin");
  if (origin && origin !== new URL(request.url).origin) {
    return json({ success: false, error: "Sign in from this site" }, 403);
  }

  const body = await request.json().catch(() => null);
  if (typeof body?.username !== "string" || typeof body?.password !== "string") {
    return json({ success: false, error: "Invalid request body" }, 400);
  }
  if (!env.DEMO_USERNAME || !env.DEMO_PASSWORD) {
    return json({ success: false, error: "Login is unavailable" }, 503);
  }
  if (body.username !== env.DEMO_USERNAME || body.password !== env.DEMO_PASSWORD) {
    return json({ success: false, error: "Invalid credentials" }, 401);
  }

  return json({ success: true }, 200, {
    "Set-Cookie": await createSessionCookie(request, env)
  });
}
