/** Side effects the app needs, injectable for tests. */
export type Deps = { fetchFn: typeof fetch; now: () => Date };

export const defaultDeps: Deps = {
  fetchFn: (input, init) => fetch(input, init),
  now: () => new Date(),
};
