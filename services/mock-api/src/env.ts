export function parsePort(value: string | undefined, fallback = 4000): number {
  if (!value) return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0 || parsed > 65535) {
    throw new Error(`Invalid PORT value: ${value}`);
  }
  return parsed;
}

export function parseCorsOrigin(value: string | undefined): string {
  return value && value.trim().length > 0 ? value : "*";
}
