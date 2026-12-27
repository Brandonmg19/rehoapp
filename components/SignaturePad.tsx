"use client";

import { useRef, useState } from "react";

export default function SignaturePad({ onChange }: { onChange: (dataUrl: string | null) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [hasInk, setHasInk] = useState(false);

  function pos(e: React.PointerEvent) {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return { x: (e.clientX - rect.left) * (canvas.width / rect.width), y: (e.clientY - rect.top) * (canvas.height / rect.height) };
  }

  function start(e: React.PointerEvent) {
    drawing.current = true;
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext("2d")!;
    ctx.lineWidth = 2.5; ctx.lineCap = "round"; ctx.strokeStyle = "#0f172a";
    const p = pos(e); ctx.beginPath(); ctx.moveTo(p.x, p.y);
    canvas.setPointerCapture(e.pointerId);
  }
  function move(e: React.PointerEvent) {
    if (!drawing.current) return;
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext("2d")!;
    const p = pos(e); ctx.lineTo(p.x, p.y); ctx.stroke();
    setHasInk(true);
  }
  function end() {
    if (!drawing.current) return;
    drawing.current = false;
    onChange(canvasRef.current?.toDataURL("image/png") ?? null);
  }
  function clear() {
    const canvas = canvasRef.current!;
    canvas.getContext("2d")!.clearRect(0, 0, canvas.width, canvas.height);
    setHasInk(false); onChange(null);
  }

  return (
    <div>
      <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50">
        <canvas ref={canvasRef} width={640} height={180} className="h-36 w-full touch-none rounded-2xl" onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerLeave={end} />
      </div>
      <div className="mt-2 flex items-center justify-between">
        <p className="text-xs text-slate-400">Firma del cliente — dibuja con el dedo o el mouse ✍</p>
        {hasInk && <button type="button" onClick={clear} className="rounded-lg bg-red-50 px-3 py-1 text-xs font-bold text-red-600">Limpiar</button>}
      </div>
    </div>
  );
}
