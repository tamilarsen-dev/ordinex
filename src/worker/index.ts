import { Hono } from "hono";
import { accessMiddleware } from "./access";
import { defaultDeps, type Deps } from "./deps";
import type { AppEnv } from "./env";
import { checkinRoutes } from "./routes/checkins";
import { exportRoutes } from "./routes/export";
import { offRoutes } from "./routes/off";
import { planRoutes } from "./routes/plan";
import { pushRoutes } from "./routes/push";
import { reviewRoutes } from "./routes/reviews";
import { routineRoutes } from "./routes/routines";
import { sessionRoutes } from "./routes/sessions";
import { meRoutes, settingsRoutes } from "./routes/settings";
import { statsRoutes } from "./routes/stats";
import { todayRoutes } from "./routes/today";

export function createApp(deps: Deps = defaultDeps) {
  const app = new Hono<AppEnv>()
    .basePath("/api")
    .use("*", accessMiddleware())
    .get("/health", (c) => c.json({ ok: true }))
    .route("/me", meRoutes())
    .route("/settings", settingsRoutes(deps))
    .route("/sessions", sessionRoutes(deps))
    .route("/routines", routineRoutes(deps))
    .route("/plan", planRoutes(deps))
    .route("/today", todayRoutes(deps))
    .route("/checkins", checkinRoutes(deps))
    .route("/reviews", reviewRoutes(deps))
    .route("/off", offRoutes(deps))
    .route("/stats", statsRoutes(deps))
    .route("/export.csv", exportRoutes(deps))
    .route("/push", pushRoutes(deps));
  return app;
}

export type AppType = ReturnType<typeof createApp>;

export default createApp();
