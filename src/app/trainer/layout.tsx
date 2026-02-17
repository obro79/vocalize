import type { Metadata } from "next";
import { Space_Mono, Syne } from "next/font/google";

const spaceMono = Space_Mono({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--font-space-mono",
  display: "swap",
});

const syne = Syne({
  subsets: ["latin"],
  weight: ["400", "700", "800"],
  variable: "--font-syne",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Pitch Trainer",
  description:
    "12-week singing voice program with real-time pitch feedback and structured exercises.",
};

export default function TrainerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div
      className={`${spaceMono.variable} ${syne.variable}`}
      style={{
        ["--bg" as string]: "#0a0a0f",
        ["--surface" as string]: "#12121a",
        ["--border" as string]: "#1e1e2e",
        ["--accent" as string]: "#7fff6e",
        ["--accent2" as string]: "#ff6b6b",
        ["--accent3" as string]: "#6eb5ff",
        ["--text" as string]: "#e8e8f0",
        ["--muted" as string]: "#555570",
      }}
    >
      {/* Grid background */}
      <div
        className="fixed inset-0 pointer-events-none z-0"
        style={{
          backgroundImage:
            "linear-gradient(rgba(127,255,110,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(127,255,110,0.03) 1px, transparent 1px)",
          backgroundSize: "40px 40px",
        }}
      />

      <div
        className="min-h-screen flex flex-col items-center px-4 py-6 relative z-[1]"
        style={{
          background: "var(--bg)",
          color: "var(--text)",
          fontFamily: "var(--font-space-mono), monospace",
        }}
      >
        <div className="w-full max-w-[680px]">{children}</div>
      </div>
    </div>
  );
}
