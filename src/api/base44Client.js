import { createClient, getAccessToken } from "@base44/sdk";

const APP_ID = "6a62f603c1dbaee5c93a8b96";
/** API + OAuth host. loginWithProvider uses `${appBaseUrl}/api/apps/auth/login`. */
const API = "https://base44.app";
/**
 * Base44-hosted site. Auth redirects (Google from_url) must land on a
 * Base44-recognized domain — free plan can't attach custom/Vercel hosts.
 */
export const APP_HOST = "https://countersign-c93a8b96.base44.app";

const token = typeof window !== "undefined" ? getAccessToken() : null;

export const base44 = createClient({
  appId: APP_ID,
  serverUrl: API,
  appBaseUrl: API,
  token: token || undefined,
  requiresAuth: false,
});

export function isExternalHost() {
  if (typeof window === "undefined") return false;
  const host = window.location.hostname;
  return !(
    host.endsWith(".base44.app") ||
    host === "localhost" ||
    host === "127.0.0.1"
  );
}

/** Canonical app host — OAuth only returns to *.base44.app on the free plan. */
export function redirectToCanonical() {
  if (typeof window === "undefined") return;
  const target = APP_HOST + window.location.pathname + window.location.search;
  window.location.replace(target);
}

/**
 * App-user Google OAuth (not platform /login).
 * Always return to APP_HOST (never a Vercel/custom from_url).
 */
export function goGoogleLogin() {
  const path =
    typeof window !== "undefined"
      ? window.location.pathname + window.location.search
      : "/";
  base44.auth.loginWithProvider("google", `${APP_HOST}${path || "/"}`);
}

export function goAuthHost() {
  window.location.href = `${APP_HOST}/`;
}

export function logout() {
  base44.auth.logout("/");
}
