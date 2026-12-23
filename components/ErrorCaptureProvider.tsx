"use client";

import { useEffect } from "react";
import { logError } from "@/lib/errorLogger";

function mensajeAmigable(reason: unknown, msg: string): string {
  const code = typeof reason === "object" && reason && "code" in reason ? String((reason as { code: unknown }).code) : "";
  if (code.includes("permission-denied")) return "No tienes permiso para hacer esto. Pide acceso a un administrador.";
  if (code.includes("unavailable") || /network|Failed to fetch|offline/i.test(msg)) return "Sin conexión con el servidor. Revisa tu internet e intenta de nuevo.";
  if (code.includes("invalid-argument")) return "Algún dato no es válido. Revisa el formulario e intenta de nuevo.";
  return "Ocurrió un error y la acción no se completó. Intenta de nuevo; si se repite, repórtalo en Soporte.";
}

export default function ErrorCaptureProvider() {
  useEffect(() => {
    function onError(e: ErrorEvent) {
      const msg = e.message ?? "Unknown runtime error";
      if (msg.includes("ResizeObserver") || msg.includes("Script error")) return;
      logError({
        message: msg,
        stack: e.error?.stack,
        type: "runtime",
        context: {
          filename: e.filename,
          lineno: e.lineno,
          colno: e.colno,
        },
      });
    }

    let ultimoAviso = 0;
    let ultimaAccion = 0;
    const marcarAccion = () => { ultimaAccion = Date.now(); };
    function onUnhandledRejection(e: PromiseRejectionEvent) {
      const msg = e.reason instanceof Error ? e.reason.message : String(e.reason ?? "Unhandled promise rejection");
      const stack = e.reason instanceof Error ? e.reason.stack : undefined;
      logError({ message: msg, stack, type: "unhandled_promise" });
      // Red de seguridad: una acción que falló sin catch no debe parecer exitosa.
      const nombre = e.reason instanceof Error ? e.reason.name : "";
      if (nombre === "AbortError" || msg.includes("ResizeObserver")) return;
      const ahora = Date.now();
      // Solo cuando el usuario acaba de hacer algo: las cargas de fondo (mapas, GPS) no deben alarmar.
      if (ahora - ultimaAccion > 15000) return;
      if (ahora - ultimoAviso < 4000) return;
      ultimoAviso = ahora;
      window.dispatchEvent(new CustomEvent("duro:toast", {
        detail: { type: "error", title: "La acción no se completó", message: mensajeAmigable(e.reason, msg) },
      }));
    }

    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onUnhandledRejection);
    window.addEventListener("pointerdown", marcarAccion, true);
    window.addEventListener("keydown", marcarAccion, true);
    return () => {
      window.removeEventListener("pointerdown", marcarAccion, true);
      window.removeEventListener("keydown", marcarAccion, true);
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onUnhandledRejection);
    };
  }, []);

  return null;
}
