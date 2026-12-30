// File: src/lib/rest-guard.ts
// Purpose: Public pages read the database over plain web requests. When one fails, the next 20 seconds
// use what we already have instead of making every visitor wait for the same failure.
let until = 0;
export const resting = (): boolean => Date.now() < until;
export const failed = (): void => { until = Date.now() + 20_000; };
