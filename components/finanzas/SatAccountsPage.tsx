"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronsUpDown,
  Clock,
  DollarSign,
  FileSpreadsheet,
  FileText,
  Filter,
  Link2,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Table2,
  Trash2,
  X,
} from "lucide-react";
import KPICard from "@/components/KPICard";
import StatusBadge from "@/components/StatusBadge";
import ClienteCombobox from "@/components/ClienteCombobox";
import CargaMasivaModal from "@/components/finanzas/CargaMasivaModal";
import AppSelect from "@/components/AppSelect";
import { upsertDocument, deleteDocument, getDocument, COLLECTIONS } from "@/lib/db";
import { withPlantaTag } from "@/lib/auth";
import { useCollectionRaw, useCollectionWithLoading } from "@/lib/useCollection";
import type { SatDownloadKind } from "@/lib/satDownloads";
import { todayCST } from "@/lib/dateUtils";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface Cuenta {
  id?: string;
  // Datos CFDI / SAT
  estadoSAT: "Vigente" | "Cancelado" | "Sustituida";
  tipo: "Factura" | "Nota de Crédito" | "Complemento de Pago";
  serie: string;
  uuid: string;
  uuidRelacion: string;
  rfc: string;
  // Datos del documento
  fecha: string;
  folio: string;
  contraparte: string;
  concepto: string;
  subtotal: number;
  iva: number;
  total: number;
  formaPago: string;
  banco: string;       // COSEC. TC
  bancoPago?: string;  // BANCO (CxP: banco desde donde se paga)
  // CxP-específicos
  retenidoIVA?: number;
  retenidoISR?: number;
  ish?: number;
  // Cobro / pago
  montoPagado: number;
  vencimiento: string;
  status: "Pendiente" | "Parcial" | "Pagado" | "Vencido";
  notas?: string;
  abonos?: Abono[];
  programacionId?: string;
  planta?: string;
  categoria?: string;
}

interface Abono {
  fecha: string;
  monto: number;
  referencia?: string;
  metodoPago?: string;
  banco?: string;
  uuidComplemento?: string;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const todayISO = todayCST;

function isoToDisplay(iso: string) {
  if (!iso || !iso.includes("-")) return iso;
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

function displayToISO(display: string) {
  if (!display || !display.includes("/")) return display;
  const [d, m, y] = display.split("/");
  return `${y}-${m}-${d}`;
}

function currency(n: number) {
  return `$${n.toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function normalizeName(s: string): string {
  return s.trim().toUpperCase().replace(/\s+/g, " ");
}

function diasVencimiento(vencimiento: string): number {
  const iso = vencimiento.includes("/") ? displayToISO(vencimiento) : vencimiento;
  const due = new Date(`${iso}T00:00:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.ceil((due.getTime() - today.getTime()) / 86_400_000);
}

const BANCOS = ["BANREGIO", "BBVA", "SANTANDER", "BANAMEX", "BANORTE", "HSBC", "SCOTIABANK", "INBURSA", "BANBAJÍO", "OTRO"] as const;

const METODOS_PAGO_ABONO = ["Efectivo", "Tarjeta", "Transferencia"] as const;

const CATEGORIAS_CXP = [
  "Refacciones",
  "Mtto Transporte",
  "Mtto Plantas",
  "Papelería",
  "Gastos Varios",
  "Casetas y Peaje",
  "Materias Primas",
  "Seguros y Fianzas",
  "Combustibles",
  "Impuestos",
  "Uniformes",
  "Financieras",
  "Eq Electrónico",
  "Mobiliario y Equipo",
] as const;

function abonosEnMes(abonos: Abono[] | undefined, mes: string): Abono[] {
  if (!abonos || mes === "todos") return abonos ?? [];
  return abonos.filter((a) => {
    const f = a.fecha?.includes("/") ? displayToISO(a.fecha) : (a.fecha ?? "");
    return f.startsWith(mes);
  });
}

function computeStatus(cuenta: Cuenta): Cuenta["status"] {
  // Derive the real amount paid: prefer montoPagado but fall back to sum of abonos
  // so that records imported via bulk-load (where montoPagado may be 0 but abonos
  // already contain the full payment) are not misclassified.
  //
  // Use Number() coercion to handle Firestore values that may arrive as strings,
  // and round to 2 decimal places to eliminate floating-point precision errors
  // that accumulate when multiple abono additions make montoPagado slightly less
  // than total (e.g. 121474.99999999999 instead of 121475), causing a non-zero
  // saldo that would incorrectly classify a fully-paid record as "Parcial".
  const total = Math.round(Number(cuenta.total) * 100) / 100;
  const sumaAbonos = Math.round((cuenta.abonos ?? []).reduce((sum, a) => sum + (Math.round(Number(a.monto) * 100) / 100), 0) * 100) / 100;
  const rawMontoPagado = Math.round(Number(cuenta.montoPagado ?? 0) * 100) / 100;
  const montoPagado = Math.max(rawMontoPagado, sumaAbonos);
  const saldo = Math.round((total - montoPagado) * 100) / 100;
  if (saldo <= 0.01) return "Pagado";
  if (montoPagado > 0) return "Parcial";
  return "Pendiente";
}

const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

function mesLabel(iso: string): string {
  const d = iso.includes("/") ? displayToISO(iso) : iso;
  const [y, m] = d.split("-");
  return `${MESES[parseInt(m, 10) - 1]} ${y}`;
}

// ─── Categoria Cell (inline editable, acepta nuevas) ─────────────────────────

function CategoriaCell({
  value,
  onSave,
  categorias,
  dark = false,
}: {
  value: string;
  onSave: (cat: string) => void;
  categorias: string[];
  dark?: boolean;
}) {
  const base = dark
    ? `text-xs bg-[#1A1A1A] border rounded-lg px-2.5 py-1 focus:outline-none focus:border-blue-400 transition-colors cursor-pointer ${value ? "border-blue-500/50 text-blue-300 font-medium" : "border-[#3A3A3A] text-gray-400"}`
    : `text-[10px] bg-white border rounded px-1.5 py-0.5 w-32 focus:outline-none focus:border-blue-400 transition-colors cursor-pointer ${value ? "border-blue-200 text-blue-700 font-semibold" : "border-gray-200 text-gray-400"}`;

  return (
    <select
      value={value}
      onChange={(e) => onSave(e.target.value)}
      className={base}
    >
      <option value="">Sin categoría</option>
      {categorias.map((c) => <option key={c} value={c}>{c}</option>)}
    </select>
  );
}

// ─── Form Drawer ──────────────────────────────────────────────────────────────

function FormDrawer({
  open,
  kind,
  clientesList,
  categorias,
  onClose,
  onSave,
  initial,
  onAplicarNC,
  ncYaAplicada,
}: {
  open: boolean;
  kind: SatDownloadKind;
  clientesList: string[];
  categorias: string[];
  onClose: () => void;
  onSave: (data: Omit<Cuenta, "id" | "abonos" | "planta">) => Promise<void>;
  initial?: Cuenta;
  onAplicarNC?: () => void;
  ncYaAplicada?: boolean;
}) {
  const isCxp = kind === "cxp";

  const emptyForm = () => ({
    estadoSAT: "Vigente" as Cuenta["estadoSAT"],
    tipo: "Factura" as Cuenta["tipo"],
    serie: "F",
    uuid: "",
    uuidRelacion: "",
    rfc: "",
    fecha: todayISO(),
    folio: "",
    contraparte: "",
    concepto: "",
    subtotal: "",
    iva: "",
    retenidoIVA: "",
    retenidoISR: "",
    ish: "",
    formaPago: "99 - Por definir",
    banco: "",
    bancoPago: "",
    notas: "",
    categoria: "",
    progId: "",
  });

  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [progSearch, setProgSearch] = useState("");
  const [progOpen, setProgOpen] = useState(false);
  const progDropRef = useRef<HTMLDivElement>(null);
  const progSearchRef = useRef<HTMLInputElement>(null);
  const rawProgs = useCollectionRaw<{ id: string; folio?: string; cliente?: string; fecha?: string; total?: number; montoPagado?: number; nombreObra?: string }>(COLLECTIONS.programaciones);

  useEffect(() => {
    if (!progOpen) return;
    function handleClick(e: MouseEvent) {
      if (progDropRef.current && !progDropRef.current.contains(e.target as Node)) {
        setProgOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [progOpen]);

  useEffect(() => {
    if (!open) { setProgSearch(""); setProgOpen(false); return; }
    if (initial) {
      setForm({
        estadoSAT: initial.estadoSAT ?? "Vigente",
        tipo: initial.tipo ?? "Factura",
        serie: initial.serie ?? "F",
        uuid: initial.uuid ?? "",
        uuidRelacion: initial.uuidRelacion ?? "",
        rfc: initial.rfc ?? "",
        fecha: initial.fecha.includes("/") ? displayToISO(initial.fecha) : initial.fecha,
        folio: initial.folio ?? "",
        contraparte: initial.contraparte ?? "",
        concepto: initial.concepto ?? "",
        subtotal: String(initial.subtotal ?? ""),
        iva: String(initial.iva ?? ""),
        retenidoIVA: String(initial.retenidoIVA ?? ""),
        retenidoISR: String(initial.retenidoISR ?? ""),
        ish: String(initial.ish ?? ""),
        formaPago: initial.formaPago ?? "99 - Por definir",
        banco: initial.banco ?? "",
        bancoPago: initial.bancoPago ?? "",
        notas: initial.notas ?? "",
        categoria: initial.categoria ?? "",
        progId: initial.programacionId ?? "",
      });
    } else {
      setForm(emptyForm());
    }
  }, [open, initial]);

  const subtotalNum = parseFloat(form.subtotal) || 0;
  const ivaNum = parseFloat(form.iva) || (isCxp ? 0 : subtotalNum * 0.16);
  const retenidoIVANum = parseFloat(form.retenidoIVA) || 0;
  const retenidoISRNum = parseFloat(form.retenidoISR) || 0;
  const ishNum = parseFloat(form.ish) || 0;
  const totalNum = subtotalNum + ivaNum - retenidoIVANum - retenidoISRNum - ishNum;

  async function handleSave() {
    if (!form.contraparte || totalNum <= 0) return;
    setSaving(true);
    try {
      await onSave({
        estadoSAT: form.estadoSAT,
        tipo: form.tipo,
        serie: form.serie,
        uuid: form.uuid,
        uuidRelacion: form.uuidRelacion,
        rfc: form.rfc,
        fecha: isoToDisplay(form.fecha),
        folio: form.folio,
        contraparte: form.contraparte,
        concepto: form.concepto,
        subtotal: subtotalNum,
        iva: ivaNum,
        ...(isCxp && { retenidoIVA: retenidoIVANum, retenidoISR: retenidoISRNum, ish: ishNum, bancoPago: form.bancoPago, categoria: form.categoria || "" }),
        ...(!isCxp && form.progId ? { programacionId: form.progId } : {}),
        total: totalNum,
        formaPago: form.formaPago,
        banco: form.banco,
        montoPagado: initial?.montoPagado ?? 0,
        vencimiento: initial?.vencimiento || isoToDisplay(form.fecha),
        status: initial?.status ?? "Pendiente",
        notas: form.notas,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  }

  const inp = "w-full bg-white border border-gray-200 rounded-xl px-3.5 py-2.5 text-gray-900 text-sm placeholder-gray-400 focus:outline-none focus:border-[#CC2229]/60 focus:ring-1 focus:ring-[#CC2229]/20 transition-colors";
  const lbl = "block text-[10px] font-semibold uppercase tracking-widest text-gray-500 mb-1.5";
  const contraparteLabel = kind === "cxc" ? "Nombre Receptor" : "Nombre Emisor";
  const rfcLabel = kind === "cxc" ? "RFC Receptor" : "RFC Emisor";
  const isEditing = !!initial;
  const title = isEditing
    ? (kind === "cxc" ? "Editar cuenta por cobrar" : "Editar cuenta por pagar")
    : (kind === "cxc" ? "Nueva cuenta por cobrar" : "Nueva cuenta por pagar");

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
      <div className="relative ml-auto flex h-full w-full max-w-lg flex-col bg-white border-l border-gray-200 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#CC2229]/10 text-[#CC2229]">
              <FileText size={18} />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-gray-900">{title}</h2>
              <p className="text-xs text-gray-500">Completa los datos del documento</p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-xl p-2 text-gray-400 hover:bg-gray-100 transition-colors cursor-pointer">
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {/* Datos CFDI */}
          <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">Datos CFDI / SAT</p>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={lbl}>Estado SAT</label>
              <AppSelect value={form.estadoSAT} onChange={(e) => setForm({ ...form, estadoSAT: e.target.value as Cuenta["estadoSAT"] })}>
                <option>Vigente</option>
                <option>Cancelado</option>
                <option>Sustituida</option>
              </AppSelect>
            </div>
            <div>
              <label className={lbl}>Tipo</label>
              <AppSelect value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value as Cuenta["tipo"] })}>
                <option>Factura</option>
                <option>Nota de Crédito</option>
                <option>Complemento de Pago</option>
              </AppSelect>
            </div>
            <div>
              <label className={lbl}>Serie</label>
              <input type="text" value={form.serie} onChange={(e) => setForm({ ...form, serie: e.target.value })} placeholder="F" className={inp} />
            </div>
            <div>
              <label className={lbl}>{rfcLabel}</label>
              <input type="text" value={form.rfc} onChange={(e) => setForm({ ...form, rfc: e.target.value.toUpperCase() })} placeholder={`RFC del ${isCxp ? "emisor" : "receptor"}`} className={`${inp} uppercase`} />
            </div>
            <div className="col-span-2">
              <label className={lbl}>UUID (Folio fiscal)</label>
              <input type="text" value={form.uuid} onChange={(e) => setForm({ ...form, uuid: e.target.value.toUpperCase() })} placeholder="XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX" className={`${inp} font-mono text-xs uppercase`} />
            </div>
            <div className="col-span-2">
              <label className={lbl}>UUID Relación</label>
              <input type="text" value={form.uuidRelacion} onChange={(e) => setForm({ ...form, uuidRelacion: e.target.value.toUpperCase() })} placeholder="Solo si aplica (complemento de pago)" className={`${inp} font-mono text-xs uppercase`} />
            </div>
          </div>

          {/* Datos del documento */}
          <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400 pt-1">Documento</p>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={lbl}>Fecha de emisión</label>
              <input type="date" value={form.fecha} onChange={(e) => setForm({ ...form, fecha: e.target.value })} className={inp} />
            </div>
            <div>
              <label className={lbl}>Folio / # factura</label>
              <input type="text" value={form.folio} onChange={(e) => setForm({ ...form, folio: e.target.value })} placeholder="5884" className={inp} />
            </div>
          </div>
          <div>
            {kind === "cxc" ? (
              <ClienteCombobox
                label={contraparteLabel}
                required
                value={form.contraparte}
                onChange={(v) => setForm({ ...form, contraparte: v })}
                options={clientesList}
                placeholder="Buscar nombre receptor…"
              />
            ) : (
              <>
                <label className={lbl}>{contraparteLabel}</label>
                <input
                  type="text"
                  value={form.contraparte}
                  onChange={(e) => setForm({ ...form, contraparte: e.target.value })}
                  placeholder="Nombre del proveedor"
                  className={inp}
                />
              </>
            )}
          </div>
          <div>
            <label className={lbl}>Concepto</label>
            <input type="text" value={form.concepto} onChange={(e) => setForm({ ...form, concepto: e.target.value })} placeholder="Ej: Suministro de concreto fc=200" className={inp} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={lbl}>Subtotal ($)</label>
              <input type="number" min="0" step="0.01" value={form.subtotal} onChange={(e) => setForm({ ...form, subtotal: e.target.value })} placeholder="0.00" className={inp} onWheel={(e) => e.currentTarget.blur()} />
            </div>
            <div>
              <label className={lbl}>IVA 16% ($)</label>
              <input type="number" min="0" step="0.01" value={form.iva} onChange={(e) => setForm({ ...form, iva: e.target.value })} placeholder={subtotalNum ? String(Math.round(subtotalNum * 0.16)) : "0.00"} className={inp} onWheel={(e) => e.currentTarget.blur()} />
            </div>
            {isCxp && (
              <>
                <div>
                  <label className={lbl}>Retenido IVA ($)</label>
                  <input type="number" min="0" step="0.01" value={form.retenidoIVA} onChange={(e) => setForm({ ...form, retenidoIVA: e.target.value })} placeholder="0.00" className={inp} onWheel={(e) => e.currentTarget.blur()} />
                </div>
                <div>
                  <label className={lbl}>Retenido ISR ($)</label>
                  <input type="number" min="0" step="0.01" value={form.retenidoISR} onChange={(e) => setForm({ ...form, retenidoISR: e.target.value })} placeholder="0.00" className={inp} onWheel={(e) => e.currentTarget.blur()} />
                </div>
                <div>
                  <label className={lbl}>ISH ($)</label>
                  <input type="number" min="0" step="0.01" value={form.ish} onChange={(e) => setForm({ ...form, ish: e.target.value })} placeholder="0.00" className={inp} onWheel={(e) => e.currentTarget.blur()} />
                </div>
              </>
            )}
          </div>
          {totalNum > 0 && (
            <div className="rounded-xl bg-gray-50 border border-gray-200 px-4 py-3 flex items-center justify-between">
              <span className="text-sm text-gray-600 font-medium">Total</span>
              <span className="text-lg font-bold text-gray-900">{currency(totalNum)}</span>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={lbl}>Forma de pago</label>
              <AppSelect value={form.formaPago} onChange={(e) => setForm({ ...form, formaPago: e.target.value })}>
                <option>99 - Por definir</option>
                <option>01 - Efectivo</option>
                <option>03 - Transferencia electrónica</option>
                <option>04 - Tarjeta de crédito</option>
                <option>28 - Tarjeta de débito</option>
              </AppSelect>
            </div>
            <div>
              <label className={lbl}>COSEC. TC</label>
              <input type="text" value={form.banco} onChange={(e) => setForm({ ...form, banco: e.target.value })} placeholder="BBVA 28/1" className={inp} />
            </div>
            {isCxp && (
              <div className="col-span-2">
                <label className={lbl}>BANCO</label>
                <input type="text" value={form.bancoPago} onChange={(e) => setForm({ ...form, bancoPago: e.target.value })} placeholder="bbva 02/12" className={inp} />
              </div>
            )}
          </div>
          <div>
            <label className={lbl}>Notas</label>
            <input type="text" value={form.notas} onChange={(e) => setForm({ ...form, notas: e.target.value })} placeholder="Opcional" className={inp} />
          </div>
          {!isCxp && (() => {
            const selectedProg = form.progId ? rawProgs.find((p) => p.id === form.progId) : null;
            const filteredProgs = rawProgs
              .filter((p) => {
                if (!progSearch) return true;
                const q = progSearch.toLowerCase();
                return (
                  (p.folio ?? "").toLowerCase().includes(q) ||
                  (p.cliente ?? "").toLowerCase().includes(q) ||
                  (p.nombreObra ?? "").toLowerCase().includes(q) ||
                  String(p.total ?? "").includes(q)
                );
              })
              .sort((a, b) => (b.folio ?? "").localeCompare(a.folio ?? ""));

            const fmtMXN = (n?: number) => n != null
              ? `$${n.toLocaleString("es-MX", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`
              : null;

            return (
              <div ref={progDropRef}>
                <label className={lbl}>Programación vinculada <span className="normal-case text-gray-400 font-normal">(opcional)</span></label>
                {/* Trigger */}
                <button
                  type="button"
                  onClick={() => { setProgOpen((o) => !o); setTimeout(() => progSearchRef.current?.focus(), 50); }}
                  className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm border border-gray-200 rounded-xl bg-white hover:border-[#CC2229]/40 focus:outline-none focus:border-[#CC2229] focus:ring-1 focus:ring-[#CC2229]/20 transition-colors cursor-pointer"
                >
                  <span className={selectedProg ? "text-gray-900 truncate" : "text-gray-400"}>
                    {selectedProg
                      ? `${selectedProg.folio ? `#${selectedProg.folio}` : selectedProg.id.slice(-6)} · ${selectedProg.cliente ?? "—"}${selectedProg.nombreObra ? ` — ${selectedProg.nombreObra}` : ""}`
                      : "— Sin vincular —"}
                  </span>
                  <ChevronDown size={14} className={`text-gray-400 shrink-0 transition-transform ${progOpen ? "rotate-180" : ""}`} />
                </button>

                {progOpen && (
                  <div className="mt-1 border border-gray-200 rounded-xl bg-white shadow-sm overflow-hidden">
                    {/* Search */}
                    <div className="relative p-2 border-b border-gray-100">
                      <Search size={13} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                      <input
                        ref={progSearchRef}
                        type="text"
                        value={progSearch}
                        onChange={(e) => setProgSearch(e.target.value)}
                        placeholder="Buscar folio, cliente, obra o monto…"
                        className="w-full pl-7 pr-3 py-1.5 text-sm bg-gray-50 border border-gray-100 rounded-lg focus:outline-none focus:border-[#CC2229] focus:ring-1 focus:ring-[#CC2229]/20 transition-colors"
                      />
                    </div>
                    {/* List */}
                    <div className="max-h-64 overflow-y-auto">
                      <button
                        type="button"
                        onClick={() => { setForm({ ...form, progId: "" }); setProgOpen(false); setProgSearch(""); }}
                        className={`w-full text-left px-4 py-2.5 text-sm transition-colors cursor-pointer ${!form.progId ? "bg-[#CC2229]/5 text-[#CC2229] font-semibold" : "text-gray-500 hover:bg-gray-50"}`}
                      >
                        — Sin vincular —
                      </button>
                      {filteredProgs.length === 0 ? (
                        <p className="px-4 py-3 text-xs text-gray-400 text-center">Sin resultados</p>
                      ) : (
                        filteredProgs.map((p) => {
                          const isSelected = form.progId === p.id;
                          const saldo = p.total != null ? p.total - (p.montoPagado ?? 0) : null;
                          const saldado = saldo != null && saldo <= 0;
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => { setForm({ ...form, progId: p.id }); setProgOpen(false); setProgSearch(""); }}
                              className={`w-full text-left px-4 py-2 flex flex-col gap-0.5 transition-colors cursor-pointer border-b border-gray-50 last:border-b-0 ${isSelected ? "bg-[#CC2229]/5" : "hover:bg-gray-50"}`}
                            >
                              {/* Row 1: folio + fecha + status */}
                              <div className="flex items-center justify-between gap-2">
                                <span className={`font-mono text-xs font-semibold ${isSelected ? "text-[#CC2229]" : "text-gray-800"}`}>
                                  {p.folio ? `#${p.folio}` : p.id.slice(-6)}
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <span className="text-[10px] text-gray-400">{p.fecha ?? ""}</span>
                                  <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${saldado ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"}`}>
                                    {saldado ? "Saldado" : "Pendiente"}
                                  </span>
                                </div>
                              </div>
                              {/* Row 2: cliente + monto/saldo */}
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] text-gray-600 truncate">{p.cliente ?? "—"}</span>
                                {p.total != null && (
                                  <div className="flex items-center gap-1 shrink-0">
                                    <span className="text-[10px] text-gray-400">{fmtMXN(p.total)}</span>
                                    {!saldado && saldo != null && saldo !== p.total && (
                                      <span className="text-[10px] font-semibold text-amber-600">· {fmtMXN(saldo)} rest.</span>
                                    )}
                                  </div>
                                )}
                              </div>
                              {/* Row 3: obra (si existe) */}
                              {p.nombreObra && (
                                <span className="text-[10px] text-gray-400 truncate">— {p.nombreObra}</span>
                              )}
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}
          {isCxp && (
            <div>
              <label className={lbl}>Categoría (Rubro)</label>
              <input
                type="text"
                value={form.categoria}
                onChange={(e) => setForm({ ...form, categoria: e.target.value })}
                list="categorias-cxp-list"
                placeholder="Selecciona o escribe una categoría"
                className={inp}
              />
              <datalist id="categorias-cxp-list">
                {categorias.map((cat) => (
                  <option key={cat} value={cat} />
                ))}
              </datalist>
            </div>
          )}
        </div>

        <div className="shrink-0 border-t border-gray-100 px-6 py-4 space-y-3">
          {initial?.tipo === "Nota de Crédito" && initial?.uuidRelacion && onAplicarNC && (
            <div className="flex">
              {ncYaAplicada ? (
                <span className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-700 w-full justify-center">
                  <CheckCircle2 size={14} /> NC ya aplicada a la factura
                </span>
              ) : (
                <button
                  onClick={() => { onClose(); onAplicarNC(); }}
                  className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-700 hover:bg-amber-100 transition-colors cursor-pointer w-full justify-center"
                >
                  <RotateCcw size={14} />
                  Aplicar NC a factura relacionada
                </button>
              )}
            </div>
          )}
          <div className="flex items-center justify-end gap-3">
            <button onClick={onClose} disabled={saving} className="px-4 py-2.5 text-sm font-medium text-gray-600 border border-gray-200 rounded-xl transition-colors hover:text-gray-900 disabled:opacity-50 cursor-pointer">
              Cancelar
            </button>
            <button onClick={handleSave} disabled={saving || !form.contraparte || totalNum <= 0} className="flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-[#CC2229] hover:bg-[#B01E24] text-white rounded-xl transition-colors disabled:opacity-60 shadow-lg shadow-[#CC2229]/20 cursor-pointer">
              {saving ? <><span className="h-4 w-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />Guardando...</> : "Guardar"}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

// ─── Abono Row (inline edit dentro del drawer) ───────────────────────────────

function AbonoRowEdit({
  abono,
  index,
  cuenta,
  kind,
  onUpdate,
  onDelete,
}: {
  abono: Abono;
  index: number;
  cuenta: Cuenta;
  kind: SatDownloadKind;
  onUpdate: (cuenta: Cuenta, index: number, abono: Abono) => Promise<void>;
  onDelete: (cuenta: Cuenta, index: number) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving]   = useState(false);
  const [form, setForm]       = useState({
    fecha:     abono.fecha.includes("/") ? displayToISO(abono.fecha) : abono.fecha,
    monto:     String(abono.monto),
    referencia: abono.referencia ?? "",
  });

  useEffect(() => {
    setForm({
      fecha:     abono.fecha.includes("/") ? displayToISO(abono.fecha) : abono.fecha,
      monto:     String(abono.monto),
      referencia: abono.referencia ?? "",
    });
    setEditing(false);
  }, [abono]);

  const otherSum  = (cuenta.abonos ?? []).filter((_, i) => i !== index).reduce((s, a) => s + Number(a.monto), 0);
  const maxAllowed = Math.round((Number(cuenta.total) - otherSum) * 100) / 100;
  const montoNum   = parseFloat(form.monto) || 0;

  async function handleSave() {
    if (montoNum <= 0 || montoNum > maxAllowed) return;
    setSaving(true);
    try {
      await onUpdate(cuenta, index, {
        fecha:     isoToDisplay(form.fecha),
        monto:     montoNum,
        referencia: form.referencia,
      });
      setEditing(false);
    } finally {
      setSaving(false);
    }
  }

  const [confirmDelete, setConfirmDelete] = useState(false);

  const inp = "w-full bg-white border border-gray-200 rounded-xl px-3.5 py-2.5 text-gray-900 text-sm placeholder-gray-400 focus:outline-none focus:border-[#CC2229]/60 focus:ring-1 focus:ring-[#CC2229]/20 transition-colors";
  const lbl = "block text-[10px] font-semibold uppercase tracking-widest text-gray-500 mb-1.5";
  const label = kind === "cxc" ? "cobro" : "pago";

  if (!editing) {
    return (
      <div className={`flex items-center gap-3 rounded-xl px-4 py-2.5 border transition-colors ${
        confirmDelete
          ? "bg-red-50 border-red-200"
          : "bg-emerald-50 border-emerald-100"
      }`}>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`text-sm font-semibold ${confirmDelete ? "text-red-700" : "text-emerald-700"}`}>
              {currency(abono.monto)}
            </span>
            <span className="text-xs text-gray-400">·</span>
            <span className="text-xs text-gray-500">{abono.fecha}</span>
            {abono.referencia && (
              <>
                <span className="text-xs text-gray-400">·</span>
                <span className="text-xs text-gray-400 truncate">{abono.referencia}</span>
              </>
            )}
          </div>
          {confirmDelete && (
            <p className="text-[11px] text-red-500 mt-1">¿Eliminar este {label}?</p>
          )}
        </div>

        {confirmDelete ? (
          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={() => { onDelete(cuenta, index); setConfirmDelete(false); }}
              className="px-2.5 py-1 text-[11px] font-semibold bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors cursor-pointer"
            >
              Sí, eliminar
            </button>
            <button
              onClick={() => setConfirmDelete(false)}
              className="px-2 py-1 text-[11px] text-gray-500 rounded-lg hover:bg-gray-100 transition-colors cursor-pointer"
            >
              No
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={() => setEditing(true)}
              className="p-1.5 rounded-lg text-gray-400 hover:text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
              title={`Editar ${label}`}
            >
              <Pencil size={13} />
            </button>
            <button
              onClick={() => setConfirmDelete(true)}
              className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
              title={`Eliminar ${label}`}
            >
              <Trash2 size={13} />
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="bg-blue-50 border border-blue-100 rounded-xl p-4 space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-[10px] font-bold uppercase tracking-widest text-blue-600">Editar {label} #{index + 1}</p>
        <button
          onClick={() => setEditing(false)}
          className="p-1 rounded-lg text-gray-400 hover:bg-gray-100 transition-colors cursor-pointer"
        >
          <X size={13} />
        </button>
      </div>

      <div>
        <label className={lbl}>Monto ($)</label>
        <input
          type="number" min="0" step="0.01" max={maxAllowed}
          value={form.monto}
          onChange={(e) => setForm({ ...form, monto: e.target.value })}
          placeholder="0.00"
          className={inp}
          onWheel={(e) => e.currentTarget.blur()}
        />
        <p className="text-[10px] text-gray-400 mt-1">Máximo: {currency(maxAllowed)}</p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={lbl}>Fecha</label>
          <input type="date" value={form.fecha} onChange={(e) => setForm({ ...form, fecha: e.target.value })} className={inp} />
        </div>
        <div>
          <label className={lbl}>Referencia</label>
          <input type="text" value={form.referencia} onChange={(e) => setForm({ ...form, referencia: e.target.value })} placeholder="Opcional" className={inp} />
        </div>
      </div>

      <div className="flex gap-2 pt-1">
        <button
          onClick={() => setEditing(false)}
          className="flex-1 px-3 py-2 text-xs font-medium text-gray-600 border border-gray-200 rounded-xl hover:text-gray-900 transition-colors cursor-pointer"
        >
          Cancelar
        </button>
        <button
          onClick={handleSave}
          disabled={saving || montoNum <= 0 || montoNum > maxAllowed}
          className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-xl transition-colors disabled:opacity-60 cursor-pointer"
        >
          {saving
            ? <span className="h-3 w-3 rounded-full border-2 border-white/30 border-t-white animate-spin" />
            : <CheckCircle2 size={13} />
          }
          {saving ? "Guardando..." : "Guardar cambios"}
        </button>
      </div>
    </div>
  );
}

// ─── Abono Drawer ─────────────────────────────────────────────────────────────

type ExhibicionForm = { fecha: string; monto: string; referencia: string; metodoPago: string; banco: string; uuidComplemento: string };

function AbonoDrawer({
  cuenta,
  kind,
  onClose,
  onSave,
  onEditAbono,
  onDeleteAbono,
}: {
  cuenta: Cuenta | null;
  kind: SatDownloadKind;
  onClose: () => void;
  onSave: (cuenta: Cuenta, abonos: Abono[]) => Promise<void>;
  onEditAbono: (cuenta: Cuenta, index: number, abono: Abono) => Promise<void>;
  onDeleteAbono: (cuenta: Cuenta, index: number) => void;
}) {
  const emptyEx = (): ExhibicionForm => ({ fecha: todayISO(), monto: "", referencia: "", metodoPago: "", banco: "", uuidComplemento: "" });
  const [exhibiciones, setExhibiciones] = useState<ExhibicionForm[]>([emptyEx()]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (cuenta) setExhibiciones([emptyEx()]);
  }, [cuenta]);

  if (!cuenta || cuenta.estadoSAT === "Cancelado") return null;
  const c = cuenta;

  const total = Math.round(Number(c.total) * 100) / 100;
  const sumaAbonos = Math.round(
    (c.abonos ?? []).reduce((s, a) => s + Math.round(Number(a.monto) * 100) / 100, 0) * 100
  ) / 100;
  const rawPagado = Math.round(Number(c.montoPagado ?? 0) * 100) / 100;
  const realPagado = Math.max(rawPagado, sumaAbonos);
  const saldo = Math.round((total - realPagado) * 100) / 100;

  const totalNuevo = Math.round(
    exhibiciones.reduce((s, ex) => s + (parseFloat(ex.monto) || 0), 0) * 100
  ) / 100;

  function updateEx(i: number, k: keyof ExhibicionForm, v: string) {
    setExhibiciones((prev) => prev.map((ex, idx) => (idx === i ? { ...ex, [k]: v } : ex)));
  }
  function addExhibicion() {
    setExhibiciones((prev) => [...prev, emptyEx()]);
  }
  function removeExhibicion(i: number) {
    if (exhibiciones.length <= 1) return;
    setExhibiciones((prev) => prev.filter((_, idx) => idx !== i));
  }

  async function handleSave() {
    const valid = exhibiciones.filter((ex) => parseFloat(ex.monto) > 0);
    if (valid.length === 0) return;
    setSaving(true);
    try {
      await onSave(
        c,
        valid.map((ex) => ({
          fecha: isoToDisplay(ex.fecha),
          monto: parseFloat(ex.monto),
          ...(ex.referencia      ? { referencia: ex.referencia }           : {}),
          ...(ex.metodoPago      ? { metodoPago: ex.metodoPago }           : {}),
          ...(ex.banco           ? { banco: ex.banco }                     : {}),
          ...(ex.uuidComplemento ? { uuidComplemento: ex.uuidComplemento } : {}),
        })),
      );
      onClose();
    } finally {
      setSaving(false);
    }
  }

  const inp = "w-full bg-white border border-gray-200 rounded-xl px-3.5 py-2.5 text-gray-900 text-sm placeholder-gray-400 focus:outline-none focus:border-[#CC2229]/60 focus:ring-1 focus:ring-[#CC2229]/20 transition-colors";
  const lbl = "block text-[10px] font-semibold uppercase tracking-widest text-gray-500 mb-1.5";
  const actionLabel = kind === "cxc" ? "Registrar cobro" : "Registrar pago";
  const multi = exhibiciones.length > 1;

  return createPortal(
    <div className="fixed inset-0 z-50 flex">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
      <div className="relative ml-auto flex h-full w-full max-w-sm flex-col bg-white border-l border-gray-200 shadow-2xl">
        <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
          <div>
            <h2 className="text-sm font-semibold text-gray-900">{actionLabel}</h2>
            <p className="text-xs text-gray-500 mt-0.5">{cuenta.contraparte} · {cuenta.folio || "Sin folio"}</p>
          </div>
          <button onClick={onClose} className="rounded-xl p-2 text-gray-400 hover:bg-gray-100 transition-colors cursor-pointer"><X size={16} /></button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {/* Resumen de saldo */}
          <div className="rounded-xl bg-gray-50 border border-gray-200 p-4 space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-gray-500">Total factura</span>
              <span className="font-semibold text-gray-900">{currency(total)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-500">Ya {kind === "cxc" ? "cobrado" : "pagado"}</span>
              <span className="text-emerald-600 font-semibold">{currency(realPagado)}</span>
            </div>
            <div className="border-t border-gray-200 pt-2 flex justify-between text-sm">
              <span className="font-semibold text-gray-700">Saldo pendiente</span>
              <span className="font-bold text-[#CC2229]">{currency(saldo)}</span>
            </div>
          </div>

          {/* Cobros / pagos anteriores */}
          {(c.abonos ?? []).length > 0 && (
            <div className="space-y-2">
              <p className="text-[10px] font-semibold uppercase tracking-widest text-gray-500">
                {kind === "cxc" ? "Cobros registrados" : "Pagos registrados"} ({c.abonos!.length})
              </p>
              {c.abonos!.map((ab, i) => (
                <AbonoRowEdit
                  key={i}
                  abono={ab}
                  index={i}
                  cuenta={c}
                  kind={kind}
                  onUpdate={onEditAbono}
                  onDelete={onDeleteAbono}
                />
              ))}
              <div className="border-t border-gray-100 pt-2">
                <p className="text-[10px] font-semibold uppercase tracking-widest text-gray-500 mb-2">
                  Agregar nuevo {kind === "cxc" ? "cobro" : "pago"}
                </p>
              </div>
            </div>
          )}

          {/* Exhibiciones */}
          <div className="space-y-3">
            {exhibiciones.map((ex, i) => (
              <div key={i} className="bg-gray-50 border border-gray-100 rounded-xl p-4 space-y-3">
                {multi && (
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] font-bold uppercase tracking-widest text-gray-500">
                      Exhibición {i + 1}
                    </p>
                    <button
                      type="button"
                      onClick={() => removeExhibicion(i)}
                      className="p-1 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 transition-colors cursor-pointer"
                    >
                      <X size={13} />
                    </button>
                  </div>
                )}
                <div>
                  <label className={lbl}>Monto ($)</label>
                  <input
                    type="number" min="0" step="0.01"
                    value={ex.monto}
                    onChange={(e) => updateEx(i, "monto", e.target.value)}
                    placeholder="0.00" className={inp}
                    onWheel={(e) => e.currentTarget.blur()}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={lbl}>Fecha</label>
                    <input type="date" value={ex.fecha} onChange={(e) => updateEx(i, "fecha", e.target.value)} className={inp} />
                  </div>
                  <div>
                    <label className={lbl}>Referencia</label>
                    <input type="text" value={ex.referencia} onChange={(e) => updateEx(i, "referencia", e.target.value)} placeholder="Opcional" className={inp} />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={lbl}>Método de pago *</label>
                    <select value={ex.metodoPago} onChange={(e) => updateEx(i, "metodoPago", e.target.value)} className={inp}>
                      <option value="">Seleccionar</option>
                      {METODOS_PAGO_ABONO.map((m) => <option key={m} value={m}>{m}</option>)}
                    </select>
                  </div>
                  {(ex.metodoPago === "Transferencia" || ex.metodoPago === "Tarjeta") && (
                    <div>
                      <label className={lbl}>Banco</label>
                      <select value={ex.banco} onChange={(e) => updateEx(i, "banco", e.target.value)} className={inp}>
                        <option value="">Seleccionar</option>
                        {BANCOS.map((b) => <option key={b} value={b}>{b}</option>)}
                      </select>
                    </div>
                  )}
                </div>
                <div>
                  <label className={lbl}>UUID Complemento de pago</label>
                  <input type="text" value={ex.uuidComplemento} onChange={(e) => updateEx(i, "uuidComplemento", e.target.value)} placeholder="UUID del CFDI complemento (opcional)" className={`${inp} font-mono text-xs`} />
                </div>
              </div>
            ))}
          </div>

          {/* Agregar exhibición */}
          <button
            type="button"
            onClick={addExhibicion}
            className="w-full flex items-center justify-center gap-2 py-2.5 text-sm font-medium text-gray-500 border border-dashed border-gray-300 rounded-xl hover:border-[#CC2229]/50 hover:text-[#CC2229] transition-colors cursor-pointer"
          >
            <Plus size={14} />
            Agregar exhibición
          </button>

          {/* Total cuando hay más de 1 */}
          {multi && totalNuevo > 0 && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-100 px-4 py-3 flex items-center justify-between">
              <span className="text-sm font-medium text-emerald-800">
                Total a registrar ({exhibiciones.length} exhibiciones)
              </span>
              <span className="text-sm font-bold text-emerald-700">{currency(totalNuevo)}</span>
            </div>
          )}
        </div>

        <div className="border-t border-gray-100 px-6 py-4 flex gap-3 justify-end">
          <button onClick={onClose} className="px-4 py-2.5 text-sm font-medium text-gray-600 border border-gray-200 rounded-xl hover:text-gray-900 transition-colors cursor-pointer">Cancelar</button>
          <button
            onClick={handleSave}
            disabled={saving || totalNuevo <= 0}
            className="flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl transition-colors disabled:opacity-60 cursor-pointer"
          >
            {saving ? <span className="h-4 w-4 rounded-full border-2 border-white/30 border-t-white animate-spin" /> : <CheckCircle2 size={15} />}
            {saving ? "Guardando..." : actionLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

// ─── Edit Abono Drawer ────────────────────────────────────────────────────────

function EditAbonoDrawer({
  target,
  kind,
  onClose,
  onSave,
}: {
  target: { cuenta: Cuenta; index: number } | null;
  kind: SatDownloadKind;
  onClose: () => void;
  onSave: (cuenta: Cuenta, index: number, abono: Abono) => Promise<void>;
}) {
  const abono = target?.cuenta.abonos?.[target.index];
  const [form, setForm] = useState({ fecha: todayISO(), monto: "", referencia: "", metodoPago: "", banco: "", uuidComplemento: "" });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!abono) return;
    setForm({
      fecha: abono.fecha.includes("/") ? displayToISO(abono.fecha) : abono.fecha,
      monto: String(abono.monto),
      referencia: abono.referencia ?? "",
      metodoPago: abono.metodoPago ?? "",
      banco: abono.banco ?? "",
      uuidComplemento: abono.uuidComplemento ?? "",
    });
  }, [target, abono]);

  if (!target || !abono) return null;
  const { cuenta, index } = target;

  // Saldo disponible = lo que queda + lo que tenía este abono
  const saldoDisponible = cuenta.total - (cuenta.montoPagado - abono.monto);
  const montoNum = parseFloat(form.monto) || 0;

  async function handleSave() {
    if (montoNum <= 0) return;
    setSaving(true);
    try {
      await onSave(cuenta, index, {
        fecha: isoToDisplay(form.fecha),
        monto: montoNum,
        ...(form.referencia      ? { referencia: form.referencia }           : {}),
        ...(form.metodoPago      ? { metodoPago: form.metodoPago }           : {}),
        ...(form.banco           ? { banco: form.banco }                     : {}),
        ...(form.uuidComplemento ? { uuidComplemento: form.uuidComplemento } : {}),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  }

  const inp = "w-full bg-white border border-gray-200 rounded-xl px-3.5 py-2.5 text-gray-900 text-sm placeholder-gray-400 focus:outline-none focus:border-[#CC2229]/60 focus:ring-1 focus:ring-[#CC2229]/20 transition-colors";
  const lbl = "block text-[10px] font-semibold uppercase tracking-widest text-gray-500 mb-1.5";
  const actionLabel = kind === "cxc" ? "Editar cobro" : "Editar pago";

  return createPortal(
    <div className="fixed inset-0 z-50 flex">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
      <div className="relative ml-auto flex h-full w-full max-w-sm flex-col bg-white border-l border-gray-200 shadow-2xl">
        <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
          <div>
            <h2 className="text-sm font-semibold text-gray-900">{actionLabel}</h2>
            <p className="text-xs text-gray-500 mt-0.5">{cuenta.contraparte} · {cuenta.folio || "Sin folio"}</p>
          </div>
          <button onClick={onClose} className="rounded-xl p-2 text-gray-400 hover:bg-gray-100 transition-colors cursor-pointer"><X size={16} /></button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          <div className="rounded-xl bg-gray-50 border border-gray-200 p-4 space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-gray-500">Total factura</span>
              <span className="font-semibold text-gray-900">{currency(cuenta.total)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-500">Máximo permitido</span>
              <span className="text-amber-600 font-semibold">{currency(saldoDisponible)}</span>
            </div>
          </div>
          <div>
            <label className={lbl}>Fecha del {kind === "cxc" ? "cobro" : "pago"}</label>
            <input type="date" value={form.fecha} onChange={(e) => setForm({ ...form, fecha: e.target.value })} className={inp} />
          </div>
          <div>
            <label className={lbl}>Monto ($)</label>
            <input type="number" min="0" step="0.01" max={saldoDisponible} value={form.monto} onChange={(e) => setForm({ ...form, monto: e.target.value })} placeholder="0.00" className={inp} onWheel={(e) => e.currentTarget.blur()} />
            <p className="text-[10px] text-gray-400 mt-1">Máximo: {currency(saldoDisponible)}</p>
          </div>
          <div>
            <label className={lbl}>Referencia / No. transferencia</label>
            <input type="text" value={form.referencia} onChange={(e) => setForm({ ...form, referencia: e.target.value })} placeholder="Opcional" className={inp} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={lbl}>Método de pago</label>
              <select value={form.metodoPago} onChange={(e) => setForm({ ...form, metodoPago: e.target.value, banco: "" })} className={inp}>
                <option value="">Seleccionar</option>
                {METODOS_PAGO_ABONO.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
            {(form.metodoPago === "Transferencia" || form.metodoPago === "Tarjeta") && (
              <div>
                <label className={lbl}>Banco</label>
                <select value={form.banco} onChange={(e) => setForm({ ...form, banco: e.target.value })} className={inp}>
                  <option value="">Seleccionar</option>
                  {BANCOS.map((b) => <option key={b} value={b}>{b}</option>)}
                </select>
              </div>
            )}
          </div>
          <div>
            <label className={lbl}>UUID Complemento de pago</label>
            <input type="text" value={form.uuidComplemento} onChange={(e) => setForm({ ...form, uuidComplemento: e.target.value })} placeholder="UUID del CFDI complemento (opcional)" className={`${inp} font-mono text-xs`} />
          </div>
        </div>
        <div className="border-t border-gray-100 px-6 py-4 flex gap-3 justify-end">
          <button onClick={onClose} className="px-4 py-2.5 text-sm font-medium text-gray-600 border border-gray-200 rounded-xl hover:text-gray-900 transition-colors cursor-pointer">Cancelar</button>
          <button onClick={handleSave} disabled={saving || montoNum <= 0 || montoNum > saldoDisponible} className="flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-xl transition-colors disabled:opacity-60 cursor-pointer">
            {saving ? <span className="h-4 w-4 rounded-full border-2 border-white/30 border-t-white animate-spin" /> : <Pencil size={15} />}
            {saving ? "Guardando..." : actionLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

// ─── Row ──────────────────────────────────────────────────────────────────────

function CuentaRow({
  cuenta,
  kind,
  selected,
  onSelect,
  onAbono,
  onEdit,
  onDelete,
  onEditAbono,
  onDeleteAbono,
  onCategoriaChange,
  onAplicarNC,
  ncYaAplicada,
  categorias,
}: {
  cuenta: Cuenta;
  kind: SatDownloadKind;
  selected: boolean;
  onSelect: (id: string, checked: boolean) => void;
  onAbono: (c: Cuenta) => void;
  onEdit: (c: Cuenta) => void;
  onDelete: (c: Cuenta) => void;
  onEditAbono: (c: Cuenta, index: number) => void;
  onDeleteAbono: (c: Cuenta, index: number) => void;
  onCategoriaChange?: (c: Cuenta, cat: string) => Promise<void>;
  onAplicarNC?: (c: Cuenta) => void;
  ncYaAplicada?: boolean;
  categorias: string[];
}) {
  const [expanded, setExpanded] = useState(false);
  const saldo = cuenta.total - cuenta.montoPagado;
  const porcentaje = cuenta.total > 0 ? Math.min(100, (cuenta.montoPagado / cuenta.total) * 100) : 0;

  return (
    <>
      <tr
        className={`cursor-pointer transition-colors ${
          selected ? "bg-[#CC2229]/8" :
          ncYaAplicada ? "bg-emerald-500/5 hover:bg-emerald-500/8" :
          expanded ? "bg-[#1A1A1A]" : "hover:bg-[#1A1A1A]"
        }`}
        onClick={() => setExpanded((v) => !v)}
      >
        <td className="pl-3 pr-1 py-2.5" onClick={(e) => e.stopPropagation()}>
          <input
            type="checkbox"
            checked={selected}
            onChange={(e) => onSelect(cuenta.id!, e.target.checked)}
            className="h-4 w-4 rounded border-[#4A4A4A] bg-[#2A2A2A] accent-[#CC2229] cursor-pointer"
          />
        </td>
        <td className="px-2 py-2.5 text-gray-500 text-xs whitespace-nowrap">{isoToDisplay(cuenta.fecha.includes("/") ? displayToISO(cuenta.fecha) : cuenta.fecha)}</td>
        <td className="px-2 py-2.5 text-[#CC2229] font-mono text-xs whitespace-nowrap">{cuenta.folio || "—"}</td>
        <td className="px-2 py-2.5 max-w-[200px]">
          <p className="text-white font-semibold text-sm truncate">{cuenta.contraparte}</p>
          {cuenta.rfc && <p className="text-gray-500 text-[10px] font-mono truncate">{cuenta.rfc}</p>}
        </td>
        <td className="px-2 py-2.5 text-white font-semibold tabular-nums text-sm whitespace-nowrap">{currency(cuenta.total)}</td>
        <td className="px-2 py-2.5 text-sm tabular-nums whitespace-nowrap">
          {(cuenta.total - cuenta.montoPagado) > 0
            ? <span className="font-semibold text-amber-400">{currency(cuenta.total - cuenta.montoPagado)}</span>
            : <span className="text-emerald-500 text-xs font-semibold">✓ Liquidada</span>
          }
        </td>
        <td className="px-2 py-2.5">
          <div className="flex items-center gap-1.5 min-w-[72px]">
            <div className="flex-1 h-1.5 rounded-full bg-[#3A3A3A] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${porcentaje >= 100 ? "bg-emerald-500" : porcentaje > 0 ? "bg-amber-500" : "bg-[#3A3A3A]"}`}
                style={{ width: `${porcentaje}%` }}
              />
            </div>
            <span className="text-[10px] text-gray-500 tabular-nums w-7 text-right">{Math.round(porcentaje)}%</span>
          </div>
        </td>
        <td className="px-2 py-2.5">
          {ncYaAplicada ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
              <CheckCircle2 size={10} /> Aplicada
            </span>
          ) : cuenta.status === "Pagado" ? (
            <StatusBadge status="completado" />
          ) : cuenta.status === "Parcial" ? (
            <StatusBadge status="revision" />
          ) : (
            <StatusBadge status="pendiente" />
          )}
        </td>
        <td className="px-2 py-2.5 text-gray-500 text-xs">{expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}</td>
      </tr>
      {expanded && (
        <tr className="bg-[#111318]">
          <td colSpan={9} className="px-5 pb-4 pt-3">
            <div className="flex flex-wrap gap-6 items-start justify-between">
              <div className="flex flex-wrap gap-x-6 gap-y-3 text-sm">
                {/* Fila 1: montos */}
                <div>
                  <p className="text-[10px] text-gray-500 uppercase tracking-wider mb-0.5">Subtotal</p>
                  <p className="text-gray-200">{currency(cuenta.subtotal)}</p>
                </div>
                <div>
                  <p className="text-[10px] text-gray-500 uppercase tracking-wider mb-0.5">IVA</p>
                  <p className="text-gray-200">{currency(cuenta.iva)}</p>
                </div>
                <div>
                  <p className="text-[10px] text-gray-500 uppercase tracking-wider mb-0.5">Saldo</p>
                  <p className={saldo > 0 ? "text-[#CC2229] font-bold" : "text-emerald-400 font-bold"}>{currency(saldo)}</p>
                </div>
                <div>
                  <p className="text-[10px] text-gray-500 uppercase tracking-wider mb-0.5">Vencimiento</p>
                  <p className="text-gray-200">{cuenta.vencimiento}</p>
                </div>
                {cuenta.concepto && (
                  <div>
                    <p className="text-[10px] text-gray-500 uppercase tracking-wider mb-0.5">Concepto</p>
                    <p className="text-gray-300 text-xs max-w-[280px]">{cuenta.concepto}</p>
                  </div>
                )}
                {kind === "cxp" && (
                  <div onClick={(e) => e.stopPropagation()}>
                    <p className="text-[10px] text-gray-500 uppercase tracking-wider mb-1">Categoría</p>
                    <CategoriaCell
                      value={cuenta.categoria ?? ""}
                      onSave={(cat) => void onCategoriaChange?.(cuenta, cat)}
                      categorias={categorias}
                      dark
                    />
                  </div>
                )}
                {/* Fila 2: datos CFDI */}
                <div>
                  <p className="text-[10px] text-gray-500 uppercase tracking-wider mb-0.5">Estado SAT</p>
                  <p className={`text-xs font-semibold ${cuenta.estadoSAT === "Vigente" ? "text-emerald-400" : cuenta.estadoSAT === "Cancelado" ? "text-red-400" : "text-amber-400"}`}>{cuenta.estadoSAT || "—"}</p>
                </div>
                <div>
                  <p className="text-[10px] text-gray-500 uppercase tracking-wider mb-0.5">Tipo</p>
                  <p className="text-gray-300 text-xs">{cuenta.tipo || "—"}</p>
                </div>
                {cuenta.serie && (
                  <div>
                    <p className="text-[10px] text-gray-500 uppercase tracking-wider mb-0.5">Serie</p>
                    <p className="text-gray-300 text-xs">{cuenta.serie}</p>
                  </div>
                )}
                {cuenta.rfc && (
                  <div>
                    <p className="text-[10px] text-gray-500 uppercase tracking-wider mb-0.5">RFC Receptor</p>
                    <p className="text-gray-300 text-xs font-mono">{cuenta.rfc}</p>
                  </div>
                )}
                {cuenta.formaPago && (
                  <div>
                    <p className="text-[10px] text-gray-500 uppercase tracking-wider mb-0.5">Forma pago</p>
                    <p className="text-gray-300 text-xs">{cuenta.formaPago}</p>
                  </div>
                )}
                {cuenta.banco && (
                  <div>
                    <p className="text-[10px] text-gray-500 uppercase tracking-wider mb-0.5">COSEC. TC</p>
                    <p className="text-gray-200 text-xs font-semibold">{cuenta.banco}</p>
                  </div>
                )}
                {cuenta.uuid && (
                  <div className="w-full">
                    <p className="text-[10px] text-gray-500 uppercase tracking-wider mb-0.5">UUID</p>
                    <p className="text-gray-500 text-[10px] font-mono break-all">{cuenta.uuid}</p>
                  </div>
                )}
                {cuenta.uuidRelacion && (
                  <div className="w-full">
                    <p className="text-[10px] text-gray-500 uppercase tracking-wider mb-0.5">UUID Relación</p>
                    <p className="text-gray-500 text-[10px] font-mono break-all">{cuenta.uuidRelacion}</p>
                  </div>
                )}
                {cuenta.notas && (
                  <div>
                    <p className="text-[10px] text-gray-500 uppercase tracking-wider mb-0.5">Notas</p>
                    <p className="text-gray-400 text-xs max-w-[260px]">{cuenta.notas}</p>
                  </div>
                )}
              </div>
              <div className="flex flex-col gap-2 items-end shrink-0">
                {cuenta.abonos && cuenta.abonos.length > 0 && (
                  <div className="text-xs text-gray-500 space-y-1.5 text-right">
                    <p className="text-[10px] uppercase tracking-wider text-gray-600 mb-1">Abonos</p>
                    {cuenta.abonos.map((a, i) => (
                      <div key={i} className="flex items-center justify-end gap-2">
                        <p className="text-gray-400">
                          {a.fecha} · <span className="text-emerald-400 font-semibold">{currency(a.monto)}</span>
                          {a.referencia && <span className="text-gray-600"> · {a.referencia}</span>}
                        </p>
                        <button
                          onClick={(e) => { e.stopPropagation(); onEditAbono(cuenta, i); }}
                          title="Editar este abono"
                          className="shrink-0 text-gray-600 hover:text-blue-400 transition-colors cursor-pointer"
                        >
                          <Pencil size={11} />
                        </button>
                        <button
                          onClick={(e) => { e.stopPropagation(); onDeleteAbono(cuenta, i); }}
                          title="Revertir este abono"
                          className="shrink-0 text-gray-600 hover:text-red-400 transition-colors cursor-pointer"
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                {cuenta.programacionId && (
                  <div className="flex items-center gap-1.5 text-[10px] text-blue-400 bg-blue-500/10 border border-blue-500/20 rounded-lg px-2.5 py-1.5 mb-1 w-fit">
                    <Link2 size={10} />
                    Origen: Programación
                  </div>
                )}
                <div className="flex flex-wrap gap-2 mt-1">
                  {cuenta.tipo === "Nota de Crédito" && cuenta.uuidRelacion && onAplicarNC && (
                    ncYaAplicada ? (
                      <span className="flex items-center gap-1.5 rounded-lg border border-emerald-500/30 px-3 py-1.5 text-xs font-medium text-emerald-500 bg-emerald-500/5">
                        <CheckCircle2 size={12} /> NC aplicada
                      </span>
                    ) : (
                      <button
                        onClick={(e) => { e.stopPropagation(); onAplicarNC(cuenta); }}
                        className="flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/5 px-3 py-1.5 text-xs font-medium text-amber-400 transition-colors hover:border-amber-500/70 hover:bg-amber-500/10 cursor-pointer"
                      >
                        <RotateCcw size={12} />
                        Aplicar NC a factura
                      </button>
                    )
                  )}
                  {cuenta.status !== "Pagado" && cuenta.estadoSAT !== "Cancelado" && cuenta.tipo !== "Nota de Crédito" && (
                    <button
                      onClick={(e) => { e.stopPropagation(); onAbono(cuenta); }}
                      className="flex items-center gap-1.5 rounded-lg border border-[#3A3A3A] bg-[#1A1A1A] px-3 py-1.5 text-xs font-medium text-gray-200 transition-colors hover:border-emerald-500/50 hover:text-emerald-400 cursor-pointer"
                    >
                      <CheckCircle2 size={13} />
                      {kind === "cxc" ? "Registrar cobro" : "Registrar pago"}
                    </button>
                  )}
                  <button
                    onClick={(e) => { e.stopPropagation(); onEdit(cuenta); }}
                    className="flex items-center gap-1.5 rounded-lg border border-[#3A3A3A] bg-[#1A1A1A] px-3 py-1.5 text-xs font-medium text-gray-200 transition-colors hover:border-blue-500/50 hover:text-blue-400 cursor-pointer"
                  >
                    <Pencil size={12} />
                    Editar
                  </button>
                  <button
                    onClick={(e) => { e.stopPropagation(); onDelete(cuenta); }}
                    className="flex items-center gap-1.5 rounded-lg border border-[#3A3A3A] bg-[#1A1A1A] px-3 py-1.5 text-xs font-medium text-gray-200 transition-colors hover:border-red-500/50 hover:text-red-400 cursor-pointer"
                  >
                    <Trash2 size={12} />
                    Borrar
                  </button>
                </div>
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

// ─── Excel View ───────────────────────────────────────────────────────────────

// Fixed palette — 12 completely distinct pastels, one per calendar month (index 0=Jan…11=Dec).
// Each color sits in its own 30° hue sector so no two months ever look similar:
//   0  Ene → rojo-coral   (H≈0°)
//   1  Feb → naranja      (H≈30°)
//   2  Mar → amarillo     (H≈60°)
//   3  Abr → lima         (H≈90°)
//   4  May → verde        (H≈120°)
//   5  Jun → menta/teal   (H≈155°)
//   6  Jul → azul cielo   (H≈205°)
//   7  Ago → azul-violeta (H≈235°)
//   8  Sep → lavanda      (H≈265°)
//   9  Oct → violeta-rosa (H≈295°)
//  10  Nov → magenta      (H≈325°)
//  11  Dic → oro/ámbar    (neutro cálido — rompe el ciclo para evitar confusión con Enero)
const MONTH_COLORS: Record<number, { bg: string; hover: string; label: string }> = {
  0:  { bg: "#FFB3B3", hover: "#EE9E9E", label: "Enero" },
  1:  { bg: "#FFBE80", hover: "#EEAE6A", label: "Febrero" },
  2:  { bg: "#FFF4A0", hover: "#EEE388", label: "Marzo" },
  3:  { bg: "#C8F0A0", hover: "#B4DF8A", label: "Abril" },
  4:  { bg: "#A0E0A0", hover: "#8CCF8C", label: "Mayo" },
  5:  { bg: "#A0E0D0", hover: "#8CCFBB", label: "Junio" },
  6:  { bg: "#A0C8F0", hover: "#8CB4DF", label: "Julio" },
  7:  { bg: "#A0A8F0", hover: "#8C94DF", label: "Agosto" },
  8:  { bg: "#BCA0F0", hover: "#A88CDF", label: "Septiembre" },
  9:  { bg: "#D8A0F0", hover: "#C48CDF", label: "Octubre" },
  10: { bg: "#F0A0D8", hover: "#DF8CC4", label: "Noviembre" },
  11: { bg: "#E0CC88", hover: "#CFBB72", label: "Diciembre" },
};

// Derive which calendar month (0-11) an account was paid in.
// Uses the month of the LATEST abono with monto > 0.
// Returns null if no real payments exist (= row gets neutral/no color).
function paymentMonthIndex(cuenta: Cuenta): number | null {
  // Only consider abonos that represent an actual payment
  const realAbonos = (cuenta.abonos ?? []).filter((a) => Number(a.monto) > 0);
  if (realAbonos.length === 0) return null;
  const sorted = [...realAbonos].sort((a, b) => {
    const fa = a.fecha?.includes("/") ? displayToISO(a.fecha) : (a.fecha ?? "");
    const fb = b.fecha?.includes("/") ? displayToISO(b.fecha) : (b.fecha ?? "");
    return fb.localeCompare(fa); // descending → first is latest
  });
  const iso = sorted[0].fecha?.includes("/") ? displayToISO(sorted[0].fecha) : (sorted[0].fecha ?? "");
  const m = parseInt(iso.slice(5, 7), 10);
  return isNaN(m) ? null : m - 1; // 0-indexed
}


// ─── Vista tipo Excel: columnas, filtros por columna, orden, acciones masivas ──

function pagadoRealDe(c: Cuenta): number {
  const sumaAbonos = Math.round((c.abonos ?? []).reduce((s, a) => s + Math.round(Number(a.monto) * 100) / 100, 0) * 100) / 100;
  return Math.max(Math.round(Number(c.montoPagado ?? 0) * 100) / 100, sumaAbonos);
}

function saldoDe(c: Cuenta): number {
  return Math.round((Math.round(Number(c.total) * 100) / 100 - pagadoRealDe(c)) * 100) / 100;
}

function fechaIsoDe(c: Cuenta): string {
  return c.fecha.includes("/") ? displayToISO(c.fecha) : c.fecha;
}

type ColKey =
  | "estadoSAT" | "tipo" | "fecha" | "serie" | "folio" | "rfc" | "contraparte"
  | "subtotal" | "iva" | "total" | "formaPago" | "banco" | "pagado" | "saldo" | "categoria";

type SortSpec = { key: ColKey; dir: "asc" | "desc" } | null;

const COL_TEXTO: Partial<Record<ColKey, (c: Cuenta) => string>> = {
  estadoSAT: (c) => c.estadoSAT || "Vigente",
  tipo: (c) => c.tipo || "Factura",
  fecha: (c) => mesLabel(`${fechaIsoDe(c).slice(0, 7)}-01`),
  serie: (c) => c.serie || "F",
  rfc: (c) => c.rfc || "—",
  contraparte: (c) => c.contraparte || "—",
  formaPago: (c) => c.formaPago || "—",
  banco: (c) => c.banco || "—",
  categoria: (c) => c.categoria || "Sin categoría",
};

const COL_ORDEN: Record<ColKey, (c: Cuenta) => number | string> = {
  estadoSAT: (c) => c.estadoSAT || "Vigente",
  tipo: (c) => c.tipo || "Factura",
  fecha: (c) => fechaIsoDe(c),
  serie: (c) => c.serie || "F",
  folio: (c) => c.folio || "",
  rfc: (c) => c.rfc || "",
  contraparte: (c) => c.contraparte || "",
  subtotal: (c) => Number(c.subtotal) || 0,
  iva: (c) => Number(c.iva) || 0,
  total: (c) => Number(c.total) || 0,
  formaPago: (c) => c.formaPago || "",
  banco: (c) => c.banco || "",
  pagado: (c) => pagadoRealDe(c),
  saldo: (c) => (c.estadoSAT === "Cancelado" ? 0 : saldoDe(c)),
  categoria: (c) => c.categoria || "",
};

function compararCuentas(a: Cuenta, b: Cuenta, sort: NonNullable<SortSpec>): number {
  const va = COL_ORDEN[sort.key](a);
  const vb = COL_ORDEN[sort.key](b);
  const r = typeof va === "number" && typeof vb === "number"
    ? va - vb
    : String(va).localeCompare(String(vb), "es", { numeric: true, sensitivity: "base" });
  return sort.dir === "asc" ? r : -r;
}

type MotivoExclusion = "Cancelada" | "Ya liquidada" | "Nota de crédito" | "Complemento de pago";

function motivoNoPagable(c: Cuenta): MotivoExclusion | null {
  if (c.estadoSAT === "Cancelado") return "Cancelada";
  if (c.tipo === "Nota de Crédito") return "Nota de crédito";
  if (c.tipo === "Complemento de Pago") return "Complemento de pago";
  if (saldoDe(c) < 0.5) return "Ya liquidada";
  return null;
}

function HeaderFilter({
  label,
  options,
  selected,
  onChange,
}: {
  label: string;
  options: { value: string; count: number }[];
  selected: Set<string> | undefined;
  onChange: (v: Set<string>) => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const activo = !!selected && selected.size > 0;

  useEffect(() => {
    if (!open) return;
    const place = () => {
      const r = btnRef.current?.getBoundingClientRect();
      if (r) setPos({ top: r.bottom + 4, left: Math.max(8, Math.min(r.left, window.innerWidth - 272)) });
    };
    place();
    const close = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!panelRef.current?.contains(t) && !btnRef.current?.contains(t)) setOpen(false);
    };
    const onScroll = (e: Event) => { if (!panelRef.current?.contains(e.target as Node)) place(); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", place);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", place);
    };
  }, [open]);

  const visibles = search ? options.filter((o) => o.value.toLowerCase().includes(search.toLowerCase())) : options;

  function toggle(v: string) {
    const next = new Set(selected ?? []);
    if (next.has(v)) next.delete(v); else next.add(v);
    onChange(next);
  }

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={(e) => { e.stopPropagation(); setSearch(""); setOpen((v) => !v); }}
        title={activo ? `Filtrando ${label}: ${selected!.size}` : `Filtrar ${label}`}
        aria-label={`Filtrar ${label}`}
        className={`ml-1 inline-flex items-center justify-center rounded p-0.5 cursor-pointer ${activo ? "bg-[#1E5FA6] text-white" : "text-gray-500 hover:bg-black/10"}`}
      >
        <Filter size={10} />
      </button>
      {open && pos && createPortal(
        <div
          ref={panelRef}
          style={{ position: "fixed", top: pos.top, left: pos.left, zIndex: 9999 }}
          className="w-64 rounded-lg border border-gray-300 bg-white text-gray-800 shadow-xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="border-b border-gray-200 p-2">
            <div className="relative">
              <Search size={11} className="absolute left-2 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
              <input
                autoFocus
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar…"
                className="w-full rounded border border-gray-300 py-1 pl-6 pr-2 text-xs focus:border-[#1E5FA6] focus:outline-none"
              />
            </div>
          </div>
          <div className="max-h-64 overflow-y-auto py-1">
            {!search && (
              <button type="button" onClick={() => onChange(new Set())} className="flex w-full items-center gap-2 px-3 py-1.5 text-xs hover:bg-gray-100 cursor-pointer">
                <span className={`flex h-3.5 w-3.5 items-center justify-center rounded-sm border ${!activo ? "border-[#1E5FA6] bg-[#1E5FA6]" : "border-gray-400"}`}>
                  {!activo && <Check size={9} className="text-white" />}
                </span>
                (Seleccionar todo)
              </button>
            )}
            {visibles.length === 0 && <p className="px-3 py-3 text-center text-xs text-gray-400">Sin resultados</p>}
            {visibles.map((o) => {
              const on = !!selected?.has(o.value);
              return (
                <button key={o.value} type="button" onClick={() => toggle(o.value)} className="flex w-full items-center gap-2 px-3 py-1.5 text-xs hover:bg-gray-100 cursor-pointer">
                  <span className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-sm border ${on ? "border-[#1E5FA6] bg-[#1E5FA6]" : "border-gray-400"}`}>
                    {on && <Check size={9} className="text-white" />}
                  </span>
                  <span className="truncate text-left">{o.value}</span>
                  <span className="ml-auto text-[10px] text-gray-400 tabular-nums">{o.count}</span>
                </button>
              );
            })}
          </div>
          {activo && (
            <div className="flex items-center justify-between border-t border-gray-200 px-3 py-1.5">
              <span className="text-[10px] text-gray-500">{selected!.size} seleccionado{selected!.size !== 1 ? "s" : ""}</span>
              <button type="button" onClick={() => onChange(new Set())} className="text-[10px] font-semibold text-[#1E5FA6] hover:underline cursor-pointer">
                Quitar filtro
              </button>
            </div>
          )}
        </div>,
        document.body,
      )}
    </>
  );
}

function BulkPagoModal({
  kind,
  elegibles,
  excluidas,
  onClose,
  onConfirm,
}: {
  kind: SatDownloadKind;
  elegibles: Cuenta[];
  excluidas: { cuenta: Cuenta; motivo: MotivoExclusion }[];
  onClose: () => void;
  onConfirm: (data: { fecha: string; metodoPago: string; banco: string; referencia: string }) => Promise<void>;
}) {
  const isCxc = kind === "cxc";
  const [fecha, setFecha] = useState(todayISO());
  const [metodoPago, setMetodoPago] = useState("");
  const [banco, setBanco] = useState("");
  const [referencia, setReferencia] = useState("");
  const [saving, setSaving] = useState(false);
  const totalSaldo = Math.round(elegibles.reduce((s, c) => s + saldoDe(c), 0) * 100) / 100;
  const resumenExcluidas = excluidas.reduce<Record<string, number>>((acc, e) => {
    acc[e.motivo] = (acc[e.motivo] ?? 0) + 1;
    return acc;
  }, {});
  const inp = "w-full bg-white border border-gray-200 rounded-xl px-3.5 py-2.5 text-gray-900 text-sm focus:outline-none focus:border-[#CC2229]/60";
  const lbl = "block text-[10px] font-semibold uppercase tracking-widest text-gray-500 mb-1.5";
  const accion = isCxc ? "cobradas" : "pagadas";

  async function confirmar() {
    if (!metodoPago || elegibles.length === 0) return;
    setSaving(true);
    try {
      await onConfirm({ fecha, metodoPago, banco: metodoPago === "Efectivo" ? "" : banco, referencia: referencia.trim() });
    } finally {
      setSaving(false);
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60" />
      <div role="dialog" aria-label={`Marcar como ${accion}`} className="relative w-full max-w-md rounded-2xl border border-gray-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
          <h2 className="text-sm font-semibold text-gray-900">Marcar como {accion}</h2>
          <button onClick={onClose} disabled={saving} className="rounded-xl p-2 text-gray-400 hover:bg-gray-100 cursor-pointer" aria-label="Cerrar"><X size={16} /></button>
        </div>
        <div className="space-y-4 px-6 py-5">
          <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 space-y-1.5 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-500">Facturas a liquidar</span>
              <span className="font-semibold text-gray-900">{elegibles.length}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Saldo total que se registrará</span>
              <span className="font-bold text-emerald-700">{currency(totalSaldo)}</span>
            </div>
            <p className="pt-1 text-[11px] text-gray-500">Se registra un {isCxc ? "cobro" : "pago"} por el saldo pendiente de cada factura.</p>
          </div>
          {excluidas.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
              <p className="font-semibold">No se incluyen {excluidas.length}:</p>
              <p className="mt-0.5">{Object.entries(resumenExcluidas).map(([m, n]) => `${n} ${m.toLowerCase()}`).join(" · ")}</p>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={lbl}>Fecha</label>
              <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className={inp} />
            </div>
            <div>
              <label className={lbl}>Método de pago *</label>
              <select value={metodoPago} onChange={(e) => setMetodoPago(e.target.value)} className={inp}>
                <option value="">Seleccionar</option>
                {METODOS_PAGO_ABONO.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {(metodoPago === "Transferencia" || metodoPago === "Tarjeta") && (
              <div>
                <label className={lbl}>Banco</label>
                <select value={banco} onChange={(e) => setBanco(e.target.value)} className={inp}>
                  <option value="">Seleccionar</option>
                  {BANCOS.map((b) => <option key={b} value={b}>{b}</option>)}
                </select>
              </div>
            )}
            <div className={metodoPago === "Transferencia" || metodoPago === "Tarjeta" ? "" : "col-span-2"}>
              <label className={lbl}>Referencia</label>
              <input type="text" value={referencia} onChange={(e) => setReferencia(e.target.value)} placeholder="Opcional" className={inp} />
            </div>
          </div>
        </div>
        <div className="flex justify-end gap-3 border-t border-gray-100 px-6 py-4">
          <button onClick={onClose} disabled={saving} className="rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-medium text-gray-600 hover:text-gray-900 cursor-pointer">Cancelar</button>
          <button
            onClick={confirmar}
            disabled={saving || !metodoPago || elegibles.length === 0}
            className="flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
          >
            {saving ? <span className="h-4 w-4 rounded-full border-2 border-white/30 border-t-white animate-spin" /> : <CheckCircle2 size={15} />}
            {saving ? "Guardando…" : `Marcar ${elegibles.length} como ${accion}`}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function ExcelTable({
  filtered,
  kind,
  onAbono,
  onEdit,
  onDelete,
  onDeleteAbono,
  onCategoriaChange,
  ncYaAplicadaMap,
  onAplicarNC,
  categorias,
  selected,
  onToggle,
  onToggleAll,
  sort,
  onSort,
  colFilters,
  onColFilter,
  getColOptions,
}: {
  filtered: Cuenta[];
  kind: SatDownloadKind;
  selected: Set<string>;
  onToggle: (id: string, checked: boolean, shift: boolean) => void;
  onToggleAll: (checked: boolean) => void;
  sort: SortSpec;
  onSort: (key: ColKey) => void;
  colFilters: Partial<Record<ColKey, Set<string>>>;
  onColFilter: (key: ColKey, v: Set<string>) => void;
  getColOptions: (key: ColKey) => { value: string; count: number }[];
  onAbono: (c: Cuenta) => void;
  onEdit: (c: Cuenta) => void;
  onDelete: (c: Cuenta) => void;
  onDeleteAbono: (c: Cuenta, index: number) => void;
  onCategoriaChange?: (c: Cuenta, cat: string) => Promise<void>;
  ncYaAplicadaMap?: Map<string, boolean>;
  onAplicarNC?: (c: Cuenta) => void;
  categorias: string[];
}) {
  const isCxc = kind === "cxc";
  const contraparteLabel = isCxc ? "Nombre Receptor" : "Nombre Emisor";

  function rowStyle(cuenta: Cuenta): { backgroundColor: string } {
    if (cuenta.estadoSAT === "Cancelado") return { backgroundColor: "#BB6262" };
    if (cuenta.tipo === "Nota de Crédito" && cuenta.id && ncYaAplicadaMap?.get(cuenta.id)) {
      return { backgroundColor: "#BBDFC8" }; // verde suave = NC aplicada
    }
    const idx = paymentMonthIndex(cuenta);
    if (idx !== null) return { backgroundColor: MONTH_COLORS[idx].bg };
    return { backgroundColor: "#F5F5F5" }; // sin pago = neutro
  }

  // Build legend from payment months that actually appear in filtered data
  const paymentMonthsInView = useMemo(() => {
    const seen = new Map<number, string>(); // idx → label
    filtered.forEach((c) => {
      if (c.estadoSAT === "Cancelado") return;
      const idx = paymentMonthIndex(c);
      if (idx !== null && !seen.has(idx)) seen.set(idx, MONTH_COLORS[idx].label);
    });
    return Array.from(seen.entries()).sort((a, b) => a[0] - b[0]);
  }, [filtered]);

  const rfcLabel = isCxc ? "RFC Receptor" : "RFC Emisor";
  const abonoLabel = isCxc ? "Abono" : "Pagado";
  // Columns matching original XLSX order:
  // Estado SAT | Tipo | Fecha Emision | Serie | Folio | RFC | Nombre | SubTotal | IVA 16% | Total | FormaDePago | COSEC. TC | Abono | Saldo | [Categoría (CxP only)] | Actions
  const numCols = isCxc ? 16 : 17;
  const ids = filtered.map((c) => c.id).filter((id): id is string => !!id);
  const allSel = ids.length > 0 && ids.every((id) => selected.has(id));
  const someSel = ids.some((id) => selected.has(id));
  const seleccionadas = filtered.filter((c) => c.id && selected.has(c.id));
  const selTotal = seleccionadas.reduce((s, c) => s + (c.estadoSAT === "Cancelado" ? 0 : Number(c.total) || 0), 0);
  const selSaldo = seleccionadas.reduce((s, c) => s + (c.estadoSAT === "Cancelado" ? 0 : Math.max(0, saldoDe(c))), 0);
  const agruparPorMes = !sort || sort.key === "fecha";

  return (
    <div className="bg-white border border-gray-300 rounded-xl overflow-hidden shadow-sm">

      {/* ── Legend bar ─────────────────────────────────────────────────────────
          Shown ABOVE the table so it's always visible without scrolling.
          Color = month payment was received (latest abono date).              */}
      <div className="px-4 py-3 bg-[#EEF4FB] border-b-2 border-[#9FC5E8]">
        <p className="text-[10px] font-extrabold uppercase tracking-widest text-[#1E5FA6] mb-2">
          Color de fila = mes del último cobro / pago
        </p>
        <div className="flex flex-wrap gap-2">
          {/* Payment months present in current view */}
          {paymentMonthsInView.map(([idx, label]) => (
            <div
              key={idx}
              className="flex items-center gap-1.5 rounded border border-black/15 px-2.5 py-1"
              style={{ backgroundColor: MONTH_COLORS[idx].bg }}
            >
              <span className="text-[11px] font-bold text-gray-800">{label}</span>
              <span className="text-[10px] text-gray-600">— cobrado/pagado</span>
            </div>
          ))}
          {paymentMonthsInView.length === 0 && (
            <span className="text-[10px] text-gray-400 italic self-center">Sin pagos registrados en esta vista</span>
          )}
          {/* Fixed indicators */}
          <div className="flex items-center gap-1.5 rounded border border-gray-300 px-2.5 py-1 bg-[#F5F5F5] ml-auto">
            <span className="text-[11px] font-semibold text-gray-500">Sin pago</span>
            <span className="text-[10px] text-gray-400">— pendiente de cobro</span>
          </div>
          <div className="flex items-center gap-1.5 rounded border border-[#8a4444] px-2.5 py-1 bg-[#BB6262]">
            <span className="text-[11px] font-bold text-white">Cancelado SAT</span>
          </div>
        </div>
      </div>

      <div className="overflow-auto max-h-[70vh]">
        <table className="w-full text-xs border-collapse" style={{ minWidth: "1240px" }}>
          <thead>
            <tr className="bg-[#CFE2F3] border-b-2 border-[#9FC5E8]">
              <th className="sticky top-0 z-10 bg-[#CFE2F3] w-8 px-2 py-2 border-r border-[#A8C8E8]">
                <input
                  type="checkbox"
                  aria-label="Seleccionar todo lo visible"
                  checked={allSel}
                  ref={(el) => { if (el) el.indeterminate = someSel && !allSel; }}
                  onChange={(e) => onToggleAll(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#1E5FA6] cursor-pointer"
                />
              </th>
              {([
                { key: "estadoSAT", label: "Estado SAT", right: false },
                { key: "tipo", label: "Tipo", right: false },
                { key: "fecha", label: "Fecha Emision", right: false },
                { key: "serie", label: "Serie", right: false },
                { key: "folio", label: "Folio", right: false },
                { key: "rfc", label: rfcLabel, right: false },
                { key: "contraparte", label: contraparteLabel, right: false },
                { key: "subtotal", label: "SubTotal", right: true },
                { key: "iva", label: "IVA 16%", right: true },
                { key: "total", label: "Total", right: true },
                { key: "formaPago", label: "FormaDePago", right: false },
                { key: "banco", label: "COSEC. TC", right: false },
                { key: "pagado", label: abonoLabel, right: true },
                { key: "saldo", label: "Saldo", right: true },
                ...(!isCxc ? [{ key: "categoria", label: "Categoría", right: false }] : []),
              ] as { key: ColKey; label: string; right: boolean }[]).map(({ key, label, right }) => {
                const activo = sort?.key === key;
                return (
                  <th
                    key={key}
                    aria-sort={activo ? (sort!.dir === "asc" ? "ascending" : "descending") : undefined}
                    className={`sticky top-0 z-10 bg-[#CFE2F3] px-2 py-2 font-bold text-gray-800 whitespace-nowrap border-r border-[#A8C8E8] ${right ? "text-right" : "text-left"}`}
                  >
                    <span className={`inline-flex items-center ${right ? "justify-end" : ""}`}>
                      <button
                        type="button"
                        onClick={() => onSort(key)}
                        title="Ordenar"
                        className="inline-flex items-center gap-0.5 hover:underline cursor-pointer"
                      >
                        {label}
                        {activo
                          ? (sort!.dir === "asc" ? <ChevronUp size={11} /> : <ChevronDown size={11} />)
                          : <ChevronsUpDown size={10} className="text-gray-400" />}
                      </button>
                      {COL_TEXTO[key] && (
                        <HeaderFilter
                          label={label}
                          options={getColOptions(key)}
                          selected={colFilters[key]}
                          onChange={(v) => onColFilter(key, v)}
                        />
                      )}
                    </span>
                  </th>
                );
              })}
              <th className="sticky top-0 z-10 bg-[#CFE2F3] px-2 py-2" />
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={numCols} className="px-4 py-14 text-center text-gray-500">
                  Sin resultados para el filtro actual
                </td>
              </tr>
            ) : (() => {
              // Group by emission month (same as XLSX organizes by ENERO, FEBRERO, etc.)
              const groups: { month: string; items: Cuenta[] }[] = [];
              if (!agruparPorMes) groups.push({ month: "", items: filtered });
              else filtered.forEach((c) => {
                const iso = c.fecha.includes("/") ? displayToISO(c.fecha) : c.fecha;
                const month = iso.slice(0, 7);
                const last = groups[groups.length - 1];
                if (!last || last.month !== month) groups.push({ month, items: [c] });
                else last.items.push(c);
              });

              return groups.flatMap(({ month, items }) => {
                const monthLbl = mesLabel(`${month}-01`).toUpperCase();
                const grpTotal = items.reduce((s, c) => s + (Number(c.total) || 0), 0);
                const grpPagado = items.reduce((s, c) => s + (Number(c.montoPagado) || 0), 0);
                const grpSaldo = Math.round((grpTotal - grpPagado) * 100) / 100;

                return [
                  // Month group header — matches Excel's month grouping rows
                  agruparPorMes && <tr key={`grp-${month}`} className="bg-[#CFE2F3] border-y-2 border-[#9FC5E8]">
                    <td colSpan={numCols} className="px-3 py-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold text-gray-800 tracking-wide">{monthLbl}</span>
                        <div className="flex items-center gap-5 text-[10px] text-gray-600 font-medium">
                          <span>{items.length} {items.length === 1 ? "factura" : "facturas"}</span>
                          <span>Total: <strong className="text-gray-800">{currency(grpTotal)}</strong></span>
                          <span className="text-emerald-700">{isCxc ? "Cobrado" : "Pagado"}: <strong>{currency(grpPagado)}</strong></span>
                          <span className="text-red-700">Saldo: <strong>{currency(grpSaldo)}</strong></span>
                        </div>
                      </div>
                    </td>
                  </tr>,
                  // Data rows
                  ...items.map((c, i) => {
                    // Use same rounding logic as computeStatus to avoid FP display bugs
                    const total = Math.round(Number(c.total) * 100) / 100;
                    const sumaAbonos = Math.round(
                      (c.abonos ?? []).reduce((s, a) => s + Math.round(Number(a.monto) * 100) / 100, 0) * 100
                    ) / 100;
                    const rawPagado = Math.round(Number(c.montoPagado ?? 0) * 100) / 100;
                    const realPagado = Math.max(rawPagado, sumaAbonos);
                    const saldo = Math.round((total - realPagado) * 100) / 100;
                    // currency() rounds to 0 decimals, so anything < $0.50 displays "$0".
                    // Use the same threshold to avoid rows showing "$0 saldo" without "✓ Liquidada".
                    const isLiquidada = saldo < 0.50;
                    const esCancelada = c.estadoSAT === "Cancelado";
                    // Last real-payment abono index (for revert button)
                    const realAbonoIdx = (() => {
                      const ab = c.abonos ?? [];
                      for (let j = ab.length - 1; j >= 0; j--) {
                        if (Number(ab[j].monto) > 0) return j;
                      }
                      return -1;
                    })();
                    const pmIdx = paymentMonthIndex(c);
                    const rowTitle =
                      esCancelada
                        ? "Cancelado en el SAT"
                        : pmIdx !== null
                        ? `Último ${isCxc ? "cobro" : "pago"}: ${MONTH_COLORS[pmIdx].label}`
                        : `Sin ${isCxc ? "cobro" : "pago"} registrado`;
                    return (
                      <tr
                        key={c.id ?? `${month}-${i}`}
                        style={rowStyle(c)}
                        title={rowTitle}
                        className={`border-b border-black/10 cursor-pointer transition-colors hover:brightness-95 ${c.id && selected.has(c.id) ? "outline outline-2 -outline-offset-2 outline-[#1E5FA6]" : ""}`}
                        onClick={() => onEdit(c)}
                      >
                        <td className="px-2 py-1 border-r border-black/10" onClick={(e) => e.stopPropagation()}>
                          {c.id && (
                            <input
                              type="checkbox"
                              aria-label={`Seleccionar ${c.folio || c.contraparte}`}
                              checked={selected.has(c.id)}
                              onChange={() => {}}
                              onClick={(e) => onToggle(c.id!, !selected.has(c.id!), e.shiftKey)}
                              className="h-3.5 w-3.5 accent-[#1E5FA6] cursor-pointer"
                            />
                          )}
                        </td>
                        {/* Estado SAT */}
                        <td className="px-2 py-1 whitespace-nowrap border-r border-black/10 font-medium">
                          {c.estadoSAT}
                        </td>
                        {/* Tipo */}
                        <td className="px-2 py-1 whitespace-nowrap border-r border-black/10">
                          {c.tipo || "Factura"}
                          {c.tipo === "Nota de Crédito" && c.id && ncYaAplicadaMap?.get(c.id) && (
                            <span className="ml-1.5 inline-flex items-center gap-0.5 rounded-full bg-emerald-700 text-white text-[9px] font-bold px-1.5 py-0.5">
                              ✓ Aplicada
                            </span>
                          )}
                        </td>
                        {/* Fecha Emision */}
                        <td className="px-2 py-1 whitespace-nowrap border-r border-black/10">
                          {isoToDisplay(c.fecha.includes("/") ? displayToISO(c.fecha) : c.fecha)}
                        </td>
                        {/* Serie */}
                        <td className="px-2 py-1 whitespace-nowrap border-r border-black/10 text-center">
                          {c.serie || "F"}
                        </td>
                        {/* Folio */}
                        <td className="px-2 py-1 whitespace-nowrap border-r border-black/10 font-mono font-semibold">
                          {c.folio || "—"}
                        </td>
                        {/* RFC */}
                        <td className="px-2 py-1 whitespace-nowrap border-r border-black/10 font-mono">
                          {c.rfc || "—"}
                        </td>
                        {/* Nombre */}
                        <td className="px-2 py-1 border-r border-black/10 max-w-[180px]">
                          <p className="font-semibold truncate">{c.contraparte}</p>
                        </td>
                        {/* SubTotal */}
                        <td className="px-2 py-1 text-right tabular-nums whitespace-nowrap border-r border-black/10">
                          {currency(c.subtotal)}
                        </td>
                        {/* IVA 16% */}
                        <td className="px-2 py-1 text-right tabular-nums whitespace-nowrap border-r border-black/10">
                          {currency(c.iva)}
                        </td>
                        {/* Total */}
                        <td className="px-2 py-1 text-right tabular-nums whitespace-nowrap border-r border-black/10 font-semibold">
                          {currency(c.total)}
                        </td>
                        {/* FormaDePago */}
                        <td className="px-2 py-1 whitespace-nowrap border-r border-black/10">
                          {c.formaPago || "—"}
                        </td>
                        {/* COSEC. TC */}
                        <td className="px-2 py-1 whitespace-nowrap border-r border-black/10">
                          {c.banco || "—"}
                        </td>
                        {/* Abono */}
                        <td className="px-2 py-1 text-right tabular-nums whitespace-nowrap border-r border-black/10">
                          {esCancelada ? "—" : realPagado > 0 ? currency(realPagado) : "—"}
                        </td>
                        {/* Saldo */}
                        <td className="px-2 py-1 text-right tabular-nums whitespace-nowrap border-r border-black/10 font-semibold">
                          {esCancelada
                            ? <span className="inline-flex items-center bg-[#7a2a2a] text-white text-[10px] font-bold px-2 py-0.5 rounded">Cancelada</span>
                            : isLiquidada
                            ? "✓ Liquidada"
                            : currency(saldo)}
                        </td>
                        {/* Categoría (CxP only) — inline editable */}
                        {!isCxc && (
                          <td className="px-2 py-1 whitespace-nowrap border-r border-black/10" onClick={(e) => e.stopPropagation()}>
                            <CategoriaCell
                              value={c.categoria ?? ""}
                              onSave={(cat) => void onCategoriaChange?.(c, cat)}
                              categorias={categorias}
                            />
                          </td>
                        )}
                        {/* Actions */}
                        <td className="px-2 py-1" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center gap-0.5">
                            {/* Cobrar: only when not cancelled and not fully paid */}
                            {!esCancelada && !isLiquidada && (
                              <button
                                onClick={() => onAbono(c)}
                                title={isCxc ? "Registrar cobro" : "Registrar pago"}
                                className="p-1 rounded text-gray-700 hover:bg-black/10 transition-colors cursor-pointer"
                              >
                                <CheckCircle2 size={13} />
                              </button>
                            )}
                            {/* Revertir último cobro: for liquidadas with recorded abonos */}
                            {!esCancelada && isLiquidada && realAbonoIdx >= 0 && (
                              <button
                                onClick={() => onDeleteAbono(c, realAbonoIdx)}
                                title="Revertir último cobro"
                                className="p-1 rounded text-amber-700 hover:bg-black/10 transition-colors cursor-pointer"
                              >
                                <RotateCcw size={12} />
                              </button>
                            )}
                            {/* Aplicar NC */}
                            {c.tipo === "Nota de Crédito" && c.uuidRelacion && onAplicarNC && !ncYaAplicadaMap?.get(c.id!) && (
                              <button
                                onClick={() => onAplicarNC(c)}
                                title="Aplicar NC a factura relacionada"
                                className="p-1 rounded text-amber-600 hover:bg-black/10 transition-colors cursor-pointer"
                              >
                                <RotateCcw size={12} />
                              </button>
                            )}
                            <button
                              onClick={() => onEdit(c)}
                              title="Editar"
                              className="p-1 rounded text-gray-700 hover:bg-black/10 transition-colors cursor-pointer"
                            >
                              <Pencil size={12} />
                            </button>
                            <button
                              onClick={() => onDelete(c)}
                              title="Eliminar"
                              className="p-1 rounded text-gray-700 hover:bg-black/10 transition-colors cursor-pointer"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  }),
                ];
              });
            })()}
          </tbody>
        </table>
      </div>
      {/* Footer count */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 px-4 py-2 bg-[#F0F0F0] border-t border-gray-200">
        <span className="text-[10px] text-gray-500">{filtered.length} {filtered.length === 1 ? "registro" : "registros"} · Shift + clic para seleccionar un rango</span>
        {seleccionadas.length > 0 && (
          <span className="ml-auto flex items-center gap-4 text-[11px] text-gray-700 tabular-nums">
            <span><strong>{seleccionadas.length}</strong> seleccionada{seleccionadas.length !== 1 ? "s" : ""}</span>
            <span>Suma total: <strong>{currency(selTotal)}</strong></span>
            <span>Suma saldo: <strong className="text-red-700">{currency(selSaldo)}</strong></span>
          </span>
        )}
      </div>
    </div>
  );
}

// ─── MultiSelectFilter ────────────────────────────────────────────────────────

function MultiSelectFilter({
  placeholder,
  options,
  selected,
  onChange,
}: {
  placeholder: string;
  options: string[];
  selected: Set<string>;
  onChange: (v: Set<string>) => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) { setSearch(""); return; }
    setTimeout(() => searchRef.current?.focus(), 50);
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  const visible = search
    ? options.filter((o) => o.toLowerCase().includes(search.toLowerCase()))
    : options;

  function toggle(v: string) {
    const next = new Set(selected);
    next.has(v) ? next.delete(v) : next.add(v);
    onChange(next);
  }

  const label =
    selected.size === 0 ? placeholder
    : selected.size === 1 ? [...selected][0]
    : `${selected.size} seleccionados`;

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`flex items-center gap-1.5 bg-[#1A1A1A] border text-xs rounded-lg px-3 py-1.5 focus:outline-none transition-colors cursor-pointer whitespace-nowrap ${
          selected.size > 0
            ? "border-[#CC2229]/60 text-white"
            : "border-[#3A3A3A] text-gray-300 hover:border-[#CC2229]/40"
        }`}
      >
        <span className="max-w-[140px] truncate">{label}</span>
        {selected.size > 0 && (
          <span
            onClick={(e) => { e.stopPropagation(); onChange(new Set()); }}
            className="text-gray-500 hover:text-white transition-colors"
            aria-label="Limpiar"
          >
            <X size={11} />
          </span>
        )}
        <ChevronDown size={11} className={`text-gray-500 transition-transform shrink-0 ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="absolute top-full mt-1 left-0 z-[200] bg-[#1A1A1A] border border-[#3A3A3A] rounded-xl shadow-2xl w-64 flex flex-col">
          {/* Buscador interno */}
          {options.length > 6 && (
            <div className="p-2 border-b border-[#2A2A2A]">
              <div className="relative">
                <Search size={11} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
                <input
                  ref={searchRef}
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar…"
                  className="w-full bg-[#242424] border border-[#3A3A3A] rounded-lg pl-7 pr-3 py-1.5 text-xs text-white placeholder-gray-600 focus:outline-none focus:border-[#CC2229]/50"
                />
              </div>
            </div>
          )}
          {/* Lista */}
          <div className="overflow-y-auto max-h-56 py-1">
            {!search && (
              <>
                <button
                  type="button"
                  onClick={() => onChange(new Set())}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-gray-300 hover:bg-white/5 transition-colors"
                >
                  <span className={`h-4 w-4 rounded border flex items-center justify-center shrink-0 ${selected.size === 0 ? "bg-[#CC2229] border-[#CC2229]" : "border-[#4A4A4A]"}`}>
                    {selected.size === 0 && <Check size={10} className="text-white" />}
                  </span>
                  Todos
                </button>
                <div className="border-t border-[#2A2A2A] mx-3 my-1" />
              </>
            )}
            {visible.length === 0 ? (
              <p className="px-3 py-3 text-xs text-gray-600 text-center">Sin resultados</p>
            ) : visible.map((o) => (
              <button
                key={o}
                type="button"
                onClick={() => toggle(o)}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-gray-300 hover:bg-white/5 transition-colors"
              >
                <span className={`h-4 w-4 rounded border flex items-center justify-center shrink-0 ${selected.has(o) ? "bg-[#CC2229] border-[#CC2229]" : "border-[#4A4A4A]"}`}>
                  {selected.has(o) && <Check size={10} className="text-white" />}
                </span>
                <span className="truncate text-left">{o}</span>
              </button>
            ))}
          </div>
          {/* Footer con conteo */}
          {selected.size > 0 && (
            <div className="border-t border-[#2A2A2A] px-3 py-2 flex items-center justify-between">
              <span className="text-[10px] text-gray-500">{selected.size} seleccionado{selected.size !== 1 ? "s" : ""}</span>
              <button
                type="button"
                onClick={() => onChange(new Set())}
                className="text-[10px] text-[#CC2229] hover:text-red-400 transition-colors cursor-pointer"
              >
                Limpiar
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function SatAccountsPage({ kind }: { kind: SatDownloadKind }) {
  const isCxc = kind === "cxc";
  const collection = isCxc ? COLLECTIONS.cuentasPorCobrar : COLLECTIONS.cuentasPorPagar;

  const [clientesList, setClientesList] = useState<string[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Cuenta | null>(null);
  const [abonoTargetId, setAbonoTargetId] = useState<string | null>(null);
  const [editAbonoTarget, setEditAbonoTarget] = useState<{ cuenta: Cuenta; index: number } | null>(null);
  const [showCargaMasiva, setShowCargaMasiva] = useState(false);
  const [ncTarget, setNcTarget] = useState<Cuenta | null>(null);
  const [ncApplying, setNcApplying] = useState(false);
  const [dupTarget, setDupTarget] = useState<{
    data: Omit<Cuenta, "id" | "abonos" | "planta">;
    existingName: string;
    inputName: string;
  } | null>(null);
  const [query, setQuery] = useState("");
  const [filterStatus, setFilterStatus] = useState("todos");
  const [filterMes, setFilterMes] = useState(() => todayCST().slice(0, 7));
  const [pageSize, setPageSize] = useState(50);
  const [currentPage, setCurrentPage] = useState(0);
  const [filterTipo, setFilterTipo] = useState("todos");
  const [filterEstadoSAT, setFilterEstadoSAT] = useState("todos");
  const [filterContraparte, setFilterContraparte] = useState<Set<string>>(new Set());
  const [filterFormaPago, setFilterFormaPago] = useState<Set<string>>(new Set());
  const [filterCategoria, setFilterCategoria] = useState("todos");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [viewMode, setViewMode] = useState<"dark" | "excel">("excel");
  const [sort, setSort] = useState<SortSpec>(null);
  const [colFilters, setColFilters] = useState<Partial<Record<ColKey, Set<string>>>>({});
  const [bulkPagoOpen, setBulkPagoOpen] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkCategoria, setBulkCategoria] = useState("");
  const lastToggledId = useRef<string | null>(null);
  const [categoriasGuardadas, setCategoriasGuardadas] = useState<string[]>([]);

  useEffect(() => {
    getDocument<{ lista: string[] }>(COLLECTIONS.configuracion, "categorias-cxp").then((doc) => {
      if (doc?.lista?.length) setCategoriasGuardadas(doc.lista);
    });
  }, []);

  const { data: rawCuentas, loading } = useCollectionWithLoading<Cuenta>(collection);
  const [loadingLong, setLoadingLong] = useState(false);
  useEffect(() => {
    if (!loading) { setLoadingLong(false); return; }
    const t = setTimeout(() => setLoadingLong(true), 3000);
    return () => clearTimeout(t);
  }, [loading]);
  const cuentas = useMemo(
    () => rawCuentas.map((c) => ({ ...c, status: computeStatus(c) })),
    [rawCuentas],
  );

  // Categorías dinámicas: hardcodeadas + guardadas + ya usadas en registros
  const categoriasActivas = useMemo(() => {
    const usadas = cuentas.map((c) => c.categoria).filter((c): c is string => !!c?.trim());
    const merged = [...CATEGORIAS_CXP, ...categoriasGuardadas, ...usadas];
    return Array.from(new Set(merged.map((c) => c.trim()).filter(Boolean))).sort();
  }, [cuentas, categoriasGuardadas]);

  // Deriva del array vivo para que los cambios de Firestore se reflejen sin reabrir el drawer
  const abonoTarget = abonoTargetId ? (cuentas.find((c) => c.id === abonoTargetId) ?? null) : null;

  const rawClientes = useCollectionRaw<{ razonSocial?: string; nombreComercial?: string }>(COLLECTIONS.clientes);
  useEffect(() => {
    const nombres = rawClientes
      .flatMap((c) => [c.razonSocial, c.nombreComercial].filter(Boolean)) as string[];
    setClientesList(Array.from(new Set(nombres)).sort());
  }, [rawClientes]);

  function showToast(type: "success" | "error", title: string, msg: string) {
    window.dispatchEvent(new CustomEvent("duro:toast", { detail: { type, title, message: msg } }));
  }

  const existingUuids = useMemo(
    () => new Set(cuentas.map((c) => c.uuid?.trim().toUpperCase()).filter((u): u is string => !!u)),
    [cuentas],
  );

  const mesesDisponibles = useMemo(() => {
    const set = new Set<string>();
    set.add(todayCST().slice(0, 7)); // always include current month so default filter shows in dropdown
    cuentas.forEach((c) => {
      const iso = c.fecha.includes("/") ? displayToISO(c.fecha) : c.fecha;
      set.add(iso.slice(0, 7));
    });
    return Array.from(set).sort().reverse();
  }, [cuentas]);

  const contrapartesDisponibles = useMemo(() => {
    const set = new Set<string>();
    cuentas.forEach((c) => { if (c.contraparte) set.add(c.contraparte); });
    return Array.from(set).sort((a, b) => a.localeCompare(b, "es", { sensitivity: "base" }));
  }, [cuentas]);

  const formasPagoDisponibles = useMemo(() => {
    const set = new Set<string>();
    cuentas.forEach((c) => { if (c.formaPago) set.add(c.formaPago); });
    return Array.from(set).sort();
  }, [cuentas]);

  const baseFiltered = useMemo(() => {
    const q = query.toLowerCase();
    return cuentas.filter((c) => {
      // Filtro por status
      if (filterStatus !== "todos" && c.status.toLowerCase() !== filterStatus) return false;

      // Filtro por mes — siempre por fecha de EMISIÓN (devengado)
      if (filterMes !== "todos") {
        const iso = c.fecha.includes("/") ? displayToISO(c.fecha) : c.fecha;
        if (!iso.startsWith(filterMes)) return false;
      }

      // Filtro por tipo de documento
      if (filterTipo !== "todos" && (c.tipo ?? "Factura") !== filterTipo) return false;

      // Filtro por estado SAT
      if (filterEstadoSAT !== "todos" && (c.estadoSAT ?? "Vigente") !== filterEstadoSAT) return false;

      // Filtro por receptor / emisor (multi)
      if (filterContraparte.size > 0 && !filterContraparte.has(c.contraparte)) return false;

      // Filtro por forma de pago (multi)
      if (filterFormaPago.size > 0 && !filterFormaPago.has(c.formaPago ?? "")) return false;

      // Filtro por categoría (solo CxP)
      if (!isCxc && filterCategoria !== "todos" && (c.categoria ?? "") !== filterCategoria) return false;

      // Búsqueda de texto
      if (!q) return true;
      return (
        c.contraparte.toLowerCase().includes(q) ||
        c.folio.toLowerCase().includes(q) ||
        (c.concepto ?? "").toLowerCase().includes(q) ||
        (c.uuid ?? "").toLowerCase().includes(q) ||
        (c.rfc ?? "").toLowerCase().includes(q) ||
        (c.banco ?? "").toLowerCase().includes(q)
      );
    });
  }, [cuentas, query, filterStatus, filterMes, filterTipo, filterEstadoSAT, filterContraparte, filterFormaPago, filterCategoria, isCxc]);

  const pasaFiltrosColumna = (c: Cuenta, excepto?: ColKey) =>
    (Object.entries(colFilters) as [ColKey, Set<string> | undefined][]).every(([key, vals]) =>
      key === excepto || !vals || vals.size === 0 || vals.has(COL_TEXTO[key]!(c)),
    );

  const filtered = useMemo(() => {
    const rows = baseFiltered.filter((c) => pasaFiltrosColumna(c));
    return rows.sort((a, b) => {
      if (sort) {
        const r = compararCuentas(a, b, sort);
        if (r !== 0) return r;
      }
      const byFecha = fechaIsoDe(b).localeCompare(fechaIsoDe(a));
      if (byFecha !== 0) return byFecha;
      return b.folio.localeCompare(a.folio, undefined, { numeric: true });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseFiltered, colFilters, sort]);

  function getColOptions(key: ColKey): { value: string; count: number }[] {
    const getter = COL_TEXTO[key];
    if (!getter) return [];
    const counts = new Map<string, number>();
    baseFiltered.forEach((c) => {
      if (!pasaFiltrosColumna(c, key)) return;
      const v = getter(c);
      counts.set(v, (counts.get(v) ?? 0) + 1);
    });
    (colFilters[key] ?? new Set<string>()).forEach((v) => { if (!counts.has(v)) counts.set(v, 0); });
    const entries = Array.from(counts.entries()).map(([value, count]) => ({ value, count }));
    if (key === "fecha") {
      const isoDe = (lbl: string) => {
        const [m, y] = lbl.split(" ");
        return `${y}-${String(MESES.indexOf(m) + 1).padStart(2, "0")}`;
      };
      return entries.sort((a, b) => isoDe(b.value).localeCompare(isoDe(a.value)));
    }
    return entries.sort((a, b) => a.value.localeCompare(b.value, "es", { sensitivity: "base" }));
  }

  function handleSort(key: ColKey) {
    setSort((prev) => (!prev || prev.key !== key ? { key, dir: "asc" } : prev.dir === "asc" ? { key, dir: "desc" } : null));
  }

  function handleColFilter(key: ColKey, vals: Set<string>) {
    setColFilters((prev) => ({ ...prev, [key]: vals }));
  }

  const hayFiltrosColumna = Object.values(colFilters).some((v) => v && v.size > 0);
  const hayFiltros = hayFiltrosColumna || !!query || filterStatus !== "todos" || filterTipo !== "todos" ||
    filterEstadoSAT !== "todos" || filterContraparte.size > 0 || filterFormaPago.size > 0 || filterCategoria !== "todos" || !!sort;

  function limpiarFiltros() {
    setColFilters({});
    setSort(null);
    setQuery("");
    setFilterStatus("todos");
    setFilterTipo("todos");
    setFilterEstadoSAT("todos");
    setFilterContraparte(new Set());
    setFilterFormaPago(new Set());
    setFilterCategoria("todos");
  }

  // Solo cuentan las filas visibles: las acciones masivas nunca tocan registros ocultos por un filtro.
  const seleccion = useMemo(() => {
    const visibles = new Set(filtered.map((c) => c.id).filter(Boolean) as string[]);
    return new Set([...selected].filter((id) => visibles.has(id)));
  }, [selected, filtered]);

  useEffect(() => { setCurrentPage(0); }, [query, filterStatus, filterMes, filterTipo, filterEstadoSAT, filterContraparte, filterFormaPago, filterCategoria, colFilters, sort]);

  const paginatedRows = pageSize === -1 ? filtered : filtered.slice(currentPage * pageSize, (currentPage + 1) * pageSize);
  const totalPages = pageSize === -1 ? 1 : Math.max(1, Math.ceil(filtered.length / pageSize));

  // KPIs — facturas canceladas no cuentan en saldos ni conteos financieros
  const canceladas = filtered.filter((c) => c.estadoSAT === "Cancelado");
  const activas = filtered.filter((c) => c.estadoSAT !== "Cancelado");
  const totalFacturadoBruto = filtered.reduce((s, c) => s + (Number(c.total) || 0), 0);
  const totalCanceladas = canceladas.reduce((s, c) => s + (Number(c.total) || 0), 0);
  const totalFacturadoNeto = activas.reduce((s, c) => s + (Number(c.total) || 0), 0);
  const totalPendiente = activas.filter((c) => c.status !== "Pagado").reduce((s, c) => s + (c.total - c.montoPagado), 0);
  const totalCobrado = activas.reduce((s, c) => s + (Number(c.montoPagado) || 0), 0);

  // Cobrado en el período — suma de abonos de TODAS las cuentas activas (no canceladas).
  // Cuando hay mes filtrado: solo abonos cuya fecha cae en ese mes (aunque la factura sea de otro mes).
  // Cuando es "todos": suma de todos los abonos acumulados.
  const cuentasActivas = cuentas.filter((c) => c.estadoSAT !== "Cancelado");
  const cobradoEnMes = filterMes !== "todos"
    ? cuentasActivas.reduce((s, c) => s + abonosEnMes(c.abonos, filterMes).reduce((ss, a) => ss + Number(a.monto), 0), 0)
    : cuentasActivas.reduce((s, c) => s + (c.abonos ?? []).reduce((ss, a) => ss + Number(a.monto), 0), 0);

  // Desglose del cobrado en el mes filtrado:
  // cobradoMismoMes  = abonos con fecha en filterMes, de facturas EMITIDAS en filterMes
  // cobradoOtrosMeses = abonos con fecha en filterMes, de facturas emitidas en OTRO mes
  // Ambos usan cuentasActivas (todas las facturas) para no perder cobros de facturas de otros meses.
  // cobradoMismoMes + cobradoOtrosMeses == cobradoEnMes siempre que filterMes !== "todos".
  const cobradoMismoMes = filterMes !== "todos"
    ? cuentasActivas.reduce((s, c) => {
        const invIso = c.fecha.includes("/") ? displayToISO(c.fecha) : c.fecha;
        if (!invIso.startsWith(filterMes)) return s; // solo facturas emitidas en este mes
        return s + (c.abonos ?? [])
          .filter(a => {
            const iso = a.fecha?.includes("/") ? displayToISO(a.fecha) : (a.fecha ?? "");
            return iso.startsWith(filterMes) && Number(a.monto) > 0;
          })
          .reduce((ss, a) => ss + Number(a.monto), 0);
      }, 0)
    : 0;
  const cobradoOtrosMeses = filterMes !== "todos"
    ? cuentasActivas.reduce((s, c) => {
        const invIso = c.fecha.includes("/") ? displayToISO(c.fecha) : c.fecha;
        if (invIso.startsWith(filterMes)) return s; // solo facturas de OTROS meses
        return s + (c.abonos ?? [])
          .filter(a => {
            const iso = a.fecha?.includes("/") ? displayToISO(a.fecha) : (a.fecha ?? "");
            return iso.startsWith(filterMes) && Number(a.monto) > 0;
          })
          .reduce((ss, a) => ss + Number(a.monto), 0);
      }, 0)
    : 0;

  // Pendiente del período — saldo sin cobrar de facturas emitidas en el mes filtrado (activas, no pagadas)
  const pendienteDelMes = totalPendiente;

  const sinPagar = activas.filter((c) => c.status === "Pendiente").length;

  async function handleSave(data: Omit<Cuenta, "id" | "abonos" | "planta">) {
    const normalized: typeof data = {
      ...data,
      contraparte: normalizeName(data.contraparte),
      uuid: data.uuid?.trim().toUpperCase() ?? "",
      uuidRelacion: data.uuidRelacion?.trim().toUpperCase() ?? "",
      rfc: data.rfc?.trim().toUpperCase() ?? "",
      folio: data.folio?.trim() ?? "",
    };

    if (editing) {
      const updated: Cuenta = { ...editing, ...normalized };
      const { id: _id, ...rest } = updated;
      await upsertDocument(collection, editing.id!, withPlantaTag(rest));
      showToast("success", "Registro actualizado", `${normalized.contraparte} · ${normalized.folio || "Sin folio"}`);
      setEditing(null);
      return;
    }

    // UUID duplicado
    if (normalized.uuid && existingUuids.has(normalized.uuid)) {
      showToast("error", "UUID duplicado", "Ya existe un registro con ese folio fiscal.");
      return;
    }

    // Mismo proveedor, nombre diferente (ej: "holcim" vs "HOLCIM")
    const normContraparte = normalizeName(data.contraparte);
    const existingMatch = cuentas.find(
      (c) => normalizeName(c.contraparte) === normContraparte && c.contraparte !== normContraparte,
    );
    if (existingMatch) {
      setDupTarget({ data: normalized, existingName: existingMatch.contraparte, inputName: data.contraparte });
      return;
    }

    const id = Date.now().toString();
    await upsertDocument(collection, id, withPlantaTag({ ...normalized, abonos: [] }));
    showToast("success", isCxc ? "Cuenta por cobrar agregada" : "Cuenta por pagar agregada", `${normalized.contraparte} · ${normalized.folio || "Sin folio"}`);
  }

  async function confirmarDup() {
    if (!dupTarget) return;
    const id = Date.now().toString();
    await upsertDocument(collection, id, withPlantaTag({ ...dupTarget.data, abonos: [] }));
    showToast("success", isCxc ? "Cuenta por cobrar agregada" : "Cuenta por pagar agregada", `${dupTarget.data.contraparte} · ${dupTarget.data.folio || "Sin folio"}`);
    setDupTarget(null);
  }

  async function handleDelete(cuenta: Cuenta) {
    if (!confirm("¿Eliminar este registro?")) return;
    setSelected((s) => { const n = new Set(s); n.delete(cuenta.id!); return n; });
    await deleteDocument(collection, cuenta.id!);
    showToast("success", "Registro eliminado", `${cuenta.contraparte} · ${cuenta.folio || "Sin folio"}`);
  }

  async function handleBulkDelete() {
    if (!confirm(`¿Eliminar ${seleccion.size} registro${seleccion.size !== 1 ? "s" : ""}? Esta acción no se puede deshacer.`)) return;
    const ids = Array.from(seleccion);
    setSelected(new Set());
    await Promise.all(ids.map((id) => deleteDocument(collection, id)));
    showToast("success", "Registros eliminados", `${ids.length} documento${ids.length !== 1 ? "s" : ""} eliminado${ids.length !== 1 ? "s" : ""}`);
  }

  function toggleSelect(id: string, checked: boolean, shift = false) {
    const anchor = lastToggledId.current;
    setSelected((s) => {
      const n = new Set(s);
      if (shift && anchor && anchor !== id) {
        const orden = filtered.map((c) => c.id);
        const a = orden.indexOf(anchor);
        const b = orden.indexOf(id);
        if (a >= 0 && b >= 0) {
          orden.slice(Math.min(a, b), Math.max(a, b) + 1).forEach((rid) => { if (rid) { if (checked) n.add(rid); else n.delete(rid); } });
          return n;
        }
      }
      if (checked) n.add(id); else n.delete(id);
      return n;
    });
    lastToggledId.current = id;
  }

  const filteredIds = filtered.map((c) => c.id!).filter(Boolean);
  const allSelected = filteredIds.length > 0 && filteredIds.every((id) => seleccion.has(id));
  const someSelected = filteredIds.some((id) => seleccion.has(id));

  function toggleSelectAll(checked: boolean) {
    setSelected((s) => {
      const n = new Set(s);
      filteredIds.forEach((id) => checked ? n.add(id) : n.delete(id));
      return n;
    });
  }

  async function handleAbono(cuenta: Cuenta, abonos: Abono[], opts?: { silent?: boolean }) {
    const montoTotal = Math.round(abonos.reduce((s, a) => s + Number(a.monto), 0) * 100) / 100;
    const nuevoMontoPagado = Math.round((Number(cuenta.montoPagado) + montoTotal) * 100) / 100;
    const nuevosAbonos = [...(cuenta.abonos ?? []), ...abonos];
    const updatedCuenta: Cuenta = {
      ...cuenta,
      montoPagado: nuevoMontoPagado,
      abonos: nuevosAbonos,
      status: computeStatus({ ...cuenta, montoPagado: nuevoMontoPagado, abonos: nuevosAbonos }),
    };
    const id = cuenta.id!;
    const { id: _cid, ...cuentaData } = updatedCuenta;
    const saves: Promise<unknown>[] = [upsertDocument(collection, id, withPlantaTag(cuentaData))];
    if (isCxc && cuenta.programacionId) {
      saves.push(upsertDocument(COLLECTIONS.programaciones, cuenta.programacionId, {
        montoPagado: nuevoMontoPagado,
        fechaPago: abonos[abonos.length - 1].fecha,
        metodoPago: abonos[abonos.length - 1].referencia ?? "CXC",
      }));
    }
    await Promise.all(saves);
    if (opts?.silent) return;
    const label = abonos.length > 1
      ? `${abonos.length} exhibiciones · ${currency(montoTotal)}`
      : currency(abonos[0].monto);
    showToast("success", isCxc ? "Cobro registrado" : "Pago registrado", `${label} · ${cuenta.contraparte}`);
  }

  async function handleDeleteAbono(cuenta: Cuenta, index: number) {
    const abono = cuenta.abonos?.[index];
    if (!abono) return;
    if (!confirm(`¿Revertir el ${isCxc ? "cobro" : "pago"} de ${currency(abono.monto)} del ${abono.fecha}?`)) return;
    await quitarAbono(cuenta, index);
    showToast("success", isCxc ? "Cobro revertido" : "Pago revertido", `${currency(abono.monto)} · ${cuenta.contraparte}`);
  }

  async function quitarAbono(cuenta: Cuenta, index: number) {
    const nuevosAbonos = (cuenta.abonos ?? []).filter((_, i) => i !== index);
    const nuevoMontoPagado = Math.round(nuevosAbonos.reduce((sum, a) => sum + Number(a.monto), 0) * 100) / 100;
    const updatedCuenta: Cuenta = {
      ...cuenta,
      abonos: nuevosAbonos,
      montoPagado: nuevoMontoPagado,
      status: computeStatus({ ...cuenta, montoPagado: nuevoMontoPagado, abonos: nuevosAbonos }),
    };
    const { id, ...data } = updatedCuenta;
    const saves: Promise<unknown>[] = [upsertDocument(collection, id!, withPlantaTag(data))];
    if (isCxc && cuenta.programacionId) {
      saves.push(upsertDocument(COLLECTIONS.programaciones, cuenta.programacionId, {
        montoPagado: nuevoMontoPagado,
      }));
    }
    await Promise.all(saves);
  }

  const seleccionadasVisibles = filtered.filter((c) => c.id && seleccion.has(c.id));
  const bulkElegibles = seleccionadasVisibles.filter((c) => !motivoNoPagable(c));
  const bulkExcluidas = seleccionadasVisibles
    .map((c) => ({ cuenta: c, motivo: motivoNoPagable(c) }))
    .filter((e): e is { cuenta: Cuenta; motivo: MotivoExclusion } => !!e.motivo);
  const ultimoAbonoReal = (c: Cuenta) => {
    const ab = c.abonos ?? [];
    for (let j = ab.length - 1; j >= 0; j--) if (Number(ab[j].monto) > 0) return j;
    return -1;
  };
  const bulkRevertibles = seleccionadasVisibles.filter((c) => c.estadoSAT !== "Cancelado" && ultimoAbonoReal(c) >= 0);

  async function ejecutarEnLote(cuentasLote: Cuenta[], accion: (c: Cuenta) => Promise<void>) {
    const resultados = await Promise.allSettled(cuentasLote.map((c) => accion(c)));
    const fallidas = cuentasLote.filter((_, i) => resultados[i].status === "rejected");
    resultados.forEach((r, i) => { if (r.status === "rejected") console.error("[cxc/cxp] lote:", cuentasLote[i].folio, r.reason); });
    return { ok: cuentasLote.length - fallidas.length, fallidas };
  }

  async function handleBulkPago(data: { fecha: string; metodoPago: string; banco: string; referencia: string }) {
    const lote = bulkElegibles.map((c) => cuentas.find((x) => x.id === c.id) ?? c).filter((c) => !motivoNoPagable(c));
    setBulkBusy(true);
    try {
      const { ok, fallidas } = await ejecutarEnLote(lote, (c) => handleAbono(c, [{
        fecha: isoToDisplay(data.fecha),
        monto: saldoDe(c),
        metodoPago: data.metodoPago,
        ...(data.banco ? { banco: data.banco } : {}),
        ...(data.referencia ? { referencia: data.referencia } : {}),
      }], { silent: true }));
      const montoOk = lote.filter((c) => !fallidas.includes(c)).reduce((s, c) => s + saldoDe(c), 0);
      if (ok > 0) showToast("success", isCxc ? "Cobros registrados" : "Pagos registrados", `${ok} factura${ok !== 1 ? "s" : ""} · ${currency(montoOk)}`);
      if (fallidas.length > 0) {
        showToast("error", "Algunas no se guardaron", `${fallidas.length}: ${fallidas.map((c) => c.folio || c.contraparte).slice(0, 5).join(", ")}. Intenta de nuevo.`);
        setSelected(new Set(fallidas.map((c) => c.id!)));
      } else {
        setSelected(new Set());
      }
      setBulkPagoOpen(false);
    } finally {
      setBulkBusy(false);
    }
  }

  async function handleBulkRevertir() {
    const lote = bulkRevertibles;
    if (lote.length === 0) return;
    const monto = lote.reduce((s, c) => s + Number(c.abonos![ultimoAbonoReal(c)].monto), 0);
    if (!confirm(`¿Revertir el último ${isCxc ? "cobro" : "pago"} de ${lote.length} factura${lote.length !== 1 ? "s" : ""} (${currency(monto)} en total)?`)) return;
    setBulkBusy(true);
    try {
      const { ok, fallidas } = await ejecutarEnLote(lote, (c) => quitarAbono(c, ultimoAbonoReal(c)));
      if (ok > 0) showToast("success", isCxc ? "Cobros revertidos" : "Pagos revertidos", `${ok} factura${ok !== 1 ? "s" : ""}`);
      if (fallidas.length > 0) showToast("error", "Algunas no se revirtieron", `${fallidas.length} factura${fallidas.length !== 1 ? "s" : ""}. Intenta de nuevo.`);
      setSelected(new Set(fallidas.map((c) => c.id!)));
    } finally {
      setBulkBusy(false);
    }
  }

  async function handleBulkCategoria(cat: string) {
    const lote = seleccionadasVisibles;
    if (!cat || lote.length === 0) return;
    setBulkBusy(true);
    try {
      const { ok, fallidas } = await ejecutarEnLote(lote, (c) => handleCategoriaChange(c, cat));
      if (ok > 0) showToast("success", "Categoría asignada", `${cat} · ${ok} factura${ok !== 1 ? "s" : ""}`);
      if (fallidas.length > 0) showToast("error", "Algunas no se actualizaron", `${fallidas.length} factura${fallidas.length !== 1 ? "s" : ""}.`);
      setBulkCategoria("");
    } finally {
      setBulkBusy(false);
    }
  }

  async function handleEditAbono(cuenta: Cuenta, index: number, updatedAbono: Abono) {
    const nuevosAbonos = [...(cuenta.abonos ?? [])];
    nuevosAbonos[index] = updatedAbono;
    const nuevoMontoPagado = Math.round(nuevosAbonos.reduce((sum, a) => sum + Number(a.monto), 0) * 100) / 100;
    const updatedCuenta: Cuenta = {
      ...cuenta,
      abonos: nuevosAbonos,
      montoPagado: nuevoMontoPagado,
      status: computeStatus({ ...cuenta, montoPagado: nuevoMontoPagado, abonos: nuevosAbonos }),
    };
    const { id, ...data } = updatedCuenta;
    const saves: Promise<unknown>[] = [upsertDocument(collection, id!, withPlantaTag(data))];
    if (isCxc && cuenta.programacionId) {
      saves.push(upsertDocument(COLLECTIONS.programaciones, cuenta.programacionId, {
        montoPagado: nuevoMontoPagado,
        fechaPago: updatedAbono.fecha,
        metodoPago: updatedAbono.referencia ?? "CXC",
      }));
    }
    await Promise.all(saves);
    showToast("success", isCxc ? "Cobro actualizado" : "Pago actualizado", `${currency(updatedAbono.monto)} · ${cuenta.contraparte}`);
  }

  // Detecta si una NC ya fue aplicada revisando si la factura relacionada tiene un abono con su referencia
  const ncYaAplicadaMap = useMemo(() => {
    const map = new Map<string, boolean>();
    cuentas.filter((c) => c.tipo === "Nota de Crédito" && c.uuidRelacion).forEach((nc) => {
      if (!nc.id) return;
      const refUpper = nc.uuidRelacion.trim().toUpperCase();
      const factura = cuentas.find((c) => c.uuid?.trim().toUpperCase() === refUpper);
      if (!factura) { map.set(nc.id, false); return; }
      const ncRef = (nc.folio || nc.uuid?.slice(0, 8) || "").toUpperCase();
      const yaAplicada = !!ncRef && (factura.abonos ?? []).some(
        (a) => (a.referencia ?? "").toUpperCase().includes(ncRef) && (a.referencia ?? "").startsWith("NC:"),
      );
      map.set(nc.id, yaAplicada);
    });
    return map;
  }, [cuentas]);

  const rubroTotals = useMemo(() => {
    if (isCxc) return [];
    const map = new Map<string, number>();
    filtered.forEach((c) => {
      if (c.estadoSAT === "Cancelado") return;
      const cat = c.categoria || "Sin categoría";
      map.set(cat, (map.get(cat) ?? 0) + c.total);
    });
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [filtered, isCxc]);

  function handleAplicarNC(nc: Cuenta) {
    setNcTarget(nc);
  }

  async function confirmarAplicarNC() {
    if (!ncTarget) return;
    setNcApplying(true);
    try {
      const refUpper = ncTarget.uuidRelacion?.trim().toUpperCase();
      const facturaDirecta = cuentas.find((c) => c.uuid?.trim().toUpperCase() === refUpper);
      if (!facturaDirecta) {
        showToast("error", "Factura no encontrada", "No existe ningún registro con ese UUID de relación.");
        setNcTarget(null);
        return;
      }
      const saldoFactura = Math.max(0, Math.round((facturaDirecta.total - facturaDirecta.montoPagado) * 100) / 100);
      const montoFactura = Math.min(ncTarget.total, saldoFactura);
      const ref = `NC: ${ncTarget.folio || ncTarget.uuid?.slice(0, 8) || "—"}`;
      if (montoFactura > 0) {
        await handleAbono(facturaDirecta, [{ fecha: todayISO(), monto: montoFactura, referencia: ref }]);
      }
      // Propaga al anticipo si la factura directa también tiene uuidRelacion
      const anticipoRef = facturaDirecta.uuidRelacion?.trim().toUpperCase();
      if (anticipoRef) {
        const anticipo = cuentas.find((c) => c.uuid?.trim().toUpperCase() === anticipoRef);
        if (anticipo) {
          const saldoAnticipo = Math.max(0, Math.round((anticipo.total - anticipo.montoPagado) * 100) / 100);
          const montoAnticipo = Math.min(montoFactura, saldoAnticipo);
          if (montoAnticipo > 0) {
            await handleAbono(anticipo, [{
              fecha: todayISO(),
              monto: montoAnticipo,
              referencia: `${ref} (vía ${facturaDirecta.folio || "—"})`,
            }]);
          }
        }
      }
      // Marcar la NC como aplicada (montoPagado = total → queda en $0 de saldo)
      const { id: ncId, ...ncData } = ncTarget;
      await upsertDocument(collection, ncId!, withPlantaTag({
        ...ncData,
        montoPagado: ncTarget.total,
        status: "Pagado" as const,
      }));
      showToast("success", "NC aplicada", `${ncTarget.folio || "—"} aplicada correctamente.`);
      setNcTarget(null);
    } finally {
      setNcApplying(false);
    }
  }

  async function handleCategoriaChange(cuenta: Cuenta, categoria: string) {
    const cat = categoria.trim();
    const { id, ...data } = cuenta;
    await upsertDocument(collection, id!, withPlantaTag({ ...data, categoria: cat }));
    // Persistir la categoría si es nueva
    if (cat && !categoriasActivas.includes(cat)) {
      const nuevaLista = Array.from(new Set([...categoriasActivas, cat])).sort();
      setCategoriasGuardadas((prev) => Array.from(new Set([...prev, cat])).sort());
      await upsertDocument(COLLECTIONS.configuracion, "categorias-cxp", { lista: nuevaLista });
    }
  }

  async function handleCargaMasiva(records: Omit<Cuenta, "id" | "planta">[]) {
    const items: Cuenta[] = records.map((r) => {
      const uuidNorm = r.uuid?.trim().toUpperCase() ?? "";
      const id = uuidNorm
        ? uuidNorm.replace(/[^a-zA-Z0-9-]/g, "").toLowerCase()
        : Date.now().toString() + Math.random().toString(36).slice(2);
      return {
        ...r,
        contraparte: normalizeName(r.contraparte || ""),
        uuid: uuidNorm,
        uuidRelacion: r.uuidRelacion?.trim().toUpperCase() ?? "",
        rfc: r.rfc?.trim().toUpperCase() ?? "",
        folio: r.folio?.trim() ?? "",
        id,
        abonos: r.abonos ?? [],
        status: computeStatus(r as Cuenta),
      };
    });
    await Promise.all(
      items.map((item) => {
        const { id, ...data } = item;
        return upsertDocument(collection, id!, withPlantaTag({ ...data }));
      })
    );
    showToast("success", "Carga masiva completada", `${items.length} registros importados`);
  }

  function exportXLSX(fuente: Cuenta[] = filtered, sufijo = "") {
    const XLSX = require("xlsx");
    const contraparteTitulo = isCxc ? "Receptor" : "Emisor";
    const rows = fuente.map((c) => {
      const saldo = c.total - c.montoPagado;
      const base: Record<string, string | number> = {
        "Estado SAT": c.estadoSAT ?? "",
        Tipo: c.tipo ?? "",
        Fecha: c.fecha,
        Folio: c.folio ?? "",
        [contraparteTitulo]: c.contraparte,
        RFC: c.rfc ?? "",
        "COSEC. TC": c.banco ?? "",
        Concepto: c.concepto ?? "",
        Subtotal: c.subtotal,
        IVA: c.iva,
        ...(kind === "cxp" && {
          "Retenido IVA": c.retenidoIVA ?? 0,
          "Retenido ISR": c.retenidoISR ?? 0,
          ISH: c.ish ?? 0,
          BANCO: c.bancoPago ?? "",
        }),
        Total: c.total,
        [isCxc ? "Cobrado" : "Pagado"]: c.montoPagado,
        Saldo: saldo,
        Status: c.status,
        Vencimiento: c.vencimiento,
        "Forma de pago": c.formaPago ?? "",
        Notas: c.notas ?? "",
        ...(kind === "cxp" && { Categoría: c.categoria ?? "" }),
        Abonos: (c.abonos ?? [])
          .map((a) => `${a.fecha} $${a.monto.toLocaleString("es-MX")}${a.referencia ? ` (${a.referencia})` : ""}`)
          .join(" | "),
      };
      return base;
    });
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, isCxc ? "CxC" : "CxP");
    XLSX.writeFile(wb, `${isCxc ? "cxc" : "cxp"}-${todayCST()}${sufijo}.xlsx`);
  }

  const contraparteLabel = isCxc ? "Nombre Receptor" : "Nombre Emisor";

  return (
    <div className="space-y-5">
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-gray-500">{filtered.length} documentos</p>
        <div className="flex items-center gap-2">
          <button
            onClick={() => exportXLSX()}
            disabled={filtered.length === 0}
            className="flex items-center gap-2 border border-[#3A3A3A] bg-[#242424] px-3 py-2 text-sm text-gray-300 hover:border-emerald-500/50 hover:text-emerald-300 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <FileSpreadsheet size={15} />
            Excel
          </button>
          <button
            onClick={() => setShowCargaMasiva(true)}
            className="flex items-center gap-2 border border-[#3A3A3A] bg-[#1A1A1A] hover:border-purple-500/50 hover:text-purple-300 text-gray-300 px-4 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer"
          >
            <Sparkles size={15} />
            Carga masiva con IA
          </button>
          <button
            onClick={() => setShowForm(true)}
            className="flex items-center gap-2 bg-[#CC2229] hover:bg-[#B01E24] text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors shadow-lg shadow-[#CC2229]/20 cursor-pointer"
          >
            <Plus size={16} />
            {isCxc ? "Nueva cuenta por cobrar" : "Nueva cuenta por pagar"}
          </button>
        </div>
      </div>

      {/* KPI Row 1 — resumen de facturación */}
      {(() => {
        const pctNeto = totalFacturadoBruto > 0 ? (totalFacturadoNeto / totalFacturadoBruto) * 100 : 100;
        const pctCancel = 100 - pctNeto;
        return (
          <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#181b20] px-6 py-5 shadow-[0_1px_8px_rgba(15,23,42,0.05)] dark:shadow-none">
            {/* Header */}
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-violet-500/10">
                  <FileSpreadsheet size={15} className="text-violet-400" strokeWidth={2} />
                </div>
                <span className="text-[0.7rem] font-extrabold uppercase tracking-wider text-slate-400 dark:text-gray-500">
                  Facturación{filterMes !== "todos" ? ` · ${filterMes.replace("-", " ")}` : ""}
                </span>
              </div>
              <span className="text-[0.65rem] font-semibold text-slate-400 dark:text-gray-600">
                {filtered.length} {filtered.length === 1 ? "documento" : "documentos"}
              </span>
            </div>

            {/* 3 métricas */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 sm:gap-6">
              <div>
                <p className="text-[0.65rem] font-bold uppercase tracking-wider text-slate-400 dark:text-gray-500 mb-2">Total emitido</p>
                <p className="text-2xl font-bold text-slate-900 dark:text-white leading-none tabular-nums">{currency(totalFacturadoBruto)}</p>
                <p className="text-xs text-slate-400 dark:text-gray-500 mt-1.5">{filtered.length} {filtered.length === 1 ? "factura" : "facturas"}</p>
              </div>
              <div className="border-t pt-4 sm:border-t-0 sm:pt-0 sm:border-l border-slate-100 dark:border-white/8 sm:pl-6">
                <p className="text-[0.65rem] font-bold uppercase tracking-wider text-red-400 mb-2">Canceladas</p>
                <p className="text-2xl font-bold text-red-500 dark:text-red-400 leading-none tabular-nums">{currency(totalCanceladas)}</p>
                <p className="text-xs text-slate-400 dark:text-gray-500 mt-1.5">
                  {canceladas.length} {canceladas.length === 1 ? "factura" : "facturas"}
                  {canceladas.length > 0 && (
                    <span className="ml-1.5 font-semibold text-red-400">({pctCancel.toFixed(1)}%)</span>
                  )}
                </p>
              </div>
              <div className="border-t pt-4 sm:border-t-0 sm:pt-0 sm:border-l border-slate-100 dark:border-white/8 sm:pl-6">
                <p className="text-[0.65rem] font-bold uppercase tracking-wider text-emerald-500 mb-2">Neto vigente</p>
                <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 leading-none tabular-nums">{currency(totalFacturadoNeto)}</p>
                <p className="text-xs text-slate-400 dark:text-gray-500 mt-1.5">
                  {activas.length} {activas.length === 1 ? "factura" : "facturas"}
                  {totalFacturadoBruto > 0 && (
                    <span className="ml-1.5 font-semibold text-emerald-500">({pctNeto.toFixed(1)}%)</span>
                  )}
                </p>
              </div>
            </div>

            {/* Barra de progreso neto vs canceladas */}
            {totalFacturadoBruto > 0 && (
              <div className="mt-5">
                <div className="flex h-1.5 w-full rounded-full overflow-hidden bg-slate-100 dark:bg-white/8">
                  <div
                    className="h-full rounded-l-full bg-emerald-500 transition-all duration-500"
                    style={{ width: `${pctNeto}%` }}
                  />
                  {pctCancel > 0 && (
                    <div
                      className="h-full rounded-r-full bg-red-400"
                      style={{ width: `${pctCancel}%` }}
                    />
                  )}
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* KPI Row 2 — período */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        {/* A — Emitido en el período */}
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#181b20] p-5 shadow-[0_1px_8px_rgba(15,23,42,0.05)] dark:shadow-none">
          <div className="flex items-start justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-xl bg-violet-500/10">
                <FileText size={15} className="text-violet-400" strokeWidth={2} />
              </div>
              <p className="text-[0.7rem] font-extrabold uppercase tracking-wider text-slate-400 dark:text-gray-500">
                {isCxc ? "Emitido en el período" : "Registrado en el período"}
              </p>
            </div>
            <div className="relative group">
              <button className="h-5 w-5 rounded-full border border-slate-200 dark:border-white/15 text-[10px] font-bold text-slate-400 hover:text-slate-600 dark:hover:text-white flex items-center justify-center cursor-help transition-colors">?</button>
              <div className="absolute right-0 top-6 z-50 hidden group-hover:block w-56 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1E1E24] p-3 shadow-xl text-xs text-slate-600 dark:text-gray-300 leading-relaxed">
                {isCxc
                  ? "Suma del total de todas las facturas con fecha de emisión en este período. No incluye canceladas."
                  : "Suma del total de todas las facturas recibidas registradas en este período. No incluye canceladas."}
              </div>
            </div>
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums leading-none">{currency(totalFacturadoNeto)}</p>
          <p className="text-xs text-slate-400 dark:text-gray-500 mt-1.5">{activas.length} {activas.length === 1 ? "factura vigente" : "facturas vigentes"}</p>
        </div>

        {/* B — Cobrado / Pagado en el período */}
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#181b20] p-5 shadow-[0_1px_8px_rgba(15,23,42,0.05)] dark:shadow-none">
          <div className="flex items-start justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-xl bg-blue-500/10">
                <DollarSign size={15} className="text-blue-400" strokeWidth={2} />
              </div>
              <p className="text-[0.7rem] font-extrabold uppercase tracking-wider text-slate-400 dark:text-gray-500">
                {isCxc ? "Cobrado en el período" : "Pagado en el período"}
              </p>
            </div>
            <div className="relative group">
              <button className="h-5 w-5 rounded-full border border-slate-200 dark:border-white/15 text-[10px] font-bold text-slate-400 hover:text-slate-600 dark:hover:text-white flex items-center justify-center cursor-help transition-colors">?</button>
              <div className="absolute right-0 top-6 z-50 hidden group-hover:block w-56 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1E1E24] p-3 shadow-xl text-xs text-slate-600 dark:text-gray-300 leading-relaxed">
                {filterMes !== "todos"
                  ? (isCxc
                      ? "Dinero que entró en este mes. Incluye pagos de facturas emitidas en otros meses."
                      : "Dinero que salió en este mes. Incluye pagos de facturas recibidas en otros meses.")
                  : (isCxc
                      ? "Suma de todos los pagos recibidos hasta hoy."
                      : "Suma de todos los pagos realizados hasta hoy.")}
              </div>
            </div>
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums leading-none">{currency(cobradoEnMes)}</p>
          {filterMes !== "todos" ? (
            <div className="mt-2.5 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-slate-500 dark:text-gray-500">
                  {isCxc ? "Cobrado en" : "Pagado en"} {mesLabel(`${filterMes}-01`)}
                </span>
                <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {currency(cobradoMismoMes)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-slate-500 dark:text-gray-500">
                  De facturas de otros meses
                </span>
                <span className="text-[11px] font-semibold text-blue-500 dark:text-blue-400 tabular-nums">
                  {currency(cobradoOtrosMeses)}
                </span>
              </div>
              {(cobradoMismoMes + cobradoOtrosMeses) > 0 && (
                <div className="pt-1">
                  <div className="flex h-1 w-full rounded-full overflow-hidden bg-slate-100 dark:bg-white/8">
                    <div
                      className="h-full bg-emerald-500 transition-all"
                      style={{ width: `${(cobradoMismoMes / (cobradoMismoMes + cobradoOtrosMeses)) * 100}%` }}
                    />
                    <div className="h-full bg-blue-400 flex-1" />
                  </div>
                </div>
              )}
            </div>
          ) : (
            <p className="text-xs text-slate-400 dark:text-gray-500 mt-1.5">
              {isCxc ? "Total cobrado acumulado" : "Total pagado acumulado"}
            </p>
          )}
        </div>

        {/* C — Pendiente de cobrar / pagar */}
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#181b20] p-5 shadow-[0_1px_8px_rgba(15,23,42,0.05)] dark:shadow-none">
          <div className="flex items-start justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <div className={`p-2 rounded-xl ${pendienteDelMes > 0 ? "bg-amber-500/10" : "bg-slate-100 dark:bg-white/5"}`}>
                <Clock size={15} className={pendienteDelMes > 0 ? "text-amber-400" : "text-slate-400"} strokeWidth={2} />
              </div>
              <p className="text-[0.7rem] font-extrabold uppercase tracking-wider text-slate-400 dark:text-gray-500">
                {isCxc ? "Pendiente de cobrar" : "Pendiente de pagar"}
              </p>
            </div>
            <div className="relative group">
              <button className="h-5 w-5 rounded-full border border-slate-200 dark:border-white/15 text-[10px] font-bold text-slate-400 hover:text-slate-600 dark:hover:text-white flex items-center justify-center cursor-help transition-colors">?</button>
              <div className="absolute right-0 top-6 z-50 hidden group-hover:block w-56 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1E1E24] p-3 shadow-xl text-xs text-slate-600 dark:text-gray-300 leading-relaxed">
                {filterMes !== "todos"
                  ? (isCxc
                      ? "Lo que aún no se ha cobrado de facturas emitidas en este período."
                      : "Lo que aún no se ha pagado de facturas recibidas en este período.")
                  : (isCxc
                      ? "Saldo pendiente de todas las facturas activas."
                      : "Saldo por pagar de todas las facturas activas.")}
              </div>
            </div>
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums leading-none">{currency(pendienteDelMes)}</p>
          <p className="text-xs text-slate-400 dark:text-gray-500 mt-1.5">
            {filterMes !== "todos"
              ? (isCxc ? "Saldo sin cobrar de facturas emitidas en este mes" : "Saldo sin pagar de facturas recibidas en este mes")
              : (isCxc ? "Saldo total por cobrar" : "Saldo total por pagar")}
          </p>
        </div>

        {/* D — Sin pagar */}
        <KPICard
          title={isCxc ? "Sin cobrar" : "Sin pagar"}
          value={String(sinPagar)}
          icon={AlertTriangle}
          iconColor={sinPagar > 0 ? "text-amber-400" : "text-gray-500"}
          subtitle={isCxc ? "Facturas pendientes de cobro" : "Facturas pendientes de pago"}
        />
      </div>

      {/* Filters */}
      <div className="bg-[#242424] border border-[#3A3A3A] rounded-xl p-3 flex flex-wrap items-center gap-2">
        {/* Status tabs */}
        <div className="flex gap-1 bg-[#1A1A1A] border border-[#3A3A3A] rounded-lg p-1">
          {[["todos", "Todos"], ["pendiente", "Pendiente"], ["parcial", "Parcial"], ["pagado", "Pagado"]].map(([v, l]) => (
            <button
              key={v}
              onClick={() => setFilterStatus(v)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${filterStatus === v ? "bg-[#CC2229] text-white" : "text-gray-400 hover:text-white"}`}
            >
              {l}
            </button>
          ))}
        </div>

        <div className="w-px h-5 bg-[#3A3A3A]" />

        {/* Month filter */}
        <AppSelect dark compact value={filterMes} onChange={(e) => setFilterMes(e.target.value)} wrapperClassName="">
          <option value="todos">Todos los meses</option>
          {mesesDisponibles.map((m) => (
            <option key={m} value={m}>{mesLabel(`${m}-01`)}</option>
          ))}
        </AppSelect>
        <AppSelect dark compact value={filterTipo} onChange={(e) => setFilterTipo(e.target.value)} wrapperClassName="">
          <option value="todos">Tipo: Todos</option>
          <option value="Factura">Factura</option>
          <option value="Nota de Crédito">Nota de Crédito</option>
          <option value="Complemento de Pago">Complemento de Pago</option>
        </AppSelect>
        <AppSelect dark compact value={filterEstadoSAT} onChange={(e) => setFilterEstadoSAT(e.target.value)} wrapperClassName="">
          <option value="todos">SAT: Todos</option>
          <option value="Vigente">Vigente</option>
          <option value="Cancelado">Cancelado</option>
          <option value="Sustituida">Sustituida</option>
        </AppSelect>

        <div className="w-px h-5 bg-[#3A3A3A]" />

        {/* Contraparte multi-select */}
        {contrapartesDisponibles.length > 0 && (
          <MultiSelectFilter
            placeholder={isCxc ? "Receptor" : "Emisor"}
            options={contrapartesDisponibles}
            selected={filterContraparte}
            onChange={setFilterContraparte}
          />
        )}
        {/* Forma de pago multi-select */}
        {formasPagoDisponibles.length > 0 && (
          <MultiSelectFilter
            placeholder="Forma de pago"
            options={formasPagoDisponibles}
            selected={filterFormaPago}
            onChange={setFilterFormaPago}
          />
        )}

        {/* Categoría (CxP only) */}
        {!isCxc && (
          <AppSelect dark compact value={filterCategoria} onChange={(e) => setFilterCategoria(e.target.value)} wrapperClassName="">
            <option value="todos">Categoría: Todas</option>
            {categoriasActivas.map((c) => <option key={c} value={c}>{c}</option>)}
          </AppSelect>
        )}

        {/* Search */}
        <div className="relative ml-auto">
          <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Buscar ${contraparteLabel.toLowerCase()}, folio…`}
            className="bg-[#1A1A1A] border border-[#3A3A3A] text-gray-300 text-xs rounded-lg pl-7 pr-3 py-1.5 w-52 focus:outline-none focus:border-[#CC2229]/60 placeholder-gray-600"
          />
          {query && (
            <button onClick={() => setQuery("")} className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300 cursor-pointer">
              <X size={11} />
            </button>
          )}
        </div>

        {hayFiltros && (
          <button
            onClick={limpiarFiltros}
            className="flex items-center gap-1 rounded-lg border border-[#3A3A3A] px-2.5 py-1.5 text-xs text-gray-400 hover:text-white hover:border-[#CC2229]/50 transition-colors cursor-pointer"
          >
            <X size={11} /> Limpiar filtros
          </button>
        )}

        {/* View mode toggle */}
        <div className="flex gap-1 bg-[#1A1A1A] border border-[#3A3A3A] rounded-lg p-1">
          <button
            onClick={() => setViewMode("dark")}
            title="Vista oscura"
            className={`p-1.5 rounded transition-colors cursor-pointer ${viewMode === "dark" ? "bg-[#CC2229] text-white" : "text-gray-400 hover:text-white"}`}
          >
            <Table2 size={14} />
          </button>
          <button
            onClick={() => setViewMode("excel")}
            title="Vista Excel"
            className={`p-1.5 rounded transition-colors cursor-pointer ${viewMode === "excel" ? "bg-emerald-600 text-white" : "text-gray-400 hover:text-white"}`}
          >
            <FileSpreadsheet size={14} />
          </button>
        </div>
      </div>

      {/* Bulk action bar */}
      {seleccion.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 bg-[#1A1A1A] border border-[#CC2229]/40 rounded-xl px-4 py-2.5">
          <span className="text-sm text-gray-300 font-medium mr-1">{seleccion.size} seleccionado{seleccion.size !== 1 ? "s" : ""}</span>
          <button
            onClick={() => setBulkPagoOpen(true)}
            disabled={bulkBusy || bulkElegibles.length === 0}
            title={bulkElegibles.length === 0 ? "Ninguna de las seleccionadas tiene saldo por liquidar" : undefined}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <CheckCircle2 size={13} /> Marcar como {isCxc ? "cobradas" : "pagadas"}{bulkElegibles.length > 0 ? ` (${bulkElegibles.length})` : ""}
          </button>
          <button
            onClick={handleBulkRevertir}
            disabled={bulkBusy || bulkRevertibles.length === 0}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-amber-300 border border-amber-500/40 hover:bg-amber-500/10 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <RotateCcw size={12} /> Revertir último {isCxc ? "cobro" : "pago"}{bulkRevertibles.length > 0 ? ` (${bulkRevertibles.length})` : ""}
          </button>
          {!isCxc && (
            <AppSelect
              dark
              compact
              aria-label="Asignar categoría a seleccionadas"
              value={bulkCategoria}
              disabled={bulkBusy}
              onChange={(e) => { setBulkCategoria(e.target.value); void handleBulkCategoria(e.target.value); }}
              wrapperClassName=""
            >
              <option value="">Asignar categoría…</option>
              {categoriasActivas.map((c) => <option key={c} value={c}>{c}</option>)}
            </AppSelect>
          )}
          <button
            onClick={() => exportXLSX(seleccionadasVisibles, "-seleccion")}
            disabled={bulkBusy}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-gray-300 border border-[#3A3A3A] hover:border-emerald-500/50 hover:text-emerald-300 rounded-lg transition-colors cursor-pointer"
          >
            <FileSpreadsheet size={13} /> Exportar selección
          </button>
          <button
            onClick={handleBulkDelete}
            disabled={bulkBusy}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors cursor-pointer"
          >
            <Trash2 size={13} /> Eliminar seleccionados
          </button>
          {bulkBusy && <span className="h-4 w-4 rounded-full border-2 border-white/20 border-t-white animate-spin" aria-label="Procesando" />}
          <button
            onClick={() => setSelected(new Set())}
            className="flex items-center gap-1 text-xs text-gray-500 hover:text-gray-300 transition-colors cursor-pointer ml-auto"
          >
            <X size={12} /> Cancelar
          </button>
        </div>
      )}

      {bulkPagoOpen && (
        <BulkPagoModal
          kind={kind}
          elegibles={bulkElegibles}
          excluidas={bulkExcluidas}
          onClose={() => { if (!bulkBusy) setBulkPagoOpen(false); }}
          onConfirm={handleBulkPago}
        />
      )}

      {/* Table */}
      {loading ? (
        <div className="bg-[#242424] border border-[#3A3A3A] rounded-xl overflow-hidden">
          <div className="flex flex-col items-center justify-center gap-4 py-28">
            <svg className="h-9 w-9 animate-spin text-[#CC2229]" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-20" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
              <path className="opacity-80" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
            </svg>
            <p className="text-sm text-gray-400 text-center max-w-xs">
              {loadingLong ? "Cargando información, esto puede tomar unos segundos…" : "Cargando…"}
            </p>
          </div>
        </div>
      ) : viewMode === "excel" ? (
        <ExcelTable
          filtered={filtered}
          kind={kind}
          onAbono={(c) => setAbonoTargetId(c.id ?? null)}
          onEdit={(c) => { setEditing(c); setShowForm(true); }}
          onDelete={handleDelete}
          onDeleteAbono={handleDeleteAbono}
          onCategoriaChange={handleCategoriaChange}
          ncYaAplicadaMap={ncYaAplicadaMap}
          onAplicarNC={handleAplicarNC}
          categorias={categoriasActivas}
          selected={seleccion}
          onToggle={toggleSelect}
          onToggleAll={toggleSelectAll}
          sort={sort}
          onSort={handleSort}
          colFilters={colFilters}
          onColFilter={handleColFilter}
          getColOptions={getColOptions}
        />
      ) : (
        <div className="bg-[#242424] border border-[#3A3A3A] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-[#1A1A1A] border-b border-[#3A3A3A]">
                  <th className="pl-4 pr-2 py-3">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      ref={(el) => { if (el) el.indeterminate = someSelected && !allSelected; }}
                      onChange={(e) => toggleSelectAll(e.target.checked)}
                      className="h-4 w-4 rounded border-[#4A4A4A] bg-[#2A2A2A] accent-[#CC2229] cursor-pointer"
                    />
                  </th>
                  {["Fecha", "Folio", contraparteLabel, "Total", "Saldo", "%", "Status", ""].map((h) => (
                    <th key={h} className="px-2 py-3 text-left text-[10px] font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#3A3A3A]">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-14 text-center text-sm text-gray-600">
                      {cuentas.length === 0
                        ? `Sin ${isCxc ? "cuentas por cobrar" : "cuentas por pagar"} registradas`
                        : "Sin resultados para el filtro actual"}
                    </td>
                  </tr>
                ) : paginatedRows.map((c, i) => (
                  <CuentaRow
                    key={c.id ?? i}
                    cuenta={c}
                    kind={kind}
                    selected={seleccion.has(c.id!)}
                    onSelect={toggleSelect}
                    onAbono={(c) => setAbonoTargetId(c.id ?? null)}
                    onEdit={(c) => { setEditing(c); setShowForm(true); }}
                    onDelete={handleDelete}
                    onEditAbono={(c, i) => setEditAbonoTarget({ cuenta: c, index: i })}
                    onDeleteAbono={handleDeleteAbono}
                    onCategoriaChange={handleCategoriaChange}
                    onAplicarNC={handleAplicarNC}
                    ncYaAplicada={ncYaAplicadaMap.get(c.id!)}
                    categorias={categoriasActivas}
                  />
                ))}
              </tbody>
            </table>
          </div>

          {/* SAP-style pagination footer */}
          {filtered.length > 0 && (
            <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-t border-[#3A3A3A] bg-[#1A1A1A] rounded-b-xl">
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-gray-500">Filas por página:</span>
                <select
                  value={pageSize}
                  onChange={(e) => { setPageSize(Number(e.target.value)); setCurrentPage(0); }}
                  className="bg-[#242424] border border-[#3A3A3A] text-gray-300 text-xs rounded-md px-2 py-1 focus:outline-none focus:border-[#CC2229]/60 cursor-pointer"
                >
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                  <option value={-1}>Todos</option>
                </select>
              </div>
              <span className="text-[11px] text-gray-500 tabular-nums">
                {pageSize === -1
                  ? `${filtered.length} registros`
                  : `${currentPage * pageSize + 1}–${Math.min((currentPage + 1) * pageSize, filtered.length)} de ${filtered.length} registros`}
              </span>
              {pageSize !== -1 && (
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setCurrentPage((p) => Math.max(0, p - 1))}
                    disabled={currentPage === 0}
                    className="p-1 rounded text-gray-400 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <ChevronLeft size={15} />
                  </button>
                  <span className="text-[11px] text-gray-400 tabular-nums px-1">
                    {currentPage + 1} / {totalPages}
                  </span>
                  <button
                    onClick={() => setCurrentPage((p) => Math.min(totalPages - 1, p + 1))}
                    disabled={currentPage >= totalPages - 1}
                    className="p-1 rounded text-gray-400 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <ChevronRight size={15} />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Reporte por rubro (CxP only) */}
      {!isCxc && rubroTotals.length > 0 && (
        <div className="bg-[#1A1A1A] border border-[#3A3A3A] rounded-xl p-4 space-y-3">
          <p className="text-[10px] font-extrabold uppercase tracking-widest text-gray-400">
            Totales por rubro — {filtered.length} facturas en vista
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2">
            {rubroTotals.map(([cat, total]) => (
              <div key={cat} className="rounded-xl bg-[#242424] border border-[#3A3A3A] px-3 py-2.5 flex flex-col gap-0.5">
                <span className="text-[10px] font-semibold text-gray-400 truncate" title={cat}>{cat}</span>
                <span className="text-sm font-bold text-white tabular-nums">
                  {currency(total)}
                </span>
              </div>
            ))}
          </div>
          <div className="flex justify-end border-t border-[#3A3A3A] pt-2">
            <span className="text-xs text-gray-400 mr-2">Total:</span>
            <span className="text-sm font-bold text-white tabular-nums">
              {currency(rubroTotals.reduce((s, [, v]) => s + v, 0))}
            </span>
          </div>
        </div>
      )}

      <FormDrawer
        open={showForm}
        kind={kind}
        clientesList={clientesList}
        categorias={categoriasActivas}
        initial={editing ?? undefined}
        onClose={() => { setShowForm(false); setEditing(null); }}
        onSave={handleSave}
        onAplicarNC={editing ? () => handleAplicarNC(editing) : undefined}
        ncYaAplicada={editing?.id ? ncYaAplicadaMap.get(editing.id) : undefined}
      />
      {/* Datalist global para CategoriaCell — referenciado por id en los inputs */}
      <datalist id="cat-cxp-datalist">
        {categoriasActivas.map((cat) => <option key={cat} value={cat} />)}
      </datalist>

      <AbonoDrawer cuenta={abonoTarget} kind={kind} onClose={() => setAbonoTargetId(null)} onSave={handleAbono} onEditAbono={handleEditAbono} onDeleteAbono={handleDeleteAbono} />
      <EditAbonoDrawer target={editAbonoTarget} kind={kind} onClose={() => setEditAbonoTarget(null)} onSave={handleEditAbono} />
      <CargaMasivaModal open={showCargaMasiva} kind={kind} existingUuids={existingUuids} onClose={() => setShowCargaMasiva(false)} onConfirm={handleCargaMasiva} />

      {/* Modal duplicado de proveedor */}
      {dupTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-gray-900">¿Es el mismo proveedor?</h3>
              <p className="text-xs text-gray-500 mt-1">
                Ya tienes registros con un nombre muy similar. Para evitar duplicados, se guardará con el nombre normalizado.
              </p>
            </div>
            <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 space-y-2 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-gray-400 shrink-0">Escribiste</span>
                <span className="font-mono text-gray-600 text-right">{dupTarget.inputName}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-gray-400 shrink-0">Se guardará como</span>
                <span className="font-mono font-semibold text-gray-900 text-right">{dupTarget.data.contraparte}</span>
              </div>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => setDupTarget(null)}
                className="flex-1 rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                onClick={confirmarDup}
                className="flex-1 rounded-xl bg-[#CC2229] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#B01E24] transition-colors cursor-pointer"
              >
                Sí, guardar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal confirmación aplicar NC */}
      {ncTarget && (() => {
        const refUpper = ncTarget.uuidRelacion?.trim().toUpperCase();
        const facturaDirecta = cuentas.find((c) => c.uuid?.trim().toUpperCase() === refUpper);
        const saldoFactura = facturaDirecta
          ? Math.max(0, Math.round((facturaDirecta.total - facturaDirecta.montoPagado) * 100) / 100)
          : 0;
        const montoFactura = Math.min(ncTarget.total, saldoFactura);
        const anticipoRef = facturaDirecta?.uuidRelacion?.trim().toUpperCase();
        const anticipo = anticipoRef ? cuentas.find((c) => c.uuid?.trim().toUpperCase() === anticipoRef) : null;
        const saldoAnticipo = anticipo
          ? Math.max(0, Math.round((anticipo.total - anticipo.montoPagado) * 100) / 100)
          : 0;
        const montoAnticipo = anticipo ? Math.min(montoFactura, saldoAnticipo) : 0;
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-5">
              <div>
                <h3 className="text-base font-semibold text-gray-900">Aplicar nota de crédito</h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Esto registrará abonos automáticos en las facturas relacionadas.
                </p>
              </div>

              {/* NC */}
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 space-y-1">
                <p className="text-[11px] font-medium text-amber-700 uppercase tracking-wide">Nota de crédito</p>
                <p className="text-sm font-semibold text-gray-900">{ncTarget.contraparte}</p>
                <p className="text-xs text-gray-500">{ncTarget.folio || ncTarget.uuid?.slice(0, 16) || "—"}</p>
                <p className="text-sm font-bold text-amber-700">{currency(ncTarget.total)}</p>
              </div>

              {/* Factura directa */}
              {facturaDirecta ? (
                <div className="rounded-xl border border-gray-200 p-3 space-y-1">
                  <p className="text-[11px] font-medium text-gray-500 uppercase tracking-wide">Se abonará a factura</p>
                  <p className="text-sm font-semibold text-gray-900">{facturaDirecta.folio || "—"}</p>
                  <div className="flex items-center justify-between text-xs text-gray-500">
                    <span>Saldo actual</span>
                    <span className="font-medium text-gray-700">{currency(saldoFactura)}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-emerald-700 font-medium">Abono a aplicar</span>
                    <span className="font-bold text-emerald-700">{currency(montoFactura)}</span>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3">
                  <p className="text-xs text-red-600">No se encontró la factura con UUID: {ncTarget.uuidRelacion?.slice(0, 20)}…</p>
                </div>
              )}

              {/* Anticipo si aplica */}
              {anticipo && montoAnticipo > 0 && (
                <div className="rounded-xl border border-blue-100 bg-blue-50 p-3 space-y-1">
                  <p className="text-[11px] font-medium text-blue-600 uppercase tracking-wide">También se propagará al anticipo</p>
                  <p className="text-sm font-semibold text-gray-900">{anticipo.folio || "—"}</p>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-blue-700 font-medium">Abono a aplicar</span>
                    <span className="font-bold text-blue-700">{currency(montoAnticipo)}</span>
                  </div>
                </div>
              )}

              <div className="flex gap-3 pt-1">
                <button
                  onClick={() => setNcTarget(null)}
                  disabled={ncApplying}
                  className="flex-1 rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 transition-colors disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  onClick={confirmarAplicarNC}
                  disabled={ncApplying || !facturaDirecta || montoFactura === 0}
                  className="flex-1 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-amber-600 transition-colors disabled:opacity-40"
                >
                  {ncApplying ? "Aplicando…" : "Confirmar"}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
