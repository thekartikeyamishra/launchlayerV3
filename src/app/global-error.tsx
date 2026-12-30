"use client";
// File: src/app/global-error.tsx
// Purpose: Shown only if the site frame itself fails, so it cannot rely on our styles.
export default function GlobalError({ reset }: { reset: () => void }) {
  return <html lang="en"><body style={{ fontFamily: "system-ui", margin: "15vh auto", maxWidth: 480, padding: 20 }}><h1>LaunchLayer did not load</h1><p>Something went wrong on our side. Please try again.</p><button type="button" onClick={reset} style={{ padding: "10px 16px" }}>Try again</button></body></html>;
}
