/** Typed client for the Worker API. JSON in, JSON out; one error type. */

export class ApiError extends Error {
  constructor(
    readonly status: number,
    /** The server's `error` code, or "network" / "login_expired" / "unknown". */
    readonly code: string,
  ) {
    super(code);
    this.name = "ApiError";
  }
}

export type ApiInit = { method?: string; body?: unknown };
export type Api = <T = unknown>(path: string, init?: ApiInit) => Promise<T>;

export function createApi(fetchFn: typeof fetch = (i, o) => fetch(i, o)): Api {
  return async <T>(path: string, init: ApiInit = {}): Promise<T> => {
    let res: Response;
    try {
      res = await fetchFn(`/api${path}`, {
        method: init.method ?? "GET",
        credentials: "include",
        // An expired Cloudflare Access session answers with a redirect to its login page.
        redirect: "manual",
        headers: init.body === undefined ? {} : { "content-type": "application/json" },
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
      });
    } catch {
      throw new ApiError(0, "network");
    }
    if ((res.type as string) === "opaqueredirect" || (res.status >= 300 && res.status < 400) || res.status === 0) {
      throw new ApiError(res.status, "login_expired");
    }
    if (res.status === 204) return null as T;
    const isJson = res.headers.get("content-type")?.includes("application/json") ?? false;
    if (!isJson) throw new ApiError(res.status, "login_expired");
    const body = (await res.json()) as unknown;
    if (!res.ok) {
      const code = (body as { error?: unknown } | null)?.error;
      throw new ApiError(res.status, typeof code === "string" ? code : "unknown");
    }
    return body as T;
  };
}

export const api = createApi();

/** A sentence for the person, from an ApiError (or anything else). */
export function errorText(err: unknown): string {
  if (!(err instanceof ApiError)) return "Something went wrong. Try again.";
  switch (err.code) {
    case "network":
      return "You're offline. Check your connection and try again.";
    case "login_expired":
      return "Your login expired. Reload the app to sign in again.";
    case "future_date":
      return "That day hasn't started yet.";
    case "archived_routine":
      return "This routine is archived.";
    case "invalid_request":
      return "Some fields aren't valid. Check them and try again.";
    default:
      return "Couldn't save. Try again.";
  }
}
