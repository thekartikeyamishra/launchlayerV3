import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "AI demand board: what people want built",
  description: "Real requests for AI tools that do not exist yet, ranked by real votes. Post what you need, or find something worth building.",
  alternates: { canonical: "/demand" },
};

export default function DemandLayout({ children }: { children: React.ReactNode }) {
  return children;
}
