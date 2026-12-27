"use client";

import { useEffect, useRef, useState } from "react";

export default function BarcodeScanner({
  open,
  onClose,
  onDecode,
}: {
  open: boolean;
  onClose: () => void;
  onDecode: (code: string) => void;
}) {
  const [error, setError] = useState("");
  const startedRef = useRef(false);

  useEffect(() => {
    if (!open || startedRef.current) return;
    let scanner: { stop: () => Promise<void>; clear: () => void } | null = null;
    let cancelled = false;

    (async () => {
      try {
        const { Html5Qrcode } = await import("html5-qrcode");
        if (cancelled) return;
        const instance = new Html5Qrcode("barcode-reader");
        scanner = instance;
        startedRef.current = true;
        await instance.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 260, height: 140 } },
          (decodedText) => {
            onDecode(decodedText.trim());
          },
          () => undefined,
        );
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "No se pudo abrir la cámara. Revisa los permisos del navegador.");
      }
    })();

    return () => {
      cancelled = true;
      startedRef.current = false;
      scanner?.stop().catch(() => undefined).finally(() => scanner?.clear());
    };
  }, [open, onDecode]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-md rounded-[28px] bg-white p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-slate-900">📷 Escanear código</h2>
          <button onClick={onClose} className="rounded-xl bg-slate-100 px-3 py-1.5 text-sm font-bold text-slate-700">Cerrar ✕</button>
        </div>
        <p className="mb-3 text-sm text-slate-500">Apunta la cámara al código de barras o QR del producto.</p>
        <div id="barcode-reader" className="overflow-hidden rounded-2xl" />
        {error && <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{error}</p>}
      </div>
    </div>
  );
}
