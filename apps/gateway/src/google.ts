import { createRemoteJWKSet, type JWTVerifyGetKey, jwtVerify } from "jose";
import type { GoogleAccount } from "./app.ts";

const googleKeys = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));

/**
 * What Google's own token says about an account. Firebase's token leaves out the Workspace. Which app
 * the token was made for doesn't matter: the gateway only believes it about who has just signed in.
 */
export async function readGoogleToken(
  token: string,
  keys: JWTVerifyGetKey = googleKeys,
): Promise<GoogleAccount> {
  const { payload } = await jwtVerify(token, keys, {
    issuer: ["https://accounts.google.com", "accounts.google.com"],
    algorithms: ["RS256"],
    requiredClaims: ["sub", "exp"],
  });
  return { sub: payload.sub, email: payload["email"], hd: payload["hd"] };
}
