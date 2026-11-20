/** Worker bindings: generated `Env` (wrangler.jsonc) plus secrets set with `wrangler secret put`. */
export type Bindings = Env & {
  VAPID_PUBLIC_KEY: string;
  VAPID_PRIVATE_KEY: string;
  VAPID_SUBJECT: string;
  ACCESS_TEAM_DOMAIN: string;
  ACCESS_AUD: string;
  /** Local development only (`.dev.vars`). Skips the Access JWT check when "1". */
  ACCESS_DEV_BYPASS?: string;
};

export type AppEnv = { Bindings: Bindings };
