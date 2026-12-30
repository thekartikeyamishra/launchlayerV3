// File: src/components/Lamps.tsx
// Purpose: One lamp for each real person who needs something. A lamp never lights for any other reason.
import { TELL_AT } from "@/lib/gaps";

export default function Lamps({ count, waiting = false, dark = false, size = 22 }: { count: number; /** This person tapped, but is not counted until they join. */ waiting?: boolean; dark?: boolean; size?: number }) {
  return (
    <span role="img" aria-label={`${count} ${count === 1 ? "person needs" : "people need"} this. Builders are told at ${TELL_AT}.`} className={`lamps ${dark ? "lamps-dark" : ""}`} style={{ "--lamp": `${size}px` } as React.CSSProperties}>
      {Array.from({ length: TELL_AT }, (_, i) => <span key={i} className={i < count ? "lamp lamp-on" : waiting && i === count ? "lamp lamp-wait" : "lamp"} style={i < count ? { animationDelay: `${Math.min(i, 9) * 45}ms` } : undefined} />)}
    </span>
  );
}
