"use client";

/**
 * FotoUpload — zona de subida de fotos con 3 métodos:
 *   1. Pegar (Ctrl+V / Cmd+V) — screenshots del portapapeles
 *   2. Arrastrar y soltar
 *   3. Clic para abrir el explorador de archivos
 *
 * Props:
 *   onFile      — callback con el File seleccionado
 *   accept      — tipos aceptados (default "image/*")
 *   capture     — "environment" | "user" para cámara en móvil
 *   disabled    — deshabilita la zona
 *   hint        — texto auxiliar debajo de los iconos
 *   listenPaste — escucha Ctrl+V mientras está montado (default true)
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, Clipboard, Upload } from "lucide-react";

interface FotoUploadProps {
  onFile: (file: File) => void;
  accept?: string;
  capture?: "environment" | "user";
  disabled?: boolean;
  hint?: string;
  listenPaste?: boolean;
}

export default function FotoUpload({
  onFile,
  accept = "image/*",
  capture,
  disabled = false,
  hint,
  listenPaste = true,
}: FotoUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const handlePaste = useCallback(
    (e: ClipboardEvent) => {
      if (disabled) return;
      const item = Array.from(e.clipboardData?.items ?? []).find((i) =>
        i.type.startsWith("image/")
      );
      if (!item) return;
      const file = item.getAsFile();
      if (file) onFile(file);
    },
    [disabled, onFile]
  );

  useEffect(() => {
    if (!listenPaste) return;
    document.addEventListener("paste", handlePaste);
    return () => document.removeEventListener("paste", handlePaste);
  }, [listenPaste, handlePaste]);

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragging(false);
    if (disabled) return;
    const file = e.dataTransfer.files[0];
    if (file && (accept === "image/*" ? file.type.startsWith("image/") : true)) {
      onFile(file);
    }
  }

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        {...(capture ? { capture } : {})}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFile(f);
          e.target.value = "";
        }}
      />
      <div
        onDragOver={(e) => { e.preventDefault(); if (!disabled) setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        onClick={() => !disabled && inputRef.current?.click()}
        className={`w-full flex flex-col items-center justify-center gap-2.5 py-8 border-2 border-dashed rounded-xl transition-colors select-none
          ${disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}
          ${dragging
            ? "border-teal-400 bg-teal-50 text-teal-600"
            : "border-gray-200 text-gray-400 hover:border-teal-400 hover:text-teal-500 hover:bg-teal-50/40"
          }`}
      >
        <Camera size={26} className="mb-0.5" />
        <p className="text-sm font-semibold text-gray-600">
          {dragging ? "Suelta aquí" : "Subir foto"}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-gray-400">
          <span className="flex items-center gap-1">
            <Upload size={11} /> Arrastra y suelta
          </span>
          <span>·</span>
          <span className="flex items-center gap-1">
            <Clipboard size={11} /> Pega con Ctrl+V
          </span>
          <span>·</span>
          <span>Clic para buscar</span>
        </div>
        {hint && <p className="text-xs text-gray-400 text-center px-4">{hint}</p>}
      </div>
    </>
  );
}
