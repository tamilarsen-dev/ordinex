/** Side effects the app needs, injectable for tests. */
export type Deps = { fetchFn: typeof fetch };

export const defaultDeps: Deps = { fetchFn: (input, init) => fetch(input, init) };
