"use client";
import { useEffect, useState } from "react";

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
