const SESSION_SECONDS = 8 * 60 * 60;
const encoder = new TextEncoder();

function cookieName(request) {
  return new URL(request.url).protocol === "https:" ? "__Host-curis_session" : "curis_session";
}

function signingKey(env) {
  // Use the existing shared credentials so changing either invalidates prior sessions.
  const secret = JSON.stringify(["CurisData+ session v1", env.DEMO_USERNAME, env.DEMO_PASSWORD]);
  return crypto.subtle.importKey(
    "raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]
  );
}

export async function createSessionCookie(request, env) {
  const expiry = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
  const signature = await crypto.subtle.sign("HMAC", await signingKey(env), encoder.encode(String(expiry)));
  const hex = Array.from(new Uint8Array(signature), byte => byte.toString(16).padStart(2, "0")).join("");
  const token = `${expiry}.${hex}`;
  const name = cookieName(request);
  const secure = name.startsWith("__Host-") ? "; Secure" : "";
  return `${name}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_SECONDS}${secure}`;
}

export async function hasSession(request, env) {
  if (!env.DEMO_USERNAME || !env.DEMO_PASSWORD) return false;

  const prefix = `${cookieName(request)}=`;
  const cookie = request.headers.get("Cookie")?.split(";").map(value => value.trim())
    .find(value => value.startsWith(prefix));
  const token = cookie?.slice(prefix.length);
  if (!token || !/^\d{1,12}\.[0-9a-f]{64}$/.test(token)) return false;

  const [expiry, signature] = token.split(".");
  if (Number(expiry) <= Math.floor(Date.now() / 1000)) return false;

  const bytes = Uint8Array.from(signature.match(/../g), hex => Number.parseInt(hex, 16));
  return crypto.subtle.verify("HMAC", await signingKey(env), bytes, encoder.encode(expiry));
}
