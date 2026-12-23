"use client";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { getActivePlanta, getStoredSessionRaw, type Planta } from "@/lib/auth";

/**
 * Devuelve un contador que se incrementa cada vez que el usuario cambia de planta.
 * Úsalo como dependencia en el useEffect principal de cada módulo:
 *   const syncKey = usePlantaSync();
 *   useEffect(() => { loadData(); }, [syncKey]);
 */
export function usePlantaSync() {
  const [syncKey, setSyncKey] = useState(0);
  useEffect(() => {
    const handler = () => setSyncKey((k) => k + 1);
    window.addEventListener("duro:session-updated", handler);
    return () => window.removeEventListener("duro:session-updated", handler);
  }, []);
  return syncKey;
}

function suscribirSesion(cb: () => void) {
  window.addEventListener("duro:session-updated", cb);
  window.addEventListener("storage", cb);
  return () => { window.removeEventListener("duro:session-updated", cb); window.removeEventListener("storage", cb); };
}

/** Planta activa sin desajuste de hidratación: el servidor y el primer render dicen "Todas". */
export function useActivePlanta(): Planta {
  const raw = useSyncExternalStore(suscribirSesion, getStoredSessionRaw, () => null);
  return useMemo(() => (raw ? getActivePlanta() : "Todas"), [raw]);
}
