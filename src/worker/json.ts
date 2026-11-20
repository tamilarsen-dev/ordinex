type SnakeKey<S extends string> = S extends `${infer H}${infer T}`
  ? `${H extends Uppercase<H> ? (H extends Lowercase<H> ? H : `_${Lowercase<H>}`) : H}${SnakeKey<T>}`
  : S;

export type Snake<T> = { [K in keyof T as K extends string ? SnakeKey<K> : K]: T[K] };

/** Database row (camelCase) → API JSON (snake_case, as in the spec). */
export function snake<T extends object>(row: T): Snake<T> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) out[k.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`)] = v;
  return out as Snake<T>;
}

/** API JSON (snake_case) → database fields (camelCase). Only keys present are copied. */
export function camel(input: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input)) {
    if (v !== undefined) out[k.replace(/_([a-z])/g, (_m, c: string) => c.toUpperCase())] = v;
  }
  return out;
}
