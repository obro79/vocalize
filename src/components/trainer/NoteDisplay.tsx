"use client";

interface NoteDisplayProps {
  note: string;
  freq: number;
  hint?: string;
  onPlay: () => void;
  isPlaying: boolean;
}

export default function NoteDisplay({ note, freq, hint, onPlay, isPlaying }: NoteDisplayProps) {
  return (
    <div
      className="rounded-lg p-5 text-center"
      style={{
        backgroundColor: "#12121a",
        border: "1px solid #1e1e2e",
        borderTopColor: "#7fff6e",
        borderTopWidth: 3,
      }}
    >
      {/* Note name */}
      <div
        className="text-5xl font-bold mb-1"
        style={{ color: "#7fff6e", fontFamily: "Syne, sans-serif" }}
      >
        {note}
      </div>

      {/* Frequency */}
      <div className="text-sm mb-3" style={{ color: "#555570" }}>
        {freq.toFixed(1)} Hz
      </div>

      {/* Hint */}
      {hint && (
        <div className="text-xs mb-4" style={{ color: "#6eb5ff" }}>
          {hint}
        </div>
      )}

      {/* Play button */}
      <button
        onClick={onPlay}
        className="w-12 h-12 rounded-full mx-auto flex items-center justify-center transition-colors"
        style={{
          backgroundColor: isPlaying ? "#ff6b6b" : "#7fff6e",
          color: "#0a0a0f",
        }}
        aria-label={isPlaying ? "Stop tone" : "Play tone"}
      >
        {isPlaying ? (
          <svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor">
            <rect x="3" y="3" width="12" height="12" rx="1" />
          </svg>
        ) : (
          <svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor">
            <path d="M4 2.5v13l12-6.5z" />
          </svg>
        )}
      </button>
    </div>
  );
}
