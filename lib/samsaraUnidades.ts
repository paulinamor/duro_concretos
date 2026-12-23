// Samsara renombra la unidad como "Deactivated, Previously paired with gateway …" cuando le quitan su equipo GPS.
export function esUnidadDesactivada(nombre?: string | null): boolean {
  const n = (nombre ?? "").trim().toLowerCase();
  return n.startsWith("deactivated") || n.includes("previously paired with gateway");
}
