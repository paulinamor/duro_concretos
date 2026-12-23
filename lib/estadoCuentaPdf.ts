// PDF vectorial del estado de cuenta (jsPDF): texto seleccionable, tabla paginada, encabezado repetido.
import { jsPDF } from "jspdf";
import type { Antiguedad, MovimientoConSaldo } from "@/lib/cuentaCliente";
import { ETIQUETA_TIPO } from "@/lib/cuentaCliente";

export interface EmpresaEstado {
  nombre: string;
  direccion: string;
  cp: string;
  telefono: string;
  email: string;
}

export interface DatosEstadoCuentaPdf {
  empresa: EmpresaEstado;
  cliente: { nombre: string; rfc?: string; contacto?: string; telefono?: string; email?: string; diasCredito?: number; limiteCredito?: number };
  inicio: string;
  fin: string;
  emitido: string;
  saldoInicial: number;
  cargos: number;
  abonos: number;
  saldoFinal: number;
  saldoTotal: number;
  compras: number;
  pagos: number;
  posteriores: number;
  antiguedad: Antiguedad;
  movimientos: MovimientoConSaldo[];
}

const money = (n: number) => `${n < 0 ? "-" : ""}$${Math.abs(n).toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const fechaCorta = (iso: string) => {
  if (!iso || !iso.includes("-")) return iso || "";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
};
// Las fuentes estándar de PDF no traen todos los caracteres Unicode.
const limpio = (s: string) => (s ?? "").replace(/[—–]/g, "-").replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[^\x20-\xFF]/g, "");

const C = {
  tinta: [31, 41, 55] as const,
  gris: [107, 114, 128] as const,
  linea: [229, 231, 235] as const,
  zebra: [249, 250, 251] as const,
  rojo: [204, 34, 41] as const,
  verde: [21, 128, 61] as const,
  azul: [29, 78, 216] as const,
};

export function generarEstadoCuentaPdf(d: DatosEstadoCuentaPdf): jsPDF {
  const doc = new jsPDF({ unit: "pt", format: "letter", orientation: "portrait" });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 36;
  const ancho = W - M * 2;

  const color = (c: readonly [number, number, number]) => doc.setTextColor(c[0], c[1], c[2]);
  const texto = (s: string, x: number, y: number, opts?: { align?: "left" | "right" | "center"; bold?: boolean; size?: number; c?: readonly [number, number, number] }) => {
    doc.setFont("helvetica", opts?.bold ? "bold" : "normal");
    doc.setFontSize(opts?.size ?? 8);
    color(opts?.c ?? C.tinta);
    doc.text(limpio(s), x, y, { align: opts?.align ?? "left" });
  };
  const recortar = (s: string, max: number, size = 7.5) => {
    doc.setFontSize(size);
    let t = limpio(s);
    if (doc.getTextWidth(t) <= max) return t;
    while (t.length > 1 && doc.getTextWidth(`${t}...`) > max) t = t.slice(0, -1);
    return `${t}...`;
  };

  // ── Encabezado ──
  let y = M + 6;
  texto(d.empresa.nombre, M, y, { bold: true, size: 15 });
  texto("ESTADO DE CUENTA", W - M, y, { bold: true, size: 13, c: C.rojo, align: "right" });
  y += 13;
  texto(`${d.empresa.direccion}${d.empresa.cp ? ` · C.P. ${d.empresa.cp}` : ""}`, M, y, { size: 7.5, c: C.gris });
  texto(`Periodo: ${fechaCorta(d.inicio)} al ${fechaCorta(d.fin)}`, W - M, y, { size: 8, c: C.gris, align: "right" });
  y += 10;
  texto(`Tel. ${d.empresa.telefono} · ${d.empresa.email}`, M, y, { size: 7.5, c: C.gris });
  texto(`Emitido: ${d.emitido}`, W - M, y, { size: 8, c: C.gris, align: "right" });
  y += 8;
  doc.setDrawColor(C.rojo[0], C.rojo[1], C.rojo[2]);
  doc.setLineWidth(1.5);
  doc.line(M, y, W - M, y);
  y += 16;

  // ── Cliente + resumen ──
  const colCliente = ancho * 0.52;
  texto("CLIENTE", M, y, { bold: true, size: 7, c: C.gris });
  texto("RESUMEN DEL PERIODO", M + colCliente + 14, y, { bold: true, size: 7, c: C.gris });
  y += 12;
  const yBloque = y;
  texto(recortar(d.cliente.nombre, colCliente - 4, 11), M, y, { bold: true, size: 11 });
  y += 13;
  const filasCliente: [string, string][] = [];
  if (d.cliente.rfc) filasCliente.push(["RFC", d.cliente.rfc]);
  if (d.cliente.contacto) filasCliente.push(["Contacto", d.cliente.contacto + (d.cliente.telefono ? ` · ${d.cliente.telefono}` : "")]);
  else if (d.cliente.telefono) filasCliente.push(["Teléfono", d.cliente.telefono]);
  if (d.cliente.email) filasCliente.push(["Correo", d.cliente.email]);
  if (d.cliente.diasCredito) filasCliente.push(["Crédito", `${d.cliente.diasCredito} días${d.cliente.limiteCredito ? ` · límite ${money(d.cliente.limiteCredito)}` : ""}`]);
  for (const [k, v] of filasCliente) {
    texto(k, M, y, { size: 7.5, c: C.gris });
    texto(recortar(v, colCliente - 60), M + 52, y, { size: 7.5 });
    y += 11;
  }
  const xr = M + colCliente + 14;
  const wr = ancho - colCliente - 14;
  let yr = yBloque;
  const resumen: [string, number, readonly [number, number, number]][] = [
    ["Saldo inicial", d.saldoInicial, C.tinta],
    ["Cargos", d.cargos, C.tinta],
    ["Abonos", -d.abonos, C.verde],
  ];
  for (const [k, v, c] of resumen) {
    texto(k, xr, yr, { size: 8, c: C.gris });
    texto(money(v), xr + wr, yr, { size: 8, align: "right", c });
    yr += 12;
  }
  doc.setDrawColor(C.linea[0], C.linea[1], C.linea[2]);
  doc.setLineWidth(0.6);
  doc.line(xr, yr - 7, xr + wr, yr - 7);
  yr += 3;
  texto(`Saldo al ${fechaCorta(d.fin)}`, xr, yr, { size: 9, bold: true });
  texto(money(d.saldoFinal), xr + wr, yr, { size: 11, bold: true, align: "right", c: d.saldoFinal > 0.009 ? C.rojo : d.saldoFinal < -0.009 ? C.azul : C.verde });
  yr += 12;
  if (Math.abs(d.saldoTotal - d.saldoFinal) > 0.009) {
    texto(`Saldo total a la fecha: ${money(d.saldoTotal)}`, xr + wr, yr, { size: 7, align: "right", c: C.gris });
    yr += 10;
  }
  y = Math.max(y, yr) + 8;

  // ── Antigüedad ──
  texto("ANTIGÜEDAD DE SALDOS", M, y, { bold: true, size: 7, c: C.gris });
  y += 6;
  const cubos: [string, number][] = [
    ["Corriente", d.antiguedad.corriente], ["1 a 30 días", d.antiguedad.d1_30], ["31 a 60 días", d.antiguedad.d31_60],
    ["61 a 90 días", d.antiguedad.d61_90], ["Más de 90 días", d.antiguedad.mas90],
  ];
  const wc = ancho / cubos.length;
  cubos.forEach(([k, v], i) => {
    const x = M + i * wc;
    doc.setDrawColor(C.linea[0], C.linea[1], C.linea[2]);
    doc.setFillColor(i === 0 ? 255 : 255, 255, 255);
    doc.rect(x, y, wc, 30);
    texto(k, x + 6, y + 11, { size: 7, c: C.gris });
    texto(money(v), x + wc - 6, y + 24, { size: 9, bold: true, align: "right", c: v > 0.009 && i >= 2 ? C.rojo : C.tinta });
  });
  y += 30 + 18;

  // ── Tabla de movimientos ──
  const cols = [
    { k: "Fecha", w: 50, a: "left" as const },
    { k: "Tipo", w: 50, a: "left" as const },
    { k: "Referencia", w: 84, a: "left" as const },
    { k: "Concepto", w: 0, a: "left" as const },
    { k: "Cargo", w: 66, a: "right" as const },
    { k: "Abono", w: 66, a: "right" as const },
    { k: "Saldo", w: 70, a: "right" as const },
  ];
  cols[3].w = ancho - cols.reduce((s, c) => s + c.w, 0);
  const xs: number[] = [];
  cols.reduce((x, c) => { xs.push(x); return x + c.w; }, M);
  const altoFila = 15;
  const limite = H - M - 26;

  const encabezadoTabla = () => {
    doc.setFillColor(C.tinta[0], C.tinta[1], C.tinta[2]);
    doc.rect(M, y, ancho, 17, "F");
    cols.forEach((c, i) => {
      const x = c.a === "right" ? xs[i] + c.w - 5 : xs[i] + 5;
      texto(c.k.toUpperCase(), x, y + 11.5, { size: 7, bold: true, c: [255, 255, 255], align: c.a });
    });
    y += 17;
  };
  const nuevaPagina = () => {
    doc.addPage();
    y = M;
    texto(`${d.empresa.nombre} · Estado de cuenta · ${d.cliente.nombre}`, M, y + 4, { size: 7.5, c: C.gris });
    texto(`Periodo ${fechaCorta(d.inicio)} al ${fechaCorta(d.fin)}`, W - M, y + 4, { size: 7.5, c: C.gris, align: "right" });
    y += 16;
    encabezadoTabla();
  };
  const fila = (valores: string[], opts: { fondo?: readonly [number, number, number]; bold?: boolean; colores?: (readonly [number, number, number] | undefined)[] } = {}) => {
    if (y + altoFila > limite) nuevaPagina();
    if (opts.fondo) { doc.setFillColor(opts.fondo[0], opts.fondo[1], opts.fondo[2]); doc.rect(M, y, ancho, altoFila, "F"); }
    valores.forEach((v, i) => {
      const c = cols[i];
      const x = c.a === "right" ? xs[i] + c.w - 5 : xs[i] + 5;
      texto(recortar(v, c.w - 10), x, y + 10.5, { size: 7.5, bold: opts.bold, align: c.a, c: opts.colores?.[i] });
    });
    doc.setDrawColor(C.linea[0], C.linea[1], C.linea[2]);
    doc.setLineWidth(0.4);
    doc.line(M, y + altoFila, M + ancho, y + altoFila);
    y += altoFila;
  };

  texto("DETALLE DE MOVIMIENTOS", M, y, { bold: true, size: 7, c: C.gris });
  texto(`${d.movimientos.length} movimiento${d.movimientos.length !== 1 ? "s" : ""}`, W - M, y, { size: 7, c: C.gris, align: "right" });
  y += 6;
  encabezadoTabla();
  fila([fechaCorta(d.inicio), "", "", "Saldo inicial", "", "", money(d.saldoInicial)], { fondo: [239, 246, 255], bold: true });
  if (d.movimientos.length === 0) {
    fila(["", "", "", "Sin movimientos en el periodo", "", "", ""]);
  }
  d.movimientos.forEach((m, i) => {
    fila(
      [fechaCorta(m.fecha), ETIQUETA_TIPO[m.tipo], m.referencia, m.concepto + (m.planta ? ` (${m.planta})` : ""), m.cargo ? money(m.cargo) : "", m.abono ? money(m.abono) : "", money(m.saldo)],
      { fondo: i % 2 === 1 ? C.zebra : undefined, colores: [undefined, undefined, undefined, undefined, undefined, C.verde, m.saldo > 0.009 ? C.tinta : C.verde] },
    );
  });
  if (y + altoFila + 4 > limite) nuevaPagina();
  doc.setFillColor(C.tinta[0], C.tinta[1], C.tinta[2]);
  doc.rect(M, y, ancho, altoFila + 3, "F");
  const tot = ["", "", "", `Saldo al ${fechaCorta(d.fin)}`, money(d.cargos), money(d.abonos), money(d.saldoFinal)];
  tot.forEach((v, i) => {
    const c = cols[i];
    const x = c.a === "right" ? xs[i] + c.w - 5 : xs[i] + 5;
    texto(v, x, y + 12, { size: 8, bold: true, align: c.a, c: [255, 255, 255] });
  });
  y += altoFila + 14;

  if (d.posteriores > 0) {
    if (y + 12 > limite) nuevaPagina();
    texto(`Hay ${d.posteriores} movimiento${d.posteriores !== 1 ? "s" : ""} con fecha posterior al ${fechaCorta(d.fin)}; se incluyen en el saldo total a la fecha (${money(d.saldoTotal)}).`, M, y, { size: 7.5, c: C.gris });
    y += 14;
  }
  if (y + 40 > limite) nuevaPagina();
  texto("INSTRUCCIONES DE PAGO", M, y + 4, { bold: true, size: 7, c: C.gris });
  texto(`Transferencia o depósito a nombre de ${d.empresa.nombre}. Indique su nombre y folio como referencia.`, M, y + 16, { size: 7.5 });
  texto(`Aclaraciones: ${d.empresa.email} · Tel. ${d.empresa.telefono}`, M, y + 27, { size: 7.5 });

  const total = doc.getNumberOfPages();
  for (let p = 1; p <= total; p++) {
    doc.setPage(p);
    doc.setDrawColor(C.linea[0], C.linea[1], C.linea[2]);
    doc.setLineWidth(0.5);
    doc.line(M, H - M - 10, W - M, H - M - 10);
    texto("Documento informativo; no sustituye a los comprobantes fiscales (CFDI).", M, H - M + 2, { size: 6.5, c: C.gris });
    texto(`Página ${p} de ${total}`, W - M, H - M + 2, { size: 7, c: C.gris, align: "right" });
  }
  return doc;
}
