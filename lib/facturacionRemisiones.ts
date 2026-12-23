// Conversión de varias remisiones de despacho en conceptos de un solo CFDI.

export interface RemisionFacturable {
  id: string;
  noRemision: string;
  fecha: string;
  cliente: string;
  obra?: string;
  m3: number;
  monto?: number;
  mezcla?: string;
  descripcion?: string;
  programacionId?: string;
  planta?: string;
  extras?: { codigo: string; descripcion?: string; volumen: number; precioM3: number; total: number }[];
  facturaUuid?: string;
  facturaFolio?: string;
}

export interface ConceptoFactura {
  descripcion: string;
  cantidad: number;
  precio: number;
  claveProducto: string;
  claveUnidad: string;
  tasaIVA: number;
}

export const normClienteFactura = (s: string) => (s ?? "").split("//")[0].trim().toUpperCase().replace(/\s+/g, " ");

const r6 = (n: number) => Math.round(n * 1e6) / 1e6;

/** Precio unitario para que cantidad × precio reproduzca el monto de la remisión. */
export function precioUnitarioRemision(r: RemisionFacturable, precioProgramacion?: number | null): number {
  if (r.monto && r.monto > 0 && r.m3 > 0) return r6(r.monto / r.m3);
  return precioProgramacion && precioProgramacion > 0 ? precioProgramacion : 0;
}

export function conceptosDesdeRemisiones(
  remisiones: RemisionFacturable[],
  precioPorProgramacion: Record<string, number | null | undefined> = {},
): ConceptoFactura[] {
  const ordenadas = [...remisiones].sort((a, b) => (a.fecha ?? "").localeCompare(b.fecha ?? "") || a.noRemision.localeCompare(b.noRemision, "es", { numeric: true }));
  return ordenadas.flatMap((r) => {
    const detalle = [r.mezcla || r.descripcion, r.obra].filter(Boolean).join(" · ");
    const concreto: ConceptoFactura = {
      descripcion: `Remisión ${r.noRemision} (${r.fecha}) · ${r.m3} m³${detalle ? ` · ${detalle}` : ""}`,
      cantidad: r.m3 > 0 ? r.m3 : 1,
      precio: precioUnitarioRemision(r, r.programacionId ? precioPorProgramacion[r.programacionId] : null),
      claveProducto: "30161801",
      claveUnidad: "MTQ",
      tasaIVA: 0.16,
    };
    const extras = (r.extras ?? [])
      .filter((e) => (e.volumen ?? 0) > 0 || (e.total ?? 0) > 0)
      .map<ConceptoFactura>((e) => {
        const cantidad = e.volumen > 0 ? e.volumen : 1;
        const precio = e.precioM3 > 0 ? e.precioM3 : r6((e.total ?? 0) / cantidad);
        return {
          descripcion: `${e.descripcion || e.codigo} · Remisión ${r.noRemision}`,
          cantidad,
          precio,
          claveProducto: "30161801",
          claveUnidad: "MTQ",
          tasaIVA: 0.16,
        };
      });
    return [concreto, ...extras];
  });
}

/** Mensaje de error si la selección no se puede facturar junta; null si está bien. */
export function validarSeleccionRemisiones(remisiones: RemisionFacturable[]): string | null {
  if (remisiones.length === 0) return null;
  const facturada = remisiones.find((r) => r.facturaUuid);
  if (facturada) return `La remisión ${facturada.noRemision} ya está en la factura ${facturada.facturaFolio || facturada.facturaUuid}.`;
  const clientes = new Set(remisiones.map((r) => normClienteFactura(r.cliente)));
  if (clientes.size > 1) return "Todas las remisiones de una factura deben ser del mismo cliente.";
  return null;
}

export function totalRemisiones(remisiones: RemisionFacturable[]): { m3: number; monto: number } {
  return remisiones.reduce(
    (acc, r) => ({ m3: Math.round((acc.m3 + (r.m3 ?? 0)) * 100) / 100, monto: Math.round((acc.monto + (r.monto ?? 0)) * 100) / 100 }),
    { m3: 0, monto: 0 },
  );
}
