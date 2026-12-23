// Cuenta de un cliente con las mismas reglas que Finanzas → Cobros (fuente de verdad); la usa Estado de cuenta.
import { calculateConcreteReceiptTotal, type ConcreteReceipt } from "@/lib/concreteReceipts";

export interface ProgCuenta {
  id: string;
  dia: string;
  cliente: string;
  folio?: string;
  total: number | null;
  m3Totales?: number | null;
  nombreObra?: string;
  planta?: string;
  origenRecibo?: boolean;
}

export interface PagoCuenta {
  id: string;
  fecha: string;
  cliente: string;
  cantidad: number;
  tipoPago?: string;
  banco?: string;
  anticipo?: boolean;
  observaciones?: string;
  abonos?: { programacionId: string; folio: string; monto: number }[];
  planta?: string;
}

export type ReciboCuenta = Pick<ConcreteReceipt, "id" | "receiptNumber" | "cliente" | "fecha" | "anticipo" | "saldoFavor" | "abonos" | "cancelado" | "direccionObra"> &
  Partial<ConcreteReceipt> & { planta?: string };

export type ModeloCuenta = "credito" | "recibos";

export interface ResumenCuenta {
  modelo: ModeloCuenta;
  compras: number;
  pagos: number;
  saldo: number;
}

export type TipoMovimiento = "pedido" | "recibo" | "pago" | "anticipo" | "abono_recibo" | "saldo_favor";

export interface MovimientoCuenta {
  id: string;
  fecha: string;
  tipo: TipoMovimiento;
  referencia: string;
  concepto: string;
  planta?: string;
  cargo: number;
  abono: number;
}

export interface MovimientoConSaldo extends MovimientoCuenta {
  saldo: number;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

export const normCliente = (s?: string | null) => (s ?? "").trim().toUpperCase().replace(/\s+/g, " ");

export function progsDeCuenta(progs: ProgCuenta[]) {
  return progs.filter((p) => !p.origenRecibo);
}

/** Igual que Cobros: todo documento con número de recibo (Cobros no excluye los cancelados). */
export function recibosDeCuenta<T extends ReciboCuenta>(recibos: T[]) {
  return recibos.filter((r) => typeof r.receiptNumber === "number" && r.receiptNumber >= 1);
}

function totalRecibo(r: ReciboCuenta) {
  return calculateConcreteReceiptTotal(r as ConcreteReceipt);
}

/**
 * Crédito (el cliente tiene pedidos): compras = pedidos; pagos = pagos registrados + anticipos de recibos.
 * Recibos (solo recibos de concreto): facturado = total; cobrado = anticipos; saldo = lo que resta de cada recibo.
 */
export function resumenCuentaCliente(data: { progs: ProgCuenta[]; pagos: PagoCuenta[]; recibos: ReciboCuenta[] }): ResumenCuenta {
  const progs = progsDeCuenta(data.progs);
  const recibos = recibosDeCuenta(data.recibos);
  if (progs.length > 0) {
    const compras = r2(progs.reduce((s, p) => s + (p.total ?? 0), 0));
    const pagos = r2(recibos.reduce((s, r) => s + (r.anticipo ?? 0), 0) + data.pagos.reduce((s, p) => s + (p.cantidad ?? 0), 0));
    return { modelo: "credito", compras, pagos, saldo: r2(compras - pagos) };
  }
  const compras = r2(recibos.reduce((s, r) => s + totalRecibo(r).total, 0));
  const pagos = r2(recibos.reduce((s, r) => s + (r.anticipo ?? 0), 0));
  const saldo = r2(recibos.reduce((s, r) => s + totalRecibo(r).resta, 0));
  return { modelo: "recibos", compras, pagos, saldo };
}

const fmtRecibo = (n?: number) => `Recibo #${String(n ?? 0).padStart(4, "0")}`;

/** Movimientos cuyo cargo − abono acumulado coincide siempre con resumenCuentaCliente().saldo. */
export function movimientosCuentaCliente(data: { progs: ProgCuenta[]; pagos: PagoCuenta[]; recibos: ReciboCuenta[] }): MovimientoCuenta[] {
  const progs = progsDeCuenta(data.progs);
  const recibos = recibosDeCuenta(data.recibos);
  const movs: MovimientoCuenta[] = [];

  if (progs.length > 0) {
    for (const p of progs) {
      movs.push({
        id: `prog-${p.id}`,
        fecha: p.dia ?? "",
        tipo: "pedido",
        referencia: p.folio || p.id,
        concepto: ["Pedido de concreto", p.m3Totales ? `${p.m3Totales} m³` : "", p.nombreObra ? `· ${p.nombreObra}` : ""].filter(Boolean).join(" "),
        planta: p.planta,
        cargo: r2(p.total ?? 0),
        abono: 0,
      });
    }
    for (const r of recibos) {
      if ((r.anticipo ?? 0) <= 0) continue;
      movs.push({
        id: `ant-${r.id}`,
        fecha: r.fecha ?? "",
        tipo: "anticipo",
        referencia: fmtRecibo(r.receiptNumber),
        concepto: `Anticipo en recibo${r.cancelado ? " (cancelado)" : ""}${r.direccionObra ? ` · ${r.direccionObra}` : ""}`,
        planta: r.planta,
        cargo: 0,
        abono: r2(r.anticipo ?? 0),
      });
    }
    for (const p of data.pagos) {
      const aplicado = (p.abonos ?? []).map((a) => a.folio).filter(Boolean);
      movs.push({
        id: `pago-${p.id}`,
        fecha: p.fecha ?? "",
        tipo: "pago",
        referencia: [p.tipoPago, p.banco].filter(Boolean).join(" · ") || "Pago",
        concepto: [p.anticipo ? "Anticipo" : "Pago", aplicado.length ? `aplicado a ${aplicado.join(", ")}` : "", p.observaciones ? `· ${p.observaciones}` : ""].filter(Boolean).join(" "),
        planta: p.planta,
        cargo: 0,
        abono: r2(p.cantidad ?? 0),
      });
    }
  } else {
    for (const r of recibos) {
      const { total } = totalRecibo(r);
      const ref = fmtRecibo(r.receiptNumber);
      movs.push({
        id: `rec-${r.id}`,
        fecha: r.fecha ?? "",
        tipo: "recibo",
        referencia: ref,
        concepto: `Recibo de concreto${r.cancelado ? " (cancelado)" : ""}${r.direccionObra ? ` · ${r.direccionObra}` : ""}`,
        planta: r.planta,
        cargo: r2(total),
        abono: 0,
      });
      // El saldo de un recibo nunca baja de cero: los pagos se aplican solo hasta su total.
      let restante = r2(total);
      const aplicar = (id: string, fecha: string, tipo: TipoMovimiento, concepto: string, monto: number) => {
        const m = r2(Math.min(Math.max(monto, 0), restante));
        if (m <= 0) return;
        restante = r2(restante - m);
        movs.push({ id, fecha, tipo, referencia: ref, concepto, planta: r.planta, cargo: 0, abono: m });
      };
      aplicar(`ant-${r.id}`, r.fecha ?? "", "anticipo", "Anticipo", r.anticipo ?? 0);
      aplicar(`sf-${r.id}`, r.fecha ?? "", "saldo_favor", "Saldo a favor aplicado", r.saldoFavor ?? 0);
      (r.abonos ?? []).forEach((a, i) => aplicar(`ab-${r.id}-${i}`, a.fecha ?? r.fecha ?? "", "abono_recibo", "Abono al recibo", a.monto ?? 0));
    }
  }

  const orden: Record<TipoMovimiento, number> = { pedido: 0, recibo: 0, anticipo: 1, saldo_favor: 1, abono_recibo: 2, pago: 2 };
  return movs.sort((a, b) => a.fecha.localeCompare(b.fecha) || orden[a.tipo] - orden[b.tipo] || a.id.localeCompare(b.id));
}

export interface EstadoDeCuentaPeriodo {
  saldoInicial: number;
  movimientos: MovimientoConSaldo[];
  cargos: number;
  abonos: number;
  saldoFinal: number;
  posteriores: number;
}

/** Saldo inicial = todo lo anterior a `inicio`; `posteriores` = movimientos con fecha después de `fin`. */
export function estadoDeCuentaPeriodo(movs: MovimientoCuenta[], inicio: string, fin: string): EstadoDeCuentaPeriodo {
  const saldoInicial = r2(movs.filter((m) => m.fecha < inicio).reduce((s, m) => s + m.cargo - m.abono, 0));
  let saldo = saldoInicial;
  const movimientos = movs
    .filter((m) => m.fecha >= inicio && m.fecha <= fin)
    .map((m) => {
      saldo = r2(saldo + m.cargo - m.abono);
      return { ...m, saldo };
    });
  return {
    saldoInicial,
    movimientos,
    cargos: r2(movimientos.reduce((s, m) => s + m.cargo, 0)),
    abonos: r2(movimientos.reduce((s, m) => s + m.abono, 0)),
    saldoFinal: saldo,
    posteriores: movs.filter((m) => m.fecha > fin).length,
  };
}

export interface Antiguedad {
  corriente: number;
  d1_30: number;
  d31_60: number;
  d61_90: number;
  mas90: number;
  total: number;
}

function diasEntre(desdeISO: string, hastaISO: string) {
  const a = new Date(`${desdeISO}T12:00:00`).getTime();
  const b = new Date(`${hastaISO}T12:00:00`).getTime();
  return Math.round((b - a) / 86_400_000);
}

/** Aplica los abonos a los cargos más antiguos (PEPS) y clasifica lo que queda por días de vencido. */
export function antiguedadSaldos(movs: MovimientoCuenta[], hoyISO: string, diasCredito = 0): Antiguedad {
  const out: Antiguedad = { corriente: 0, d1_30: 0, d31_60: 0, d61_90: 0, mas90: 0, total: 0 };
  let abonos = movs.reduce((s, m) => s + m.abono, 0);
  const cargos = movs.filter((m) => m.cargo > 0).sort((a, b) => a.fecha.localeCompare(b.fecha));
  for (const c of cargos) {
    const aplicado = Math.min(abonos, c.cargo);
    abonos -= aplicado;
    const pendiente = r2(c.cargo - aplicado);
    if (pendiente <= 0) continue;
    const vencido = diasEntre(c.fecha, hoyISO) - Math.max(diasCredito, 0);
    if (vencido <= 0) out.corriente += pendiente;
    else if (vencido <= 30) out.d1_30 += pendiente;
    else if (vencido <= 60) out.d31_60 += pendiente;
    else if (vencido <= 90) out.d61_90 += pendiente;
    else out.mas90 += pendiente;
  }
  (Object.keys(out) as (keyof Antiguedad)[]).forEach((k) => { out[k] = r2(out[k]); });
  out.total = r2(out.corriente + out.d1_30 + out.d31_60 + out.d61_90 + out.mas90);
  return out;
}

export const ETIQUETA_TIPO: Record<TipoMovimiento, string> = {
  pedido: "Pedido",
  recibo: "Recibo",
  pago: "Pago",
  anticipo: "Anticipo",
  abono_recibo: "Abono",
  saldo_favor: "Saldo a favor",
};
