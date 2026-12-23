// Fórmula única del total de una programación (Ventas y Transporte).
// Cargos por m³ se multiplican; bomba y acelerante pueden aplicar solo a parte de los m³;
// permisos OC, tubería extra, tiempo extra y vacíos son cargos fijos.

export interface TotalesInput {
  m3: number | null | undefined;
  precioM3?: number | null;
  precioM3Bomba?: number | null;
  m3Bomba?: number | null;
  aplicarFactorBomba?: boolean | null;
  factorBomba?: number | null;
  color?: string | number | null;
  ltoAcelr?: number | null;
  m3Acelerante?: number | null;
  kiloFibra?: number | null;
  m3Imper?: number | null;
  m3Vacios?: number | null;
  precioM3Vacio?: number | null;
  permisosOC?: number | null;
  tuberiaExtra?: number | null;
  tiempoExtra?: number | null;
}

const v = (x: number | null | undefined) => (typeof x === "number" && Number.isFinite(x) ? x : 0);

function parcial(m3Parcial: number | null | undefined, m3: number): number {
  if (m3Parcial == null || !Number.isFinite(m3Parcial)) return m3;
  return Math.min(Math.max(m3Parcial, 0), m3);
}

export function calcTotalesProgramacion(p: TotalesInput): { totalXM3: number | null; total: number | null } {
  const m3 = v(p.m3 ?? null);
  const fb = p.aplicarFactorBomba ? (p.factorBomba ?? 1) : 1;
  const color = typeof p.color === "number" ? p.color : (parseFloat(String(p.color ?? "")) || 0);

  const porM3Todos = v(p.precioM3) * fb + color + v(p.kiloFibra) + v(p.m3Imper);
  const bomba = v(p.precioM3Bomba) * fb * parcial(p.m3Bomba, m3);
  const acelerante = v(p.ltoAcelr) * parcial(p.m3Acelerante, m3);
  const fijos = v(p.m3Vacios) * v(p.precioM3Vacio) + v(p.permisosOC) + v(p.tuberiaExtra) + v(p.tiempoExtra);

  const totalXM3 = porM3Todos + v(p.precioM3Bomba) * fb + v(p.ltoAcelr);
  const total = porM3Todos * m3 + bomba + acelerante + fijos;
  return {
    totalXM3: totalXM3 > 0 ? Math.round(totalXM3 * 100) / 100 : null,
    total: total > 0 ? Math.round(total * 100) / 100 : null,
  };
}

// m3Solicitados no existe en pedidos viejos: en esos el valor capturado vive en m3Totales.
export function m3SolicitadosDe(p: { m3Solicitados?: number | null; m3Totales?: number | null }): number | null {
  return p.m3Solicitados ?? p.m3Totales ?? null;
}
