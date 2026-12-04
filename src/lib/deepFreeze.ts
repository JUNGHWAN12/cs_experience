/**
 * Recursively freezes objects and arrays in place while skipping functions
 * and guarding against cyclic references.
 */
export function deepFreeze<T>(value: T, seen = new WeakSet<object>()): T {
  if (value === null || typeof value !== 'object') {
    return value;
  }

  const obj = value as object;
  if (seen.has(obj)) {
    return value;
  }
  seen.add(obj);

  const record = value as Record<PropertyKey, unknown>;
  for (const key of Reflect.ownKeys(obj)) {
    const child = record[key];
    if (child !== null && typeof child === 'object') {
      deepFreeze(child, seen);
    }
  }

  return Object.freeze(value);
}
