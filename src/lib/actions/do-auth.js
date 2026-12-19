import app from "../octokit/app.js";
import { decrypt, encrypt } from "../utils/crypto.js";
import {
  isObjectEmpty as isStateEmpty,
  resolveCookieExpiryDate,
} from "../utils/index.js";

/**
 * Exchange an OAuth authorization code and persist the access token.
 * @param {string} code
 * @param {import("astro").APIContext["cookies"] | import("astro").AstroGlobal["cookies"]} cookies
 * @returns {Promise<string | null>}
 */
export async function exchangeAuthorizationCode(code, cookies) {
  try {
    const auth = await app.oauth.exchangeWebFlowCode(code);
    const accessToken = auth.get("access_token");

    if (!accessToken) return null;

    cookies.set("jargonsdevToken", accessToken, {
      expires: resolveCookieExpiryDate(Number(auth.get("expires_in") || 28800)),
      path: "/",
      encode: (value) => encrypt(value),
    });

    return accessToken;
  } catch (error) {
    console.error("GitHub OAuth code exchange failed:", error);
    return null;
  }
}

/**
 * Authentication action with GitHub OAuth
 * @param {import("astro").AstroGlobal} astroGlobal
 */
export default async function doAuth(astroGlobal) {
  const {
    url: { searchParams },
    cookies,
  } = astroGlobal;
  const code = searchParams.get("code");
  const storedAccessToken = cookies.get("jargonsdevToken", {
    decode: (value) => decrypt(value),
  });

  /**
   * Generate OAuth Url to start authorization flow
   * @todo improvement: store `state` in cookie for later retrieval/comparison with auth `state` in `github/oauth/callback`
   * @param {{ path: string }} state
   */
  function getAuthUrl(state) {
    let parsedState = "";

    if (!isStateEmpty(state)) {
      if (state.path) parsedState += `path:${state.path}`;
      const otherStates = String(
        Object.keys(state)
          .filter((key) => key !== "path")
          .map((key) => key + ":" + state[key])
          .join("|"),
      );
      if (otherStates.length > 0) parsedState += `|${otherStates}`;
    }

    const { url } = app.oauth.getWebFlowAuthorizationUrl({
      state: parsedState,
    });

    return url;
  }

  try {
    const accessToken = code
      ? await exchangeAuthorizationCode(code, cookies)
      : storedAccessToken?.value;

    if (!accessToken) throw new Error("No GitHub access token available");

    const userOctokit = app.getUserOctokit({ token: accessToken });
    const { data } = await userOctokit.request("GET /user");

    return {
      getAuthUrl,
      isAuthed: true,
      authedData: data,
    };
  } catch (error) {
    return {
      getAuthUrl,
      isAuthed: false,
      authedData: null,
    };
  }
}
