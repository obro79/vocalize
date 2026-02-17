"use client";

import { useEffect, useRef } from "react";

interface WaveformVisProps {
  analyser: AnalyserNode | null;
}

export default function WaveformVis({ analyser }: WaveformVisProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !analyser) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;

    function resize() {
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      ctx!.scale(dpr, dpr);
    }

    resize();

    const bufferLength = analyser.fftSize;
    const dataArray = new Float32Array(bufferLength);

    function draw() {
      rafRef.current = requestAnimationFrame(draw);
      if (!canvas || !ctx || !analyser) return;

      analyser.getFloatTimeDomainData(dataArray);

      const w = canvas.getBoundingClientRect().width;
      const h = canvas.getBoundingClientRect().height;

      ctx.clearRect(0, 0, w, h);
      ctx.beginPath();
      ctx.strokeStyle = "rgba(127, 255, 110, 0.5)";
      ctx.lineWidth = 1.5;

      const sliceWidth = w / bufferLength;
      let x = 0;

      for (let i = 0; i < bufferLength; i++) {
        const v = dataArray[i];
        const y = (1 + v) * h * 0.5;

        if (i === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
        x += sliceWidth;
      }

      ctx.stroke();
    }

    draw();

    return () => {
      cancelAnimationFrame(rafRef.current);
    };
  }, [analyser]);

  return (
    <canvas
      ref={canvasRef}
      className="w-full h-20 rounded"
      style={{ backgroundColor: "transparent" }}
    />
  );
}
