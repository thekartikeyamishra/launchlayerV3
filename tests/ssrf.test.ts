import { expect, it, vi } from "vitest";
import { safeFetch } from "@/lib/server/safe-fetch";

// A public-looking name whose DNS answer includes a private address (DNS rebinding).
vi.mock("node:dns", () => ({ lookup: (_h: string, _o: unknown, cb: (e: null, a: Array<{ address: string; family: number }>) => void) => cb(null, [{ address: "93.184.216.34", family: 4 }, { address: "169.254.169.254", family: 4 }]) }));

it("refuses a public name that resolves to a private address", async () => {
  await expect(safeFetch("https://rebind.example.org/")).rejects.toThrow("That address is not public");
});
