"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight, Download, FileSpreadsheet, Loader2, Search, X } from "lucide-react";
import { getCollectionDocs, getDocument, COLLECTIONS } from "@/lib/db";
import { filterByPlanta } from "@/lib/auth";
import type { Cliente } from "@/lib/crmClientes";
import { todayCST } from "@/lib/dateUtils";
import { matchesQuery } from "@/lib/search";
import {
  resumenCuentaCliente, movimientosCuentaCliente, estadoDeCuentaPeriodo, antiguedadSaldos, normCliente, recibosDeCuenta,
  ETIQUETA_TIPO, type ProgCuenta, type PagoCuenta, type ReciboCuenta, type MovimientoConSaldo,
} from "@/lib/cuentaCliente";
import { calculateConcreteReceiptTotal, type ConcreteReceipt } from "@/lib/concreteReceipts";
import { generarEstadoCuentaPdf, fechaCorta, type EmpresaEstado } from "@/lib/estadoCuentaPdf";

const EMPRESA_DEFAULT: EmpresaEstado = {
  nombre: "DURO CONCRETOS",
  direccion: "LAZARO CARDENAS 2225 PISO3INT-B DEL VALLE ORIENTE",
  cp: "66260",
  telefono: "8120000852",
  email: "Ofertas@duroconcretos.com",
};

type Periodo = "mes" | "mes_anterior" | "tres_meses" | "anio" | "todo" | "personalizado";
const PERIODOS: { k: Periodo; label: string }[] = [
  { k: "mes", label: "Este mes" },
  { k: "mes_anterior", label: "Mes anterior" },
  { k: "tres_meses", label: "Últimos 3 meses" },
  { k: "anio", label: "Este año" },
  { k: "todo", label: "Todo" },
  { k: "personalizado", label: "Personalizado" },
];

function rangoPeriodo(p: Periodo, hoy: string, primerMovimiento: string): [string, string] {
  const [y, m] = hoy.split("-").map(Number);
  const iso = (yy: number, mm: number, dd: number) => `${yy}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
  const ultimoDia = (yy: number, mm: number) => new Date(yy, mm, 0).getDate();
  if (p === "mes_anterior") {
    const yy = m === 1 ? y - 1 : y, mm = m === 1 ? 12 : m - 1;
    return [iso(yy, mm, 1), iso(yy, mm, ultimoDia(yy, mm))];
  }
  if (p === "tres_meses") {
    const d = new Date(y, m - 3, 1);
    return [iso(d.getFullYear(), d.getMonth() + 1, 1), hoy];
  }
  if (p === "anio") return [iso(y, 1, 1), hoy];
  if (p === "todo") return [primerMovimiento && primerMovimiento < hoy ? primerMovimiento : hoy, hoy];
  return [iso(y, m, 1), hoy];
}

const money = (n: number) => `${n < 0 ? "-" : ""}$${Math.abs(n).toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function estadoSaldo(s: number) {
  if (s > 0.009) return { label: "Por cobrar", cls: "text-red-600", chip: "bg-red-50 text-red-700 border-red-200" };
  if (s < -0.009) return { label: "Saldo a favor", cls: "text-blue-600", chip: "bg-blue-50 text-blue-700 border-blue-200" };
  return { label: "Al corriente", cls: "text-emerald-600", chip: "bg-emerald-50 text-emerald-700 border-emerald-200" };
}

export default function EstadoCuentaClientesPage() {
  const hoy = todayCST();
  const [loading, setLoading] = useState(true);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [progs, setProgs] = useState<ProgCuenta[]>([]);
  const [pagos, setPagos] = useState<PagoCuenta[]>([]);
  const [recibos, setRecibos] = useState<ReciboCuenta[]>([]);
  const [empresa, setEmpresa] = useState<EmpresaEstado>(EMPRESA_DEFAULT);
  const [cliente, setCliente] = useState("");
  const [busquedaCliente, setBusquedaCliente] = useState("");
  const [soloConSaldo, setSoloConSaldo] = useState(true);
  const [periodo, setPeriodo] = useState<Periodo>("mes");
  const [rango, setRango] = useState<[string, string]>(() => rangoPeriodo("mes", hoy, ""));
  const [tipoFiltro, setTipoFiltro] = useState<"todos" | "cargos" | "abonos">("todos");
  const [query, setQuery] = useState("");
  const [generando, setGenerando] = useState(false);

  useEffect(() => {
    Promise.all([
      getCollectionDocs<Cliente>(COLLECTIONS.clientes),
      getCollectionDocs<ProgCuenta>(COLLECTIONS.programaciones),
      getCollectionDocs<PagoCuenta>(COLLECTIONS.pagos),
      getCollectionDocs<ReciboCuenta>(COLLECTIONS.remisiones),
      getDocument<EmpresaEstado>(COLLECTIONS.configuracion, "empresa-remisiones").catch(() => null),
    ]).then(([cls, ps, gs, rs, emp]) => {
      setClientes(cls);
      setProgs(ps);
      setPagos(gs);
      setRecibos(recibosDeCuenta(rs));
      if (emp) setEmpresa({ ...EMPRESA_DEFAULT, ...emp });
    }).catch((e) => {
      console.error("[estado de cuenta] carga:", e);
      window.dispatchEvent(new CustomEvent("duro:toast", { detail: { type: "error", message: "No se pudo cargar la información. Recarga la página." } }));
    }).finally(() => setLoading(false));
  }, []);

  // Lista de clientes igual que Cobros: actividad de la planta activa, con su saldo.
  const listaClientes = useMemo(() => {
    const progsP = filterByPlanta(progs), pagosP = filterByPlanta(pagos), recibosP = filterByPlanta(recibos);
    const nombres = new Map<string, string>();
    const add = (n?: string) => { const k = normCliente(n); if (k && !nombres.has(k)) nombres.set(k, (n ?? "").trim()); };
    progsP.forEach((p) => { if (!p.origenRecibo) add(p.cliente); });
    pagosP.forEach((p) => add(p.cliente));
    recibosP.forEach((r) => { if (calculateConcreteReceiptTotal(r as ConcreteReceipt).resta > 0.01) add(r.cliente); });
    return Array.from(nombres.entries()).map(([k, nombre]) => {
      const r = resumenCuentaCliente({
        progs: progsP.filter((p) => normCliente(p.cliente) === k),
        pagos: pagosP.filter((p) => normCliente(p.cliente) === k),
        recibos: recibosP.filter((x) => normCliente(x.cliente) === k),
      });
      return { nombre, key: k, saldo: r.saldo };
    }).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  }, [progs, pagos, recibos]);

  const clientesVisibles = useMemo(() => listaClientes.filter((c) =>
    (!soloConSaldo || Math.abs(c.saldo) > 0.009 || normCliente(c.nombre) === normCliente(cliente)) &&
    (!busquedaCliente.trim() || c.key.includes(normCliente(busquedaCliente))),
  ), [listaClientes, soloConSaldo, busquedaCliente, cliente]);

  // Cuenta del cliente: todas las plantas, igual que el detalle de Cobros.
  const cuenta = useMemo(() => {
    if (!cliente) return null;
    const k = normCliente(cliente);
    const data = {
      progs: progs.filter((p) => normCliente(p.cliente) === k),
      pagos: pagos.filter((p) => normCliente(p.cliente) === k),
      recibos: recibos.filter((r) => normCliente(r.cliente) === k),
    };
    const movimientos = movimientosCuentaCliente(data);
    return { resumen: resumenCuentaCliente(data), movimientos };
  }, [cliente, progs, pagos, recibos]);

  const clienteInfo = useMemo(() => {
    if (!cliente) return null;
    const k = normCliente(cliente);
    return clientes.find((c) => normCliente(c.razonSocial) === k || normCliente(c.nombreComercial) === k) ?? null;
  }, [clientes, cliente]);

  const primerMovimiento = cuenta?.movimientos[0]?.fecha ?? "";
  const [inicio, fin] = periodo === "personalizado" ? rango : rangoPeriodo(periodo, hoy, primerMovimiento);
  const estado = useMemo(() => (cuenta ? estadoDeCuentaPeriodo(cuenta.movimientos, inicio, fin) : null), [cuenta, inicio, fin]);
  const antiguedad = useMemo(
    () => (cuenta ? antiguedadSaldos(cuenta.movimientos, hoy, clienteInfo?.diasCredito ?? 0) : null),
    [cuenta, hoy, clienteInfo],
  );
  const movimientosVisibles = useMemo(() => (estado?.movimientos ?? []).filter((m) =>
    (tipoFiltro === "todos" || (tipoFiltro === "cargos" ? m.cargo > 0 : m.abono > 0)) &&
    matchesQuery(query, [m.referencia, m.concepto, ETIQUETA_TIPO[m.tipo], m.planta ?? ""]),
  ), [estado, tipoFiltro, query]);

  function elegirPeriodo(p: Periodo) {
    if (p === "personalizado") setRango([inicio, fin]);
    setPeriodo(p);
  }

  function datosExport() {
    return {
      empresa,
      cliente: {
        nombre: clienteInfo?.razonSocial || cliente,
        rfc: clienteInfo?.rfc,
        contacto: clienteInfo?.contacto,
        telefono: clienteInfo?.telefono,
        email: clienteInfo?.email,
        diasCredito: clienteInfo?.diasCredito,
        limiteCredito: clienteInfo?.limiteCredito,
      },
      inicio, fin,
      emitido: new Date().toLocaleString("es-MX", { dateStyle: "short", timeStyle: "short" }),
      saldoInicial: estado!.saldoInicial, cargos: estado!.cargos, abonos: estado!.abonos, saldoFinal: estado!.saldoFinal,
      saldoTotal: cuenta!.resumen.saldo, compras: cuenta!.resumen.compras, pagos: cuenta!.resumen.pagos,
      posteriores: estado!.posteriores, antiguedad: antiguedad!, movimientos: estado!.movimientos,
    };
  }

  const nombreArchivo = () => `estado-cuenta-${(clienteInfo?.razonSocial || cliente).replace(/[^a-zA-Z0-9]+/g, "-").slice(0, 40)}-${inicio}-a-${fin}`;

  function descargarPdf() {
    if (!estado || !cuenta) return;
    setGenerando(true);
    try {
      generarEstadoCuentaPdf(datosExport()).save(`${nombreArchivo()}.pdf`);
    } catch (e) {
      console.error("[estado de cuenta] pdf:", e);
      window.dispatchEvent(new CustomEvent("duro:toast", { detail: { type: "error", message: "No se pudo generar el PDF." } }));
    } finally {
      setGenerando(false);
    }
  }

  async function descargarExcel() {
    if (!estado || !cuenta) return;
    const XLSX = await import("xlsx");
    const d = datosExport();
    const filas: (string | number)[][] = [
      [empresa.nombre], ["Estado de cuenta"], [`Cliente: ${d.cliente.nombre}`], [`RFC: ${d.cliente.rfc ?? ""}`],
      [`Periodo: ${fechaCorta(inicio)} al ${fechaCorta(fin)}`], [],
      ["Fecha", "Tipo", "Referencia", "Concepto", "Planta", "Cargo", "Abono", "Saldo"],
      [fechaCorta(inicio), "", "", "Saldo inicial", "", "", "", d.saldoInicial],
      ...d.movimientos.map((m) => [fechaCorta(m.fecha), ETIQUETA_TIPO[m.tipo], m.referencia, m.concepto, m.planta ?? "", m.cargo || "", m.abono || "", m.saldo]),
      ["", "", "", `Saldo al ${fechaCorta(fin)}`, "", d.cargos, d.abonos, d.saldoFinal],
      [], ["Saldo total a la fecha", d.saldoTotal],
      [], ["Antigüedad de saldos"],
      ["Corriente", d.antiguedad.corriente], ["1 a 30 días", d.antiguedad.d1_30], ["31 a 60 días", d.antiguedad.d31_60],
      ["61 a 90 días", d.antiguedad.d61_90], ["Más de 90 días", d.antiguedad.mas90],
    ];
    const ws = XLSX.utils.aoa_to_sheet(filas);
    ws["!cols"] = [{ wch: 12 }, { wch: 12 }, { wch: 22 }, { wch: 48 }, { wch: 11 }, { wch: 14 }, { wch: 14 }, { wch: 14 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Estado de cuenta");
    XLSX.writeFile(wb, `${nombreArchivo()}.xlsx`);
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-32 text-sm text-gray-500">
        <Loader2 size={16} className="animate-spin" /> Cargando cuentas…
      </div>
    );
  }

  const sal = cuenta ? estadoSaldo(cuenta.resumen.saldo) : null;
  const cubos = antiguedad ? [
    { k: "Corriente", v: antiguedad.corriente },
    { k: "1 a 30 días", v: antiguedad.d1_30 },
    { k: "31 a 60 días", v: antiguedad.d31_60 },
    { k: "61 a 90 días", v: antiguedad.d61_90 },
    { k: "Más de 90 días", v: antiguedad.mas90 },
  ] : [];

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-[300px_minmax(0,1fr)]">
      {/* ── Lista de clientes ── */}
      <aside className="rounded-2xl border border-gray-100 bg-white xl:sticky xl:top-4 xl:self-start" aria-label="Clientes">
        <div className="border-b border-gray-100 p-4">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-gray-400">Clientes</p>
          <div className="relative mt-2">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              value={busquedaCliente}
              onChange={(e) => setBusquedaCliente(e.target.value)}
              placeholder="Buscar cliente…"
              className="w-full rounded-xl border border-gray-200 py-2 pl-8 pr-3 text-sm text-gray-900 focus:border-[#CC2229]/60 focus:outline-none"
            />
          </div>
          <label className="mt-2 flex cursor-pointer items-center gap-2 text-xs text-gray-500">
            <input type="checkbox" checked={soloConSaldo} onChange={(e) => setSoloConSaldo(e.target.checked)} className="h-3.5 w-3.5 accent-[#CC2229]" />
            Solo con saldo
          </label>
        </div>
        <ul className="max-h-[70vh] overflow-y-auto py-1">
          {clientesVisibles.length === 0 && <li className="px-4 py-6 text-center text-xs text-gray-400">Sin clientes</li>}
          {clientesVisibles.map((c) => {
            const activo = normCliente(c.nombre) === normCliente(cliente);
            const e = estadoSaldo(c.saldo);
            return (
              <li key={c.key}>
                <button
                  type="button"
                  onClick={() => { setCliente(c.nombre); setQuery(""); setTipoFiltro("todos"); }}
                  aria-current={activo ? "true" : undefined}
                  className={`flex w-full items-center gap-2 border-l-2 px-4 py-2.5 text-left transition-colors cursor-pointer ${activo ? "border-[#CC2229] bg-gray-50" : "border-transparent hover:bg-gray-50"}`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-gray-800">{c.nombre}</span>
                    <span className={`block text-xs tabular-nums ${e.cls}`}>{Math.abs(c.saldo) > 0.009 ? money(c.saldo) : e.label}</span>
                  </span>
                  <ChevronRight size={14} className="shrink-0 text-gray-300" />
                </button>
              </li>
            );
          })}
        </ul>
      </aside>

      {/* ── Estado de cuenta ── */}
      <section className="min-w-0 space-y-4">
        {!cuenta || !estado || !antiguedad || !sal ? (
          <div className="rounded-2xl border border-gray-100 bg-white px-6 py-20 text-center">
            <p className="text-sm font-semibold text-gray-700">Selecciona un cliente</p>
            <p className="mt-1 text-xs text-gray-400">Los saldos se calculan igual que en Cobros: pedidos, pagos y recibos de todas las plantas.</p>
          </div>
        ) : (
          <>
            {/* Encabezado del cliente */}
            <div className="rounded-2xl border border-gray-100 bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-gray-400">Estado de cuenta</p>
                  <h2 className="mt-1 truncate text-lg font-bold text-gray-900" data-testid="ec-cliente">{clienteInfo?.razonSocial || cliente}</h2>
                  <p className="mt-0.5 text-xs text-gray-500">
                    {[clienteInfo?.rfc && `RFC ${clienteInfo.rfc}`, clienteInfo?.contacto, clienteInfo?.telefono, clienteInfo?.diasCredito ? `${clienteInfo.diasCredito} días de crédito` : null]
                      .filter(Boolean).join(" · ") || "Cliente sin ficha en CRM"}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link href="/finanzas/cobros" className="flex items-center gap-1.5 rounded-xl border border-gray-200 px-3 py-2 text-xs font-semibold text-gray-600 hover:border-gray-300 hover:text-gray-900">
                    Ver en Cobros
                  </Link>
                  <button
                    type="button"
                    onClick={() => void descargarExcel()}
                    className="flex items-center gap-1.5 rounded-xl border border-gray-200 px-3 py-2 text-xs font-semibold text-gray-600 hover:border-emerald-300 hover:text-emerald-700 cursor-pointer"
                  >
                    <FileSpreadsheet size={14} /> Excel
                  </button>
                  <button
                    type="button"
                    onClick={descargarPdf}
                    disabled={generando}
                    className="flex items-center gap-1.5 rounded-xl bg-[#CC2229] px-4 py-2 text-xs font-semibold text-white hover:bg-[#B01E24] disabled:opacity-60 cursor-pointer"
                  >
                    {generando ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />} Descargar PDF
                  </button>
                </div>
              </div>

              {/* Resumen igual que Cobros */}
              <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3" data-testid="ec-resumen">
                <div className="rounded-xl border border-gray-100 p-4">
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-gray-400">{cuenta.resumen.modelo === "recibos" ? "Facturado" : "Compras"}</p>
                  <p className="mt-1 text-xl font-bold tabular-nums text-gray-900">{money(cuenta.resumen.compras)}</p>
                </div>
                <div className="rounded-xl border border-gray-100 p-4">
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-gray-400">{cuenta.resumen.modelo === "recibos" ? "Cobrado" : "Pagos"}</p>
                  <p className="mt-1 text-xl font-bold tabular-nums text-emerald-700">{money(cuenta.resumen.pagos)}</p>
                </div>
                <div className="rounded-xl border border-gray-100 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[10px] font-semibold uppercase tracking-widest text-gray-400">Saldo a la fecha</p>
                    <span className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${sal.chip}`}>{sal.label}</span>
                  </div>
                  <p className={`mt-1 text-xl font-bold tabular-nums ${sal.cls}`} data-testid="ec-saldo">{money(cuenta.resumen.saldo)}</p>
                </div>
              </div>

              {/* Antigüedad de saldos */}
              <div className="mt-4">
                <p className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-gray-400">Antigüedad de saldos</p>
                <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-gray-100 bg-gray-100 sm:grid-cols-5" data-testid="ec-antiguedad">
                  {cubos.map((c, i) => (
                    <div key={c.k} className="bg-white px-3 py-2.5">
                      <p className="text-[11px] text-gray-500">{c.k}</p>
                      <p className={`text-sm font-semibold tabular-nums ${c.v > 0.009 && i >= 2 ? "text-red-600" : "text-gray-900"}`}>{money(c.v)}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Periodo y movimientos */}
            <div className="rounded-2xl border border-gray-100 bg-white">
              <div className="flex flex-wrap items-end justify-between gap-3 border-b border-gray-100 p-4">
                <div>
                  <p className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-gray-400">Periodo</p>
                  <div className="flex flex-wrap gap-1" role="group" aria-label="Periodo">
                    {PERIODOS.map((p) => (
                      <button
                        key={p.k}
                        type="button"
                        onClick={() => elegirPeriodo(p.k)}
                        aria-pressed={periodo === p.k}
                        className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${periodo === p.k ? "bg-[#CC2229] text-white" : "text-gray-500 hover:bg-gray-100 hover:text-gray-800"}`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>
                {periodo === "personalizado" && (
                  <div className="flex items-center gap-2 text-xs text-gray-500">
                    <input type="date" aria-label="Desde" value={rango[0]} max={rango[1]} onChange={(e) => setRango([e.target.value, rango[1]])} className="rounded-lg border border-gray-200 px-2 py-1.5 text-gray-900" />
                    <span>al</span>
                    <input type="date" aria-label="Hasta" value={rango[1]} min={rango[0]} onChange={(e) => setRango([rango[0], e.target.value])} className="rounded-lg border border-gray-200 px-2 py-1.5 text-gray-900" />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-px border-b border-gray-100 bg-gray-100 sm:grid-cols-4" data-testid="ec-periodo">
                {[
                  { id: "inicial", k: `Saldo inicial (${fechaCorta(inicio)})`, v: estado.saldoInicial, c: "text-gray-900" },
                  { id: "cargos", k: "Cargos", v: estado.cargos, c: "text-gray-900" },
                  { id: "abonos", k: "Abonos", v: estado.abonos, c: "text-emerald-700" },
                  { id: "corte", k: `Saldo al ${fechaCorta(fin)}`, v: estado.saldoFinal, c: estadoSaldo(estado.saldoFinal).cls },
                ].map((x) => (
                  <div key={x.id} className="bg-white px-4 py-3">
                    <p className="text-[11px] text-gray-500">{x.k}</p>
                    <p className={`text-base font-bold tabular-nums ${x.c}`}>{money(x.v)}</p>
                  </div>
                ))}
              </div>

              {estado.posteriores > 0 && (
                <p className="border-b border-gray-100 bg-amber-50 px-4 py-2 text-xs text-amber-800">
                  Hay {estado.posteriores} movimiento{estado.posteriores !== 1 ? "s" : ""} con fecha posterior al {fechaCorta(fin)} (por ejemplo, pedidos programados). Están incluidos en el saldo a la fecha.
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="flex gap-1" role="group" aria-label="Tipo de movimiento">
                  {([["todos", "Todos"], ["cargos", "Cargos"], ["abonos", "Abonos"]] as const).map(([k, l]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setTipoFiltro(k)}
                      aria-pressed={tipoFiltro === k}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer ${tipoFiltro === k ? "border-gray-300 bg-gray-100 text-gray-900" : "border-gray-200 text-gray-500 hover:text-gray-800"}`}
                    >
                      {l}
                    </button>
                  ))}
                </div>
                <div className="relative">
                  <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Buscar referencia o concepto…"
                    className="w-64 max-w-full rounded-xl border border-gray-200 py-2 pl-8 pr-7 text-sm text-gray-900 focus:border-[#CC2229]/60 focus:outline-none"
                  />
                  {query && (
                    <button type="button" onClick={() => setQuery("")} aria-label="Limpiar búsqueda" className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 cursor-pointer">
                      <X size={12} />
                    </button>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] text-sm" data-testid="ec-tabla">
                  <thead>
                    <tr className="border-y border-gray-100 bg-gray-50 text-left text-[10px] font-semibold uppercase tracking-wider text-gray-500">
                      <th className="px-4 py-2.5">Fecha</th>
                      <th className="px-3 py-2.5">Tipo</th>
                      <th className="px-3 py-2.5">Referencia</th>
                      <th className="px-3 py-2.5">Concepto</th>
                      <th className="px-3 py-2.5 text-right">Cargo</th>
                      <th className="px-3 py-2.5 text-right">Abono</th>
                      <th className="px-4 py-2.5 text-right">Saldo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    <tr className="bg-blue-50/40">
                      <td className="px-4 py-2 text-xs text-gray-500 tabular-nums">{fechaCorta(inicio)}</td>
                      <td className="px-3 py-2" />
                      <td className="px-3 py-2" />
                      <td className="px-3 py-2 text-xs font-semibold text-gray-700">Saldo inicial</td>
                      <td className="px-3 py-2" />
                      <td className="px-3 py-2" />
                      <td className="px-4 py-2 text-right text-xs font-semibold tabular-nums text-gray-900">{money(estado.saldoInicial)}</td>
                    </tr>
                    {movimientosVisibles.length === 0 ? (
                      <tr><td colSpan={7} className="px-4 py-10 text-center text-xs text-gray-400">Sin movimientos en este periodo</td></tr>
                    ) : movimientosVisibles.map((m: MovimientoConSaldo) => (
                      <tr key={m.id} className="hover:bg-gray-50/60">
                        <td className="whitespace-nowrap px-4 py-2 text-xs text-gray-500 tabular-nums">{fechaCorta(m.fecha)}</td>
                        <td className="px-3 py-2 text-xs text-gray-600">{ETIQUETA_TIPO[m.tipo]}</td>
                        <td className="whitespace-nowrap px-3 py-2 font-mono text-xs text-gray-700">{m.referencia}</td>
                        <td className="max-w-[320px] px-3 py-2 text-xs text-gray-700">
                          <span className="line-clamp-2">{m.concepto}</span>
                          {m.planta && <span className="text-[10px] text-gray-400">{m.planta}</span>}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-right text-xs tabular-nums text-gray-900">{m.cargo ? money(m.cargo) : ""}</td>
                        <td className="whitespace-nowrap px-3 py-2 text-right text-xs tabular-nums text-emerald-700">{m.abono ? money(m.abono) : ""}</td>
                        <td className={`whitespace-nowrap px-4 py-2 text-right text-xs font-semibold tabular-nums ${m.saldo > 0.009 ? "text-gray-900" : "text-emerald-700"}`}>{money(m.saldo)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-gray-200 bg-gray-50 text-xs font-semibold">
                      <td colSpan={4} className="px-4 py-2.5 text-gray-700">Saldo al {fechaCorta(fin)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-gray-900">{money(estado.cargos)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-emerald-700">{money(estado.abonos)}</td>
                      <td className={`px-4 py-2.5 text-right tabular-nums ${estadoSaldo(estado.saldoFinal).cls}`} data-testid="ec-saldo-corte">{money(estado.saldoFinal)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
              {(tipoFiltro !== "todos" || query) && (
                <p className="border-t border-gray-100 px-4 py-2 text-[11px] text-gray-400">
                  Filtro activo: la columna Saldo conserva el saldo corrido de todos los movimientos del periodo.
                </p>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
