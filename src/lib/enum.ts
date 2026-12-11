/**
 * Type guard that checks whether `value` is one of the values of a
 * string enum object (e.g. a Prisma enum such as `Role`).
 */
export function isEnumValue<T extends Record<string, string>>(
  enumObj: T,
  value: unknown,
): value is T[keyof T] {
  return typeof value === "string" && Object.values(enumObj).includes(value);
}
