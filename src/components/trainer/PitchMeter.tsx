"use client";

import { useMemo } from "react";

interface PitchMeterProps {
  centsOff: number;
  isActive: boolean;
}

export default function PitchMeter({ centsOff, isActive }: PitchMeterProps) {
  const clamped = Math.max(-50, Math.min(50, centsOff));
  const pct = ((clamped + 50) / 100) * 100;

  const color = useMemo(() => {
    const abs = Math.abs(clamped);
    if (abs <= 15) return "#7fff6e";
    if (abs <= 35) return "#ffd96e";
    return "#ff6b6b";
  }, [clamped]);

  const fillWidth = Math.abs(clamped) / 50 * 50; // 0-50% of bar width

  return (
    <div className="w-full max-w-md mx-auto">
      {/* Labels */}
      <div className="flex justify-between text-xs mb-1" style={{ color: "#555570" }}>
        <span>-50¢ flat</span>
        <span style={{ color }}>
          {isActive
            ? Math.abs(clamped) <= 15
              ? "in tune"
              : `${clamped > 0 ? "+" : ""}${Math.round(clamped)}¢`
            : "—"}
        </span>
        <span>+50¢ sharp</span>
      </div>

      {/* Track */}
      <div
        className="relative h-6 rounded-full overflow-hidden"
        style={{ backgroundColor: "#12121a", border: "1px solid #1e1e2e" }}
      >
        {/* Center line */}
        <div
          className="absolute top-0 bottom-0 w-px"
          style={{ left: "50%", backgroundColor: "#555570" }}
        />

        {/* Fill bar from center */}
        {isActive && (
          <div
            className="absolute top-1 bottom-1 rounded-full transition-all duration-100"
            style={{
              backgroundColor: color,
              opacity: 0.35,
              left: clamped < 0 ? `${50 - fillWidth}%` : "50%",
              width: `${fillWidth}%`,
            }}
          />
        )}

        {/* Needle */}
        <div
          className="absolute top-0 bottom-0 w-1 rounded-full transition-all duration-100"
          style={{
            left: `calc(${pct}% - 2px)`,
            backgroundColor: isActive ? color : "#555570",
            boxShadow: isActive ? `0 0 8px ${color}` : "none",
          }}
        />
      </div>
    </div>
  );
}
