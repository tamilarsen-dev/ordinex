import { zValidator } from "@hono/zod-validator";
import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { ZodType } from "zod";

/** zValidator with one error shape: 400 { error: "invalid_request", issues }. */
export function validate<T extends ZodType, Target extends "json" | "query" | "param">(target: Target, schema: T) {
  return zValidator(target, schema, (result, c) => {
    if (!result.success) {
      return c.json({ error: "invalid_request", issues: result.error.issues }, 400);
    }
  });
}

export function apiError(c: Context, status: ContentfulStatusCode, error: string) {
  return c.json({ error }, status);
}
