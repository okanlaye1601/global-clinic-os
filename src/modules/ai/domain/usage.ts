export type UsageLimitCheck = {
  currentRequests: number;
  softLimit: number;
  hardLimit: number;
};

export function evaluateUsageLimit(input: UsageLimitCheck) {
  if (input.currentRequests >= input.hardLimit) return { allowed: false, level: "hard" as const };
  if (input.currentRequests >= input.softLimit) return { allowed: true, level: "soft" as const };
  return { allowed: true, level: "ok" as const };
}

export function aiUsagePeriod(date = new Date()) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}
