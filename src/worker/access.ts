import type { MiddlewareHandler } from "hono";
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";
import type { Bindings } from "./env";

declare module "hono" {
  interface ContextVariableMap {
    accessEmail: string;
  }
}

const jwksByTeam = new Map<string, JWTVerifyGetKey>();

function remoteKeys(teamDomain: string): JWTVerifyGetKey {
  let keys = jwksByTeam.get(teamDomain);
  if (!keys) {
    keys = createRemoteJWKSet(new URL(`https://${teamDomain}/cdn-cgi/access/certs`));
    jwksByTeam.set(teamDomain, keys);
  }
  return keys;
}

/**
 * Defense in depth behind Cloudflare Access (SPEC §8): verifies `Cf-Access-Jwt-Assertion`.
 * Fails closed: missing config or an invalid token returns 401.
 */
export function accessMiddleware(opts: { getKey?: JWTVerifyGetKey } = {}): MiddlewareHandler<{ Bindings: Bindings }> {
  return async (c, next) => {
    const { ACCESS_DEV_BYPASS, ACCESS_AUD } = c.env;
    if (ACCESS_DEV_BYPASS === "1") {
      c.set("accessEmail", "dev@localhost");
      return next();
    }

    // Accept "team.cloudflareaccess.com" as well as a pasted "https://team.cloudflareaccess.com/".
    const teamDomain = (c.env.ACCESS_TEAM_DOMAIN ?? "").trim().replace(/^https?:\/\//, "").replace(/\/+$/, "");
    const token = c.req.header("Cf-Access-Jwt-Assertion");
    if (!token || !teamDomain || !ACCESS_AUD) {
      return c.json({ error: "unauthorized" }, 401);
    }

    try {
      const { payload } = await jwtVerify(token, opts.getKey ?? remoteKeys(teamDomain), {
        issuer: `https://${teamDomain}`,
        audience: ACCESS_AUD,
      });
      c.set("accessEmail", typeof payload.email === "string" ? payload.email : "");
    } catch {
      return c.json({ error: "unauthorized" }, 401);
    }
    return next();
  };
}
