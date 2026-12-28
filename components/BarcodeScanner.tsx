"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Controls = { stop: () => void };

export default function BarcodeScanner({
  open,
  onClose,
  onDecode,
}: {
  open: boolean;
  onClose: () => void;
  onDecode: (code: string) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const controlsRef = useRef<Controls | null>(null);
  const doneRef = useRef(false);
  const readerRef = useRef<unknown>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("Iniciando cámara…");
  const [manual, setManual] = useState("");

  const beep = useCallback(() => {
    try {
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      osc.frequency.value = 880;
      osc.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.12);
    } catch { /* sin sonido */ }
    try { navigator.vibrate?.(120); } catch { /* sin vibración */ }
  }, []);

  const finish = useCallback((code: string) => {
    if (doneRef.current) return;
    doneRef.current = true;
    beep();
    try { controlsRef.current?.stop(); } catch { /* noop */ }
    onDecode(code.trim());
  }, [beep, onDecode]);

  useEffect(() => {
    if (!open) return;
    doneRef.current = false;
    setError(""); setStatus("Pidiendo permiso de cámara…"); setManual("");
    let cancelled = false;

    (async () => {
      try {
        if (!window.isSecureContext) throw new Error("La cámara solo funciona en https://reho-mu.vercel.app o en http://localhost:3000 (esta página no es un entorno seguro). Usa el ingreso manual o sube una foto del código.");
        const { BrowserMultiFormatReader, BarcodeFormat } = await import("@zxing/browser");
        const { DecodeHintType } = await import("@zxing/library");

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const hints = new Map<any, any>();
        hints.set(DecodeHintType.TRY_HARDER, true);
        hints.set(DecodeHintType.POSSIBLE_FORMATS, [
          BarcodeFormat.QR_CODE, BarcodeFormat.DATA_MATRIX, BarcodeFormat.AZTEC, BarcodeFormat.PDF_417,
          BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E,
          BarcodeFormat.CODE_128, BarcodeFormat.CODE_39, BarcodeFormat.CODE_93, BarcodeFormat.ITF, BarcodeFormat.CODABAR,
        ]);
        const reader = new BrowserMultiFormatReader(hints);
        readerRef.current = reader;

        // Permiso + elegir cámara trasera si existe
        const ping = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        ping.getTracks().forEach((t) => t.stop());
        if (cancelled) return;

        let deviceId: string | undefined;
        try {
          const devices = await BrowserMultiFormatReader.listVideoInputDevices();
          const back = devices.find((d) => /back|rear|environment|trasera/i.test(d.label));
          deviceId = (back ?? devices[devices.length - 1])?.deviceId;
        } catch { /* usar default */ }

        if (!videoRef.current) return;
        setStatus("Apunta la cámara al código… asegúrate de que se vea completo y con luz.");
        const controls = await reader.decodeFromVideoDevice(deviceId, videoRef.current, (result) => {
          if (result) finish(result.getText());
        });
        controlsRef.current = controls;
        if (cancelled) controls.stop();
      } catch (err) {
        if (cancelled) return;
        const name = err instanceof Error ? err.name : "";
        if (name === "NotAllowedError") setError("Permiso de cámara denegado. En tu navegador toca el candado 🔒 de la barra de dirección → Cámara → Permitir, y vuelve a intentarlo. O usa el ingreso manual / foto de abajo.");
        else if (name === "NotFoundError") setError("Este dispositivo no tiene cámara disponible. Usa el ingreso manual o sube una foto del código.");
        else setError(err instanceof Error ? err.message : "No se pudo abrir la cámara. Usa el ingreso manual o sube una foto del código.");
        setStatus("");
      }
    })();

    return () => {
      cancelled = true;
      try { controlsRef.current?.stop(); } catch { /* noop */ }
      controlsRef.current = null;
    };
  }, [open, finish]);

  async function decodeImageFile(file: File) {
    setError(""); setStatus("Leyendo la foto…");
    try {
      const reader = (readerRef.current ?? (await (async () => {
        const { BrowserMultiFormatReader } = await import("@zxing/browser");
        const { DecodeHintType } = await import("@zxing/library");
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const hints = new Map<any, any>([[DecodeHintType.TRY_HARDER, true]]);
        const r = new BrowserMultiFormatReader(hints);
        readerRef.current = r;
        return r;
      })())) as { decodeFromImageUrl: (url?: string) => Promise<{ getText: () => string }> };
      const url = URL.createObjectURL(file);
      const result = await reader.decodeFromImageUrl(url);
      URL.revokeObjectURL(url);
      finish(result.getText());
    } catch {
      setError("No se reconoció ningún código en esa foto. Toma una foto más cerca, recta y con buena luz — o escribe el código abajo.");
      setStatus("");
    }
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-[28px] bg-white p-6 shadow-2xl">
        <div className="mb-1 flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-slate-900">📷 Escanear código</h2>
          <button onClick={onClose} className="btn3d rounded-xl bg-slate-100 px-3 py-1.5 text-sm font-bold text-slate-700">Cerrar ✕</button>
        </div>
        <p className="mb-3 text-sm text-slate-500">{status}</p>

        <div className="relative overflow-hidden rounded-3xl bg-slate-900">
          <video ref={videoRef} playsInline muted className="h-64 w-full object-cover" />
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="relative h-36 w-64 rounded-2xl border-2 border-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]">
              <span className="scanline absolute left-2 right-2 top-2 h-0.5 bg-green-400 shadow-[0_0_12px_2px_rgba(74,222,128,0.9)]" />
            </div>
          </div>
        </div>
        <p className="mt-2 text-center text-xs font-medium text-slate-400">Centra el código dentro del marco, sin cortarlo ✦</p>

        {error && <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm font-medium leading-relaxed text-red-700">{error}</p>}

        <div className="mt-5 border-t border-slate-100 pt-4">
          <p className="text-sm font-bold text-slate-800">¿La cámara falla? Prueba estas alternativas:</p>
          <div className="mt-2 flex gap-2">
            <input value={manual} onChange={(e) => setManual(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && manual.trim()) finish(manual); }} placeholder="Escribe el código del producto…" className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-green-500" />
            <button onClick={() => manual.trim() && finish(manual)} className="btn3d shrink-0 rounded-xl bg-green-600 px-4 py-2.5 text-sm font-bold text-white">Usar código</button>
          </div>
          <label className="btn3d mt-3 flex cursor-pointer items-center justify-center rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white">
            📂 Subir foto del código
            <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) decodeImageFile(f); e.target.value = ""; }} />
          </label>
        </div>
      </div>
    </div>
  );
}
