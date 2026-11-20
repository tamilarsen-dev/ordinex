import { Hono } from "hono";
import { accessMiddleware } from "./access";
import { defaultDeps, type Deps } from "./deps";
import type { AppEnv } from "./env";
import { pushRoutes } from "./routes/push";
import { spikeRoutes } from "./routes/spike";

export function createApp(deps: Deps = defaultDeps) {
  const app = new Hono<AppEnv>().basePath("/api");
  app.use("*", accessMiddleware());
  app.get("/health", (c) => c.json({ ok: true }));
  app.route("/push", pushRoutes(deps));
  app.route("/spike", spikeRoutes());
  return app;
}

export default createApp();
