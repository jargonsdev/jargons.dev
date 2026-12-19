import { exchangeAuthorizationCode } from "../../../../lib/actions/do-auth.js";

/**
 * GitHub OAuth Callback route handler
 * @param {import("astro").APIContext} context
 */
export async function GET({ url: { searchParams }, cookies, redirect }) {
  const code = searchParams.get("code");
  const state = searchParams.get("state");

  if (!code || !state) {
    return new Response(null, { status: 400 });
  }

  const pathState = state.split("|").find((entry) => entry.startsWith("path:"));
  const path = pathState?.slice("path:".length);
  const returnPath = path?.startsWith("/") ? path : "/";

  const accessToken = await exchangeAuthorizationCode(code, cookies);
  if (!accessToken) return redirect("/login");

  return redirect(returnPath);
}
