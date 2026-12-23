"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle, CalendarDays, ChevronDown, ChevronLeft, ChevronRight,
  Clock, Copy, ExternalLink, FileSpreadsheet, MapPin, Package, Phone, Plus, Search, Truck, X,
} from "lucide-react";
import AppSelect from "@/components/AppSelect";
import ModuleLoading from "@/components/ModuleLoading";
import PlantaRequired from "@/components/PlantaRequired";
import { upsertDocument, getCollectionDocs, COLLECTIONS, orderBy, limit, where, nextFolioProgramacion, type SolicitudAutorizacion } from "@/lib/db";
import { withPlantaTag, getStoredSession, getActivePlanta, getCapturePlanta } from "@/lib/auth";
import { todayCST, localISODate } from "@/lib/dateUtils";
import { normalizeTdBom } from "@/lib/sgp";
import { useCollection } from "@/lib/useCollection";
import { tiposCliente, type Cliente, type TipoCliente } from "@/lib/crmClientes";
import { matchesQuery } from "@/lib/search";
import { notificarAutorizadores } from "@/lib/notificaciones";
import type { Operador } from "@/lib/operadores";
import { calcTotalesProgramacion, m3SolicitadosDe } from "@/lib/programacionTotales";

// ─── Types ────────────────────────────────────────────────────────────────────

interface FaseEntry {
  fase: string;
  fecha: string;
  nota?: string;
  usuario?: string;
}

interface Programacion {
  id?: string;
  dia: string;
  vendedor: string;
  diaHoraPedido: string;
  cliente: string;
  telefono: string;
  direccion: string;
  hora: string;
  m3Totales: number | null;
  m3Solicitados?: number | null;
  m3Bomba?: number | null;
  m3Acelerante?: number | null;
  extras: string;
  tdBom: string;
  operadorBomba?: string;
  resistencia: string;
  color: string;
  paraUso: string;
  precioM3: number | null;
  precioM3Bomba: number | null;
  factorBomba: number | null;
  aplicarFactorBomba: boolean;
  ltoAcelr: number | null;
  kiloFibra: number | null;
  m3Imper: number | null;
  aditivo: string;
  tuberiaExtra: number | null;
  permisosOC: number | null;
  m3Vacios: number | null;
  precioM3Vacios?: number | null;
  precioM3Vacio?: number | null;
  totalXM3: number | null;
  total: number | null;
  recibo: string;
  credito: string;
  fact: string;
  pagado: string;
  montoPagado: number | null;
  metodoPago: string;
  fechaPago: string;
  muestras: string;
  hsr: string;
  tiempoExtraDescarga: string;
  tiempoExtraCosto?: number | null;
  choferes: unknown[];
  notas?: string;
  nombreObra?: string;
  planta?: string;
  folio?: string;
  notasAcceso?: string;
  historial?: FaseEntry[];
  fase?: string;
  vehiculoSamsaraId?: string;
  exhibiciones?: "1" | "2";
  montoPago2?: number | null;
  fechaPago2?: string;
  metodoPago2?: string;
  sgpSerie?: string;
  sgpNumero?: string;
  vendedorEmail?: string;
}

interface NuevoClienteForm {
  razonSocial: string;
  rfc: string;
  contacto: string;
  telefono: string;
  tipoCliente: TipoCliente;
  vendedorAsignado: string;
}

interface Obra {
  id: string;
  cliente: string;
  nombre: string;
  direccion: string;
}

type VForm = {
  dia: string;
  horaEntrega: string;
  diaHoraPedido: string;
  cliente: string;
  telefono: string;
  obraNombre: string;
  direccion: string;
  m3Totales: string;
  m3Bomba: string;
  m3Acelerante: string;
  m3Vacios: string;
  precioM3Vacios: string;
  paraUso: string;
  resistencia: string;
  extras: string;
  tdBom: string;
  operadorBomba: string;
  precioM3: string;
  precioM3Bomba: string;
  ltoAcelr: string;
  kiloFibra: string;
  m3Imper: string;
  tuberiaExtra: string;
  permisosOC: string;
  tiempoExtraCosto: string;
  planta: "Allende" | "Pesquería";
};

function emptyForm(dia: string): VForm {
  return {
    dia, horaEntrega: "", diaHoraPedido: nowLocalISO(), cliente: "", telefono: "",
    obraNombre: "", direccion: "",
    m3Totales: "", m3Bomba: "", m3Acelerante: "", m3Vacios: "", precioM3Vacios: "", paraUso: "", resistencia: "", extras: "", tdBom: "",
    operadorBomba: "", precioM3: "", precioM3Bomba: "", ltoAcelr: "",
    kiloFibra: "", m3Imper: "", tuberiaExtra: "", permisosOC: "", tiempoExtraCosto: "",
    planta: getCapturePlanta(),
  };
}

function strNum(v: number | null | undefined): string {
  return v != null && Number.isFinite(v) ? String(v) : "";
}

function formFromProg(p: Programacion): VForm {
  return {
    dia: p.dia,
    horaEntrega: p.hora ?? "",
    diaHoraPedido: p.diaHoraPedido ?? "",
    cliente: p.cliente,
    telefono: p.telefono,
    obraNombre: p.nombreObra ?? "",
    direccion: p.direccion,
    m3Totales: strNum(m3SolicitadosDe(p)),
    m3Bomba: strNum(p.m3Bomba),
    m3Acelerante: strNum(p.m3Acelerante),
    m3Vacios: p.m3Vacios != null ? String(p.m3Vacios) : "",
    precioM3Vacios: strNum(p.precioM3Vacios ?? p.precioM3Vacio),
    paraUso: p.paraUso ?? "",
    resistencia: p.resistencia ?? "",
    extras: p.extras ?? "",
    tdBom: p.tdBom ?? "",
    operadorBomba: p.operadorBomba ?? "",
    ltoAcelr: strNum(p.ltoAcelr),
    precioM3: p.precioM3 != null ? String(p.precioM3) : "",
    precioM3Bomba: p.precioM3Bomba != null ? String(p.precioM3Bomba) : "",
    kiloFibra: p.kiloFibra != null ? String(p.kiloFibra) : "",
    m3Imper: p.m3Imper != null ? String(p.m3Imper) : "",
    tuberiaExtra: p.tuberiaExtra != null ? String(p.tuberiaExtra) : "",
    permisosOC: p.permisosOC != null ? String(p.permisosOC) : "",
    tiempoExtraCosto: strNum(p.tiempoExtraCosto ?? (p.tiempoExtraDescarga ? parseFloat(p.tiempoExtraDescarga) : null)),
    planta: (p.planta === "Pesquería" || p.planta === "Allende")
      ? (p.planta as "Allende" | "Pesquería")
      : getCapturePlanta(),
  };
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const todayISO = todayCST;
function nowLocalISO(): string {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
function isUrl(v: string | undefined | null) { return (v ?? "").startsWith("http://") || (v ?? "").startsWith("https://"); }

function extractCoordsFromUrl(url: string): { lat: number; lng: number } | null {
  const atMatch = url.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (atMatch) return { lat: parseFloat(atMatch[1]), lng: parseFloat(atMatch[2]) };
  const qMatch = url.match(/[?&]q=(-?\d+\.\d+),\+?(-?\d+\.\d+)/);
  if (qMatch) return { lat: parseFloat(qMatch[1]), lng: parseFloat(qMatch[2]) };
  const searchMatch = url.match(/\/maps\/search\/(-?\d+\.\d+),\+?(-?\d+\.\d+)/);
  if (searchMatch) return { lat: parseFloat(searchMatch[1]), lng: parseFloat(searchMatch[2]) };
  return null;
}


function addDays(iso: string, d: number) {
  const dt = new Date(iso + "T12:00:00"); dt.setDate(dt.getDate() + d); return localISODate(dt);
}

function fmtDia(iso: string) {
  return new Date(iso + "T12:00:00").toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long" });
}

function fmtHoraPedido(dt: string) {
  if (!dt || dt === "N/A") return "—";
  try { return new Date(dt).toLocaleString("es-MX", { dateStyle: "short", timeStyle: "short" }); } catch { return dt; }
}

// ─── Drawer ───────────────────────────────────────────────────────────────────

function PedidoDrawer({
  open, prog, clientesList, obrasData, rawClientes, operadoresList, vendedorNombre, onClose, onSave, onSaveCliente, onSaveObra,
}: {
  open: boolean;
  prog: Programacion | null;
  operadoresList: { id: string; nombre: string }[];
  clientesList: string[];
  obrasData: Obra[];
  rawClientes: Cliente[];
  vendedorNombre: string;
  onClose: () => void;
  onSave: (data: VForm, id?: string) => Promise<void>;
  onSaveCliente?: (f: NuevoClienteForm) => Promise<string | null>;
  onSaveObra?: (cliente: string, nombre: string, direccion: string) => void;
}) {
  const [form, setForm] = useState<VForm>(emptyForm(todayISO()));
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [nuevoOpen, setNuevoOpen] = useState(false);
  const [nuevoForm, setNuevoForm] = useState<NuevoClienteForm>({
    razonSocial: "", rfc: "", contacto: "", telefono: "", tipoCliente: "Constructora", vendedorAsignado: "",
  });
  const [nuevoSaving, setNuevoSaving] = useState(false);
  const [nuevoError, setNuevoError] = useState("");
  const [nuevoEnviado, setNuevoEnviado] = useState(false);
  const [resolvedCoords, setResolvedCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [resolvingUrl, setResolvingUrl] = useState(false);

  // Cliente combobox state
  const [clienteOpen, setClienteOpen]   = useState(false);
  const [clienteQuery, setClienteQuery] = useState("");
  const clienteRef     = useRef<HTMLDivElement>(null);
  const clienteTrigRef = useRef<HTMLButtonElement>(null);
  const [dropRect, setDropRect] = useState<{ top: number; left: number; width: number } | null>(null);

  // Recalcular posición del dropdown al abrirse o hacer scroll
  useEffect(() => {
    if (!clienteOpen || !clienteTrigRef.current) return;
    const update = () => {
      const r = clienteTrigRef.current!.getBoundingClientRect();
      setDropRect({ top: r.bottom + 4, left: r.left, width: r.width });
    };
    update();
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    return () => { window.removeEventListener("scroll", update, true); window.removeEventListener("resize", update); };
  }, [clienteOpen]);

  // Click-outside cierra el combobox de clientes
  useEffect(() => {
    if (!clienteOpen) return;
    function handle(e: MouseEvent) {
      if (clienteRef.current && !clienteRef.current.contains(e.target as Node)) setClienteOpen(false);
    }
    document.addEventListener("mousedown", handle);
    return () => document.removeEventListener("mousedown", handle);
  }, [clienteOpen]);

  const clientesFiltrados = useMemo(() => {
    const q = clienteQuery.trim().toUpperCase().replace(/\s+/g, " ");
    if (!q) return clientesList;
    return clientesList.filter((c) => c.includes(q));
  }, [clientesList, clienteQuery]);

  // Obra selector state
  const [obraOpen, setObraOpen] = useState(false);
  const [obraQuery, setObraQuery] = useState("");
  const [obraNewOpen, setObraNewOpen] = useState(false);
  const [obraNewNombre, setObraNewNombre] = useState("");
  const [obraNewDireccion, setObraNewDireccion] = useState("");
  const obraContainerRef = useRef<HTMLDivElement>(null);

  const obrasSugeridas = useMemo(() => {
    if (!form.cliente) return [];
    // Normaliza quitando el alias después de "//" para que "MARIO CAVAZOS // AUTOLINEAS 3M"
    // coincida con "MARIO CAVAZOS" y viceversa.
    const normCl = (s: string) => s.split("//")[0].trim().toUpperCase().replace(/\s+/g, " ");
    const clienteNorm = normCl(form.cliente);
    // Busca el registro del cliente para obtener razonSocial y nombreComercial, ya que
    // clientesList puede mostrar nombreComercial ("LAUN") mientras las obras tienen razonSocial ("LAUN TECHNOLOGY DE MEXICO")
    const clienteReg = rawClientes.find((c) => {
      const rs = normCl(c.razonSocial ?? "");
      const nc = normCl(c.nombreComercial ?? "");
      return rs === clienteNorm || nc === clienteNorm;
    });
    const aliases = new Set<string>([clienteNorm]);
    if (clienteReg) {
      aliases.add(normCl(clienteReg.razonSocial ?? ""));
      aliases.add(normCl(clienteReg.nombreComercial ?? ""));
    }
    aliases.delete("");
    return obrasData
      .filter((o) => aliases.has(normCl(o.cliente)))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  }, [obrasData, form.cliente, rawClientes]);

  const creditoAlerta = useMemo(() => {
    if (!form.cliente) return null;
    const norm = form.cliente.trim().toUpperCase().replace(/\s+/g, " ");
    const cl = rawClientes.find(
      (c) => c.razonSocial.trim().toUpperCase().replace(/\s+/g, " ") === norm,
    );
    if (!cl) return null;
    if (cl.limiteCredito > 0 && cl.saldoPendiente > cl.limiteCredito) {
      return {
        tipo: "excedido" as const,
        msg: `Límite de crédito excedido · Saldo $${cl.saldoPendiente.toLocaleString("es-MX")} / Límite $${cl.limiteCredito.toLocaleString("es-MX")}`,
      };
    }
    if (cl.diasCredito > 0 && cl.ultimaCompra && cl.ultimaCompra !== "—") {
      const venc = new Date(cl.ultimaCompra + "T12:00:00");
      venc.setDate(venc.getDate() + cl.diasCredito);
      if (venc < new Date()) {
        return {
          tipo: "vencido" as const,
          msg: `Crédito ${cl.diasCredito} días · Vencido desde ${venc.toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" })}`,
        };
      }
    }
    return null;
  }, [form.cliente, rawClientes]);

  const obrasFiltradas = useMemo(() => {
    if (!obraQuery.trim()) return obrasSugeridas;
    const q = obraQuery.toLowerCase();
    return obrasSugeridas.filter((o) => o.nombre.toLowerCase().includes(q));
  }, [obrasSugeridas, obraQuery]);

  // Click-outside cierra el selector de obras
  useEffect(() => {
    function handle(e: MouseEvent) {
      if (obraContainerRef.current && !obraContainerRef.current.contains(e.target as Node)) {
        setObraOpen(false);
        setObraNewOpen(false);
      }
    }
    document.addEventListener("mousedown", handle);
    return () => document.removeEventListener("mousedown", handle);
  }, []);

  useEffect(() => {
    if (open) {
      setForm(prog ? formFromProg(prog) : emptyForm(todayISO()));
      setNuevoOpen(false);
      setResolvedCoords(null);
      setObraOpen(false);
      setObraQuery("");
      setObraNewOpen(false);
      setObraNewNombre("");
      setObraNewDireccion("");
    }
  }, [open, prog]);

  useEffect(() => {
    const url = form.direccion;
    if (!isUrl(url) || extractCoordsFromUrl(url)) {
      setResolvedCoords(null);
      setResolvingUrl(false);
      return;
    }
    setResolvingUrl(true);
    let cancelled = false;
    const timer = setTimeout(() => {
      fetch(`/api/maps/resolve?url=${encodeURIComponent(url)}`)
        .then((r) => r.json())
        .then((data) => { if (!cancelled) setResolvedCoords(data.coords ?? null); })
        .catch(() => { if (!cancelled) setResolvedCoords(null); })
        .finally(() => { if (!cancelled) setResolvingUrl(false); });
    }, 600);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [form.direccion]);

  function set(k: keyof VForm, v: string) { setForm((f) => ({ ...f, [k]: v })); }

  async function handleSave() {
    const missing: string[] = [];
    if (!form.cliente.trim()) missing.push("Cliente");
    if (!form.telefono.trim()) missing.push("Teléfono");
    if (!form.m3Totales) missing.push("M³ solicitados");
    if (!form.horaEntrega) missing.push("Hora de entrega");
    if (!form.tdBom) missing.push("T / D / BOM");
    if (missing.length > 0) {
      window.dispatchEvent(new CustomEvent("duro:toast", { detail: { type: "error", title: "Campos requeridos", message: missing.join(" · ") } }));
      return;
    }
    const m3Sol = parseFloat(form.m3Totales) || 0;
    const excede = ([["m3Bomba", "M³ con bomba"], ["m3Acelerante", "M³ con acelerante"]] as const)
      .filter(([k]) => form[k] !== "" && parseFloat(form[k]) > m3Sol)
      .map(([, label]) => label);
    if (excede.length > 0) {
      window.dispatchEvent(new CustomEvent("duro:toast", { detail: { type: "error", title: "Revisa los m³", message: `${excede.join(" y ")} no puede ser mayor a los ${m3Sol} m³ solicitados.` } }));
      return;
    }
    setSaving(true);
    try {
      await onSave(form, prog?.id);
      onClose();
    } catch (err) {
      if ((err as { code?: string }).code !== "PLANTA_REQUERIDA") {
        window.dispatchEvent(new CustomEvent("duro:toast", { detail: { type: "error", title: "Error", message: "No se pudo guardar." } }));
      }
    } finally { setSaving(false); }
  }

  function setNuevo<K extends keyof NuevoClienteForm>(k: K, v: NuevoClienteForm[K]) {
    setNuevoForm((f) => ({ ...f, [k]: v }));
  }

  async function handleSaveNuevo() {
    if (!nuevoForm.razonSocial.trim() || !nuevoForm.contacto.trim()) {
      setNuevoError("Razón social y contacto son obligatorios.");
      return;
    }
    if (!onSaveCliente) return;
    setNuevoSaving(true);
    setNuevoError("");
    try {
      const result = await onSaveCliente(nuevoForm);
      if (result) {
        setForm((f) => ({ ...f, cliente: result, telefono: nuevoForm.telefono }));
        setNuevoOpen(false);
      } else {
        setNuevoEnviado(true);
      }
    } catch (err) {
      setNuevoError(err instanceof Error ? err.message : "No se pudo enviar la solicitud.");
    } finally {
      setNuevoSaving(false);
    }
  }

  if (!open) return null;

  const inp = "w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#CC2229]/30 focus:border-[#CC2229]";
  const lbl = "block text-sm text-gray-600 mb-1 font-medium";

  return (
    <div className="fixed inset-0 z-[100] flex">
      <button className="absolute inset-0 bg-black/50 backdrop-blur-sm" />
      <div className="relative ml-auto flex h-full w-full max-w-md flex-col bg-white border-l border-gray-200 shadow-2xl overflow-hidden" style={{ colorScheme: 'light' }}>

        <div className="flex items-center gap-3 border-b border-gray-100 px-6 py-4 shrink-0">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
            <CalendarDays size={18} />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-gray-900">{prog ? "Editar pedido" : "Nuevo pedido"}</h2>
            <p className="text-xs text-gray-400 mt-0.5">Vendedor: <span className="font-medium text-gray-600">{vendedorNombre}</span></p>
          </div>
          <button onClick={onClose} className="ml-auto rounded-xl p-2 text-gray-400 hover:bg-gray-100 cursor-pointer"><X size={16} /></button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">

          {/* Fecha y hora del pedido */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={lbl}>Día de entrega <span className="text-[#CC2229]">*</span></label>
              <input type="date" value={form.dia} onChange={(e) => set("dia", e.target.value)} className={inp} />
            </div>
            <div>
              <label className={lbl}>Hora de entrega <span className="text-[#CC2229]">*</span> <span className="text-gray-400 font-normal normal-case tracking-normal">(24 hrs)</span></label>
              <input type="time" lang="es" value={form.horaEntrega} onChange={(e) => set("horaEntrega", e.target.value)} className={inp} />
            </div>
          </div>

          {/* Día y hora de registro — bloqueado */}
          <div>
            <label className={lbl}>Día y hora de registro de pedido</label>
            <div className={`${inp} bg-gray-50 text-gray-500 cursor-default select-none`}>
              {form.diaHoraPedido
                ? new Date(form.diaHoraPedido).toLocaleString("es-MX", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
                : <span className="text-gray-400">—</span>}
            </div>
          </div>

          {/* Planta */}
          <div>
            <label className={lbl}>Planta <span className="text-[#CC2229]">*</span></label>
            <div className="grid grid-cols-2 gap-2 mt-0.5">
              {(["Allende", "Pesquería"] as const).map((p) => {
                const sel = form.planta === p;
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => set("planta", p)}
                    className={`flex items-center justify-center gap-2 rounded-lg border-2 py-2.5 text-sm font-semibold transition-all ${
                      sel
                        ? "border-[#CC2229] bg-[#CC2229]/5 text-[#CC2229]"
                        : "border-gray-200 bg-white text-gray-500 hover:border-gray-300 hover:text-gray-700"
                    }`}
                  >
                    <span className={`h-2.5 w-2.5 rounded-full ${sel ? "bg-[#CC2229]" : "bg-gray-300"}`} />
                    {p}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Cliente — combobox buscable */}
          <div ref={clienteRef}>
            <div className="flex items-center justify-between mb-1">
              <label className={lbl} style={{ marginBottom: 0 }}>
                Cliente <span className="text-[#CC2229]">*</span>
              </label>
              {!nuevoOpen && (
                <button
                  type="button"
                  onClick={() => { setNuevoOpen(true); setNuevoEnviado(false); setNuevoError(""); }}
                  className="text-[11px] font-semibold text-[#CC2229] hover:text-[#B01E24] cursor-pointer transition-colors shrink-0"
                >
                  + Nuevo cliente
                </button>
              )}
              {nuevoOpen && !nuevoEnviado && (
                <button
                  type="button"
                  onClick={() => setNuevoOpen(false)}
                  className="text-[11px] font-medium text-gray-400 hover:text-gray-600 cursor-pointer transition-colors shrink-0"
                >
                  Cancelar
                </button>
              )}
            </div>

            {/* Formulario inline nuevo cliente */}
            {nuevoOpen && !nuevoEnviado && (
              <div className="rounded-xl border border-[#CC2229]/30 bg-red-50/40 p-3 space-y-2 mb-2">
                {nuevoError && (
                  <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-600">{nuevoError}</p>
                )}
                <input
                  autoFocus
                  value={nuevoForm.razonSocial}
                  onChange={(e) => setNuevo("razonSocial", e.target.value)}
                  placeholder="Razón social *"
                  className="w-full text-sm px-3 py-2 rounded-lg border border-gray-200 bg-white focus:outline-none focus:border-[#CC2229]/60 focus:ring-1 focus:ring-[#CC2229]/20"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    value={nuevoForm.rfc}
                    onChange={(e) => setNuevo("rfc", e.target.value.toUpperCase())}
                    placeholder="RFC (opcional)"
                    className="w-full text-sm px-3 py-2 rounded-lg border border-gray-200 bg-white focus:outline-none focus:border-[#CC2229]/60 focus:ring-1 focus:ring-[#CC2229]/20 uppercase"
                  />
                  <AppSelect value={nuevoForm.tipoCliente} onChange={(e) => setNuevo("tipoCliente", e.target.value as TipoCliente)} className="text-sm px-3 py-2 rounded-lg border border-gray-200 bg-white focus:outline-none">
                    {tiposCliente.map((t) => <option key={t}>{t}</option>)}
                  </AppSelect>
                </div>
                <input
                  value={nuevoForm.contacto}
                  onChange={(e) => setNuevo("contacto", e.target.value)}
                  placeholder="Contacto principal *"
                  className="w-full text-sm px-3 py-2 rounded-lg border border-gray-200 bg-white focus:outline-none focus:border-[#CC2229]/60 focus:ring-1 focus:ring-[#CC2229]/20"
                />
                <input
                  type="tel"
                  inputMode="numeric"
                  value={nuevoForm.telefono}
                  onChange={(e) => setNuevo("telefono", e.target.value.replace(/\D/g, "").slice(0, 10))}
                  placeholder="Teléfono"
                  maxLength={10}
                  className="w-full text-sm px-3 py-2 rounded-lg border border-gray-200 bg-white focus:outline-none focus:border-[#CC2229]/60 focus:ring-1 focus:ring-[#CC2229]/20"
                />
                <button
                  type="button"
                  disabled={nuevoSaving || !nuevoForm.razonSocial.trim() || !nuevoForm.contacto.trim()}
                  onClick={handleSaveNuevo}
                  className="w-full text-sm py-2 rounded-lg bg-[#CC2229] text-white hover:bg-[#B01E24] disabled:opacity-50 cursor-pointer transition-colors font-medium"
                >
                  {nuevoSaving ? "Enviando solicitud…" : "Solicitar registro"}
                </button>
              </div>
            )}

            {/* Confirmación enviada */}
            {nuevoOpen && nuevoEnviado && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 mb-2 text-xs text-amber-700 space-y-1">
                <p className="font-semibold">Solicitud enviada</p>
                <p>Pendiente de autorización. Una vez aprobada, el cliente quedará disponible.</p>
                <button type="button" onClick={() => { setNuevoOpen(false); setNuevoEnviado(false); }} className="text-[11px] underline text-amber-600 cursor-pointer">Cerrar</button>
              </div>
            )}

            <button
              ref={clienteTrigRef}
              type="button"
              onClick={() => { setClienteOpen((o) => !o); setClienteQuery(""); }}
              className={`w-full flex items-center justify-between gap-2 text-left rounded-xl border border-gray-200 px-3 py-2.5 text-sm bg-white focus:outline-none cursor-pointer transition-colors hover:border-gray-300 ${
                !form.cliente ? "text-gray-400" : "text-gray-900"
              }`}
            >
              <span className="truncate">{form.cliente || "Seleccionar cliente…"}</span>
              <ChevronDown size={14} className={`shrink-0 text-gray-400 transition-transform ${clienteOpen ? "rotate-180" : ""}`} />
            </button>

            {/* Dropdown — fixed para no verse cortado por overflow-y-auto */}
            {clienteOpen && dropRect && (
              <div
                style={{ position: "fixed", top: dropRect.top, left: dropRect.left, width: dropRect.width, zIndex: 9999 }}
                className="bg-white border border-gray-200 rounded-xl shadow-xl overflow-hidden"
              >
                <div className="flex items-center gap-2 px-3 py-2 border-b border-gray-100">
                  <Search size={13} className="text-gray-400 shrink-0" />
                  <input
                    autoFocus
                    value={clienteQuery}
                    onChange={(e) => setClienteQuery(e.target.value)}
                    placeholder="Buscar cliente…"
                    className="flex-1 text-sm text-gray-900 placeholder-gray-400 bg-transparent"
                    style={{ outline: "none", boxShadow: "none", border: "none" }}
                  />
                  {clienteQuery && (
                    <button type="button" onClick={() => setClienteQuery("")} className="text-gray-400 hover:text-gray-600 cursor-pointer">
                      <X size={12} />
                    </button>
                  )}
                </div>
                <ul className="max-h-52 overflow-y-auto overscroll-contain">
                  {clientesFiltrados.length === 0 && (
                    <li className="px-3 py-3 text-xs text-gray-500 text-center">Sin resultados</li>
                  )}
                  {clientesFiltrados.map((c) => (
                    <li key={c}>
                      <button
                        type="button"
                        onClick={() => {
                          const norm = c.trim().toUpperCase().replace(/\s+/g, " ");
                          const cl = rawClientes.find((r) => r.razonSocial?.trim().toUpperCase().replace(/\s+/g, " ") === norm || r.nombreComercial?.trim().toUpperCase().replace(/\s+/g, " ") === norm);
                          const tel = cl?.telefono?.replace(/\D/g, "").slice(0, 10) ?? "";
                          setForm((f) => ({
                            ...f, cliente: norm,
                            obraNombre: norm !== f.cliente ? "" : f.obraNombre,
                            direccion: norm !== f.cliente ? "" : f.direccion,
                            telefono: norm !== f.cliente && tel ? tel : f.telefono,
                          }));
                          setClienteOpen(false);
                          setClienteQuery("");
                        }}
                        className={`w-full text-left px-3 py-2 text-sm transition-colors cursor-pointer ${
                          form.cliente === c
                            ? "bg-[#CC2229]/8 text-[#CC2229] font-medium"
                            : "text-gray-800 hover:bg-gray-50"
                        }`}
                      >
                        {c}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
          {creditoAlerta && (
            <div className={`flex items-start gap-2 rounded-xl px-3.5 py-2.5 border ${
              creditoAlerta.tipo === "excedido"
                ? "bg-red-50 border-red-200 text-red-700"
                : "bg-amber-50 border-amber-200 text-amber-700"
            }`}>
              <AlertTriangle size={14} className="shrink-0 mt-0.5" />
              <span className="text-xs font-medium">{creditoAlerta.msg}</span>
            </div>
          )}

          {/* Nombre de la obra — selector con dropdown */}
          <div ref={obraContainerRef} className="relative">
            <div className="flex items-center justify-between mb-1">
              <label className={lbl} style={{ marginBottom: 0 }}>
                Nombre de la obra <span className="text-[#CC2229]">*</span>
                {obrasSugeridas.length > 0 && !obraNewOpen && (
                  <span className="ml-2 text-[10px] font-normal normal-case tracking-normal text-blue-400">
                    {obrasSugeridas.length} guardada{obrasSugeridas.length !== 1 ? "s" : ""}
                  </span>
                )}
              </label>
              {form.cliente && !obraNewOpen && (
                <button
                  type="button"
                  onClick={() => { setObraNewOpen(true); setObraOpen(false); setObraNewNombre(""); setObraNewDireccion(""); }}
                  className="text-[11px] font-semibold text-[#CC2229] hover:text-[#B01E24] cursor-pointer transition-colors shrink-0"
                >
                  + Nueva obra
                </button>
              )}
              {obraNewOpen && (
                <button
                  type="button"
                  onClick={() => { setObraNewOpen(false); setObraQuery(""); }}
                  className="text-[11px] font-medium text-gray-400 hover:text-gray-600 cursor-pointer transition-colors shrink-0"
                >
                  Cancelar
                </button>
              )}
            </div>

            {/* Formulario nueva obra — en flujo normal, siempre visible cuando obraNewOpen */}
            {obraNewOpen && (
              <div className="rounded-xl border border-[#CC2229]/30 bg-red-50/40 p-3 space-y-2">
                <input
                  autoFocus
                  value={obraNewNombre}
                  onChange={(e) => setObraNewNombre(e.target.value)}
                  placeholder="Nombre de la obra *"
                  className="w-full text-sm px-3 py-2 rounded-lg border border-gray-200 bg-white focus:outline-none focus:border-[#CC2229]/60 focus:ring-1 focus:ring-[#CC2229]/20"
                />
                <input
                  value={obraNewDireccion}
                  onChange={(e) => setObraNewDireccion(e.target.value)}
                  placeholder="Dirección o link de Maps (opcional)"
                  className="w-full text-sm px-3 py-2 rounded-lg border border-gray-200 bg-white focus:outline-none focus:border-[#CC2229]/60 focus:ring-1 focus:ring-[#CC2229]/20"
                />
                <button
                  type="button"
                  disabled={!obraNewNombre.trim()}
                  onClick={() => {
                    if (!obraNewNombre.trim()) return;
                    const nombre = obraNewNombre.trim().toUpperCase().replace(/\s+/g, " ");
                    const direccion = obraNewDireccion.trim();
                    set("obraNombre", nombre);
                    if (direccion) { set("direccion", direccion); setCopied(false); }
                    onSaveObra?.(form.cliente, nombre, direccion);
                    setObraNewOpen(false);
                    setObraQuery("");
                  }}
                  className="w-full text-sm py-2 rounded-lg bg-[#CC2229] text-white hover:bg-[#B01E24] disabled:opacity-50 cursor-pointer transition-colors font-medium"
                >
                  Guardar obra
                </button>
              </div>
            )}

            {/* Trigger selector — oculto cuando está el formulario nueva obra */}
            {!obraNewOpen && (
              <div
                role="button"
                tabIndex={form.cliente ? 0 : -1}
                onClick={() => { if (form.cliente) setObraOpen((v) => !v); }}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (form.cliente) setObraOpen((v) => !v); } }}
                className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-sm cursor-pointer select-none transition-colors ${
                  obraOpen ? "border-[#CC2229]/60 ring-1 ring-[#CC2229]/20" : "border-gray-200 hover:border-gray-300"
                } ${!form.cliente ? "opacity-50 cursor-not-allowed bg-gray-50" : "bg-white"}`}
              >
                <span className={`flex-1 truncate ${form.obraNombre ? "text-gray-900 font-medium" : "text-gray-400"}`}>
                  {form.obraNombre || (form.cliente ? "Seleccionar obra…" : "Selecciona un cliente primero")}
                </span>
                {form.obraNombre && (
                  <button
                    type="button"
                    onMouseDown={(e) => { e.stopPropagation(); set("obraNombre", ""); setObraQuery(""); }}
                    className="p-0.5 text-gray-300 hover:text-gray-500 transition-colors cursor-pointer"
                  >
                    <X size={11} />
                  </button>
                )}
                <ChevronDown size={13} className={`text-gray-400 shrink-0 transition-transform duration-150 ${obraOpen ? "rotate-180" : ""}`} />
              </div>
            )}

            {/* Dropdown */}
            {obraOpen && !obraNewOpen && (
              <div className="absolute z-[300] mt-1 w-full rounded-xl border border-gray-200 bg-white overflow-hidden"
                style={{ boxShadow: "0 8px 24px rgba(0,0,0,0.10), 0 2px 6px rgba(0,0,0,0.06)" }}>

                {/* Búsqueda */}
                {obrasSugeridas.length > 0 && (
                  <div className="p-2 border-b border-gray-100">
                    <input
                      autoFocus
                      value={obraQuery}
                      onChange={(e) => setObraQuery(e.target.value)}
                      placeholder="Buscar obra…"
                      className="w-full text-sm px-3 py-1.5 rounded-lg border border-gray-200 focus:outline-none focus:border-[#CC2229]/60 focus:ring-1 focus:ring-[#CC2229]/20"
                    />
                  </div>
                )}

                {/* Lista de obras */}
                <ul className="max-h-52 overflow-y-auto py-1">
                  {obrasFiltradas.length === 0 && (
                    <li className="px-4 py-3 text-sm text-gray-400 text-center">
                      {obrasSugeridas.length === 0 ? "Sin obras registradas para este cliente" : "Sin resultados"}
                    </li>
                  )}
                  {obrasFiltradas.map((o) => (
                    <li key={o.id}>
                      <button
                        type="button"
                        onMouseDown={() => {
                          set("obraNombre", o.nombre);
                          if (o.direccion) { set("direccion", o.direccion); setCopied(false); }
                          setObraOpen(false);
                          setObraQuery("");
                        }}
                        className={`w-full text-left px-3.5 py-2.5 hover:bg-gray-50 transition-colors cursor-pointer ${form.obraNombre === o.nombre ? "bg-gray-50" : ""}`}
                      >
                        <div className="text-sm font-medium text-gray-800">{o.nombre}</div>
                        {o.direccion && (
                          <div className="text-xs text-gray-400 truncate mt-0.5">
                            {isUrl(o.direccion) ? "Ubicación en Maps guardada" : o.direccion}
                          </div>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Teléfono */}
          <div>
            <label className={lbl}>Teléfono <span className="text-[#CC2229]">*</span></label>
            <input type="tel" inputMode="numeric" value={form.telefono} onChange={(e) => set("telefono", e.target.value.replace(/\D/g, "").slice(0, 10))} placeholder="8100000000" className={inp} maxLength={10} />
          </div>

          {/* Dirección / Maps */}
          <div>
            <label className={lbl}>Dirección o link de Maps</label>
            <input
              value={form.direccion}
              onChange={(e) => { set("direccion", e.target.value); setCopied(false); }}
              placeholder="Dirección o link de Google Maps"
              className={inp}
            />
            {isUrl(form.direccion) && (
              <>
                <div className="flex items-center gap-3 mt-1.5">
                  <a
                    href={form.direccion}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1 text-xs text-blue-500 hover:text-blue-600 font-medium"
                  >
                    <ExternalLink size={12} /> Ver en Maps
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      if (navigator.share) {
                        navigator.share({ url: form.direccion, title: "Ubicación de obra" }).catch(() => {});
                      } else {
                        navigator.clipboard.writeText(form.direccion);
                        setCopied(true);
                        setTimeout(() => setCopied(false), 2000);
                      }
                    }}
                    className="flex items-center gap-1 text-xs text-gray-400 hover:text-gray-200 font-medium cursor-pointer transition-colors"
                  >
                    <Copy size={12} />
                    {copied ? "¡Copiado!" : "Compartir"}
                  </button>
                </div>

                {/* Mini mapa preview */}
                {(() => {
                  const directCoords = extractCoordsFromUrl(form.direccion);
                  const coords = directCoords ?? resolvedCoords;
                  if (resolvingUrl) {
                    return (
                      <div className="mt-2 rounded-xl border border-gray-200 bg-gray-50 flex flex-col items-center justify-center gap-2 py-5" style={{ height: 160 }}>
                        <div className="w-5 h-5 rounded-full border-2 border-gray-300 border-t-[#CC2229] animate-spin" />
                        <p className="text-xs text-gray-400">Verificando ubicación…</p>
                      </div>
                    );
                  }
                  if (coords) {
                    const { lat, lng } = coords;
                    const delta = 0.004;
                    const embedUrl = `https://www.openstreetmap.org/export/embed.html?bbox=${lng - delta},${lat - delta},${lng + delta},${lat + delta}&layer=mapnik&marker=${lat},${lng}`;
                    return (
                      <div className="mt-2 rounded-xl overflow-hidden border border-gray-200 relative" style={{ height: 160 }}>
                        <iframe
                          src={embedUrl}
                          width="100%"
                          height="100%"
                          className="w-full h-full border-0"
                          title="Vista previa de ubicación"
                          loading="lazy"
                        />
                        <a
                          href={form.direccion}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="absolute bottom-2 right-2 bg-white/95 text-blue-600 text-[10px] font-semibold px-2 py-1 rounded-lg shadow-sm hover:bg-white transition-colors"
                        >
                          Abrir en Maps →
                        </a>
                      </div>
                    );
                  }
                  return (
                    <div className="mt-2 rounded-xl border border-gray-200 bg-gray-50 flex flex-col items-center justify-center gap-2 py-5">
                      <MapPin size={22} className="text-gray-300" />
                      <p className="text-xs text-gray-400 text-center">No se pudo obtener la ubicación</p>
                      <a
                        href={form.direccion}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-blue-500 hover:text-blue-600 font-medium flex items-center gap-1"
                      >
                        <ExternalLink size={11} /> Verificar en Google Maps
                      </a>
                    </div>
                  );
                })()}
              </>
            )}
          </div>

          {/* M3 y M³ vacíos */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={lbl}>M³ solicitados <span className="text-[#CC2229]">*</span></label>
              <input type="number" step="0.5" min="0" value={form.m3Totales}
                onChange={(e) => set("m3Totales", e.target.value)} placeholder="0" className={inp}
                onWheel={(e) => e.currentTarget.blur()} />
            </div>
            <div>
              <label className={lbl}>M³ vacíos</label>
              <input type="number" step="0.5" min="0" value={form.m3Vacios}
                onChange={(e) => { set("m3Vacios", e.target.value); if (!e.target.value) set("precioM3Vacios", ""); }}
                placeholder="0" className={inp}
                onWheel={(e) => e.currentTarget.blur()} />
            </div>
          </div>
          {parseFloat(form.m3Vacios) > 0 && (
            <div>
              <label className={lbl}>Precio M³ vacíos <span className="text-gray-400 font-normal">(cargo por m³ no entregado)</span></label>
              <input type="number" step="1" min="0" value={form.precioM3Vacios}
                onChange={(e) => set("precioM3Vacios", e.target.value)} placeholder="$0.00" className={inp}
                onWheel={(e) => e.currentTarget.blur()} />
            </div>
          )}

          {/* Resistencia */}
          <div>
            <label className={lbl}>Resistencia (f&apos;c)</label>
            <div className="flex flex-wrap gap-2">
              {["100", "150", "200", "250", "300", "350", "400"].map((r) => (
                <button key={r} type="button"
                  onClick={() => set("resistencia", form.resistencia === r ? "" : r)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${form.resistencia === r ? "bg-[#CC2229] border-[#CC2229] text-white" : "bg-white border-gray-200 text-gray-500 hover:border-gray-300"}`}>
                  {r}
                </button>
              ))}
              <input value={["100","150","200","250","300","350","400"].includes(form.resistencia) ? "" : form.resistencia}
                onChange={(e) => set("resistencia", e.target.value)}
                placeholder="Otro…" className="w-20 px-3 py-1.5 rounded-xl text-xs border border-gray-200 focus:outline-none focus:border-[#CC2229]" />
            </div>
          </div>

          {/* Para qué es el pedido */}
          <div>
            <label className={lbl}>Para qué es el pedido</label>
            <div className="flex flex-wrap gap-2">
              {["Losa", "Cimentación", "Columnas", "Trabe", "Muro", "Firme", "Otro"].map((opt) => (
                <button key={opt} type="button"
                  onClick={() => set("paraUso", form.paraUso === opt ? "" : opt)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${form.paraUso === opt ? "bg-[#CC2229] border-[#CC2229] text-white" : "bg-white border-gray-200 text-gray-500 hover:border-gray-300"}`}>
                  {opt}
                </button>
              ))}
              <input value={["Losa","Cimentación","Columnas","Trabe","Muro","Firme","Otro"].includes(form.paraUso) ? "" : form.paraUso}
                onChange={(e) => set("paraUso", e.target.value)}
                placeholder="Otro…" className="w-20 px-3 py-1.5 rounded-xl text-xs border border-gray-200 focus:outline-none focus:border-[#CC2229]" />
            </div>
          </div>

          {/* T/D BOM */}
          <div>
            <label className={lbl}>T / D / BOM <span className="text-[#CC2229]">*</span></label>
            <div className="flex gap-2">
              {["Bomba", "Directo", "Maquila"].map((opt) => (
                <button key={opt} type="button" onClick={() => set("tdBom", form.tdBom === opt ? "" : opt)}
                  className={`flex-1 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${form.tdBom === opt ? "bg-[#CC2229] border-[#CC2229] text-white" : "bg-white border-gray-200 text-gray-500 hover:border-gray-300"}`}>
                  {opt}
                </button>
              ))}
            </div>
          </div>
          {normalizeTdBom(form.tdBom) === "Bomba" && (
            <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={lbl}>M³ con bomba</label>
              <input type="number" step="0.5" min="0" value={form.m3Bomba}
                onChange={(e) => set("m3Bomba", e.target.value)} placeholder={form.m3Totales ? `Todos (${form.m3Totales})` : "Todos"} className={inp}
                onWheel={(e) => e.currentTarget.blur()} />
            </div>
            <div>
              <label className={lbl}>Operador de bomba</label>
              <AppSelect value={form.operadorBomba} onChange={(e) => set("operadorBomba", e.target.value)}>
                <option value="">Sin asignar</option>
                {form.operadorBomba && !operadoresList.some((o) => o.nombre === form.operadorBomba) && (
                  <option value={form.operadorBomba}>{form.operadorBomba}</option>
                )}
                {operadoresList.map((o) => (
                  <option key={o.id} value={o.nombre}>{o.nombre}</option>
                ))}
              </AppSelect>
            </div>
            </div>
          )}

          {/* Extras */}
          <div>
            <p className={lbl}>Extras</p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-gray-500 mb-1">Fibra (kg/m³)</label>
                <div className="relative">
                  <input type="number" min="0" step="0.01" value={form.kiloFibra}
                    onChange={(e) => set("kiloFibra", e.target.value)}
                    placeholder="0.00" className={inp}
                    onWheel={(e) => e.currentTarget.blur()} />
                </div>
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">Impermeabilizante (m³)</label>
                <div className="relative">
                  <input type="number" min="0" step="0.01" value={form.m3Imper}
                    onChange={(e) => set("m3Imper", e.target.value)}
                    placeholder="0.00" className={inp}
                    onWheel={(e) => e.currentTarget.blur()} />
                </div>
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">$ Lto Acelr (por m³)</label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm">$</span>
                  <input type="number" min="0" step="0.01" value={form.ltoAcelr}
                    onChange={(e) => set("ltoAcelr", e.target.value)}
                    placeholder="0.00" className={`${inp} pl-7`}
                    onWheel={(e) => e.currentTarget.blur()} />
                </div>
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">M³ con acelerante</label>
                <input type="number" min="0" step="0.5" value={form.m3Acelerante}
                  onChange={(e) => set("m3Acelerante", e.target.value)}
                  placeholder={form.m3Totales ? `Todos (${form.m3Totales})` : "Todos"} className={inp}
                  onWheel={(e) => e.currentTarget.blur()} />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">Tubería extra ($)</label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm">$</span>
                  <input type="number" min="0" step="0.01" value={form.tuberiaExtra}
                    onChange={(e) => set("tuberiaExtra", e.target.value)}
                    placeholder="0.00" className={`${inp} pl-7`}
                    onWheel={(e) => e.currentTarget.blur()} />
                </div>
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">Permisos OC ($)</label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm">$</span>
                  <input type="number" min="0" step="0.01" value={form.permisosOC}
                    onChange={(e) => set("permisosOC", e.target.value)}
                    placeholder="0.00" className={`${inp} pl-7`}
                    onWheel={(e) => e.currentTarget.blur()} />
                </div>
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">Tiempo extra ($)</label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm">$</span>
                  <input type="number" min="0" step="0.01" value={form.tiempoExtraCosto}
                    onChange={(e) => set("tiempoExtraCosto", e.target.value)}
                    placeholder="0.00" className={`${inp} pl-7`}
                    onWheel={(e) => e.currentTarget.blur()} />
                </div>
              </div>
            </div>
            <div className="mt-2">
              <label className="block text-xs text-gray-500 mb-1">Notas extras</label>
              <input value={form.extras} onChange={(e) => set("extras", e.target.value)}
                placeholder="Aditivo, acelerante, otras observaciones…" className={inp} />
            </div>
          </div>

          {/* Precios por m3 */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={lbl}>Precio / m³ <span className="text-[#CC2229]">*</span></label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm">$</span>
                <input type="number" min="0" step="0.01" value={form.precioM3}
                  onChange={(e) => set("precioM3", e.target.value)}
                  placeholder="0.00" className={`${inp} pl-7`}
                  onWheel={(e) => e.currentTarget.blur()} />
              </div>
            </div>
            <div>
              <label className={lbl}>Precio / m³ Bomba</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm">$</span>
                <input type="number" min="0" step="0.01" value={form.precioM3Bomba}
                  onChange={(e) => set("precioM3Bomba", e.target.value)}
                  placeholder="0.00" className={`${inp} pl-7`}
                  onWheel={(e) => e.currentTarget.blur()} />
              </div>
            </div>
          </div>
        </div>

        <div className="shrink-0 border-t border-gray-100 px-6 py-4 flex items-center justify-end gap-3">
          <button onClick={onClose} className="px-4 py-2.5 text-sm font-medium text-gray-600 border border-gray-200 rounded-xl hover:bg-gray-50 transition-colors cursor-pointer">Cancelar</button>
          <button onClick={handleSave} disabled={saving}
            className="flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-[#CC2229] hover:bg-[#B01E24] text-white rounded-xl transition-colors disabled:opacity-60 shadow-lg shadow-[#CC2229]/20 cursor-pointer">
            <CalendarDays size={14} />
            {saving ? "Guardando…" : prog ? "Actualizar" : "Crear pedido"}
          </button>
        </div>

      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function VentasProgramacionPage() {
  const [session, setSession] = useState<ReturnType<typeof getStoredSession>>(null);
  useEffect(() => { setSession(getStoredSession()); }, []);
  const vendedorNombre = session?.name ?? "";
  const isAdmin = session?.role === "admin";

  // Limitar a 400 más recientes para evitar cargar toda la colección en memoria
  const allProgs = useCollection<Programacion>(
    COLLECTIONS.programaciones,
    [orderBy("dia", "desc"), limit(400)],
  );

  // Carga única — no real-time, para no disparar re-render de toda la página al guardar un cliente
  const [rawClientes, setRawClientes] = useState<Cliente[]>([]);
  const [obrasData, setObrasData] = useState<Obra[]>([]);
  const [operadoresList, setOperadoresList] = useState<{ id: string; nombre: string }[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    Promise.all([
      getCollectionDocs<Cliente>(COLLECTIONS.clientes),
      getCollectionDocs<Obra>(COLLECTIONS.obras),
      getCollectionDocs<Operador>(COLLECTIONS.operadores, [where("baja", "==", "")]).catch(() => [] as Operador[]),
    ]).then(([cls, obs, ops]) => {
      setRawClientes(cls);
      setObrasData(obs);
      setOperadoresList(
        ops
          .filter((o) => !o.baja && o.puesto?.toUpperCase().includes("OPERADOR"))
          .map((o) => ({ id: o.id, nombre: o.nombre }))
          .sort((a, b) => a.nombre.localeCompare(b.nombre, "es")),
      );
    }).finally(() => setLoading(false));
  }, []);

  const [diaActivo, setDiaActivo] = useState(todayISO);
  const [showDrawer, setShowDrawer] = useState(false);
  const [editing, setEditing] = useState<Programacion | null>(null);

  // Feature 2: búsqueda por folio/cliente/dirección
  const [folioSearch, setFolioSearch] = useState("");
  // Admin: filtro por vendedor
  const [vendedorFiltro, setVendedorFiltro] = useState<string>("todos");

  // Feature 3: modal de cierre
  const [showCierre, setShowCierre] = useState(false);
  const [cierreProg, setCierreProg] = useState<Programacion | null>(null);
  const [cierreNotas, setCierreNotas] = useState("");
  const [cierreSaving, setCierreSaving] = useState(false);

  // Feature 4: modal de timeline
  const [showTimeline, setShowTimeline] = useState(false);
  const [timelineProg, setTimelineProg] = useState<Programacion | null>(null);


  // Asignar folios retroactivos a programaciones que no los tienen
  const retroactivoRan = useRef(false);
  useEffect(() => {
    if (retroactivoRan.current || allProgs.length === 0) return;
    retroactivoRan.current = true;
    const sinFolio = allProgs.filter((p) => !p.folio && p.id);
    if (sinFolio.length === 0) return;
    let maxNum = allProgs.reduce((max, p) => {
      const m = p.folio?.match(/PROG-\d{4}-(\d+)/);
      return m ? Math.max(max, parseInt(m[1])) : max;
    }, 0);
    const sorted = [...sinFolio].sort((a, b) => a.dia.localeCompare(b.dia));
    Promise.all(sorted.map((prog) => {
      maxNum++;
      const year = prog.dia?.slice(0, 4) ?? new Date().getFullYear().toString();
      const folio = `PROG-${year}-${String(maxNum).padStart(4, "0")}`;
      return upsertDocument(COLLECTIONS.programaciones, prog.id!, { folio });
    }));
  }, [allProgs]);

  const clientesList = useMemo(() => {
    const fromClientes = rawClientes
      .map((c) => (c.nombreComercial?.trim() || c.razonSocial).trim().toUpperCase().replace(/\s+/g, " "))
      .filter(Boolean);
    return Array.from(new Set(fromClientes)).sort();
  }, [rawClientes]);

  const catalogoNombres = useMemo(() => new Set(
    rawClientes.flatMap((c) => [c.razonSocial, c.nombreComercial ?? ""].filter(Boolean).map((n) => n.trim().toLowerCase())),
  ), [rawClientes]);

  // Lista de vendedores únicos para el filtro de admin — dedup case-insensitive
  // Ante dos variantes del mismo nombre, se muestra la más larga (más completa)
  const vendedoresUnicos = useMemo(() => {
    const byKey = new Map<string, string>();
    for (const p of allProgs) {
      const name = p.vendedor?.trim();
      if (!name) continue;
      const key = name.toLowerCase();
      const prev = byKey.get(key);
      if (!prev || name.length > prev.length) byKey.set(key, name);
    }
    return Array.from(byKey.values()).sort();
  }, [allProgs]);

  // Admin ve todos; vendedor solo ve los suyos
  // El filtro usa comparación case-insensitive para capturar variantes del mismo nombre
  const misPedidos = useMemo(() => {
    // Excluir entradas creadas desde recibos de concreto (no son pedidos de venta)
    const ventasProgs = allProgs.filter((p) => !(p as { origenRecibo?: boolean }).origenRecibo);
    const base = isAdmin
      ? (vendedorFiltro === "todos"
          ? ventasProgs
          : ventasProgs.filter((p) => p.vendedor?.trim().toLowerCase() === vendedorFiltro.trim().toLowerCase()))
      : ventasProgs.filter((p) => p.vendedor === vendedorNombre);
    return [...base].sort((a, b) => b.dia.localeCompare(a.dia) || (a.diaHoraPedido ?? "").localeCompare(b.diaHoraPedido ?? ""));
  }, [allProgs, vendedorNombre, isAdmin, vendedorFiltro]);

  // Feature 2: filtrado por día activo + folio/cliente/dirección
  const pedidosFiltrados = useMemo(() => {
    return misPedidos
      .filter((p) => p.dia === diaActivo)
      .filter((p) => matchesQuery(folioSearch, [p.folio, p.cliente, p.direccion, p.vendedor]));
  }, [misPedidos, folioSearch, diaActivo]);

  // Disponibilidad del día activo (todos los pedidos de ese día, sin revelar datos de otros)
  const pedidosDia = useMemo(() =>
    allProgs.filter((p) => p.dia === diaActivo && !(p as { origenRecibo?: boolean }).origenRecibo),
    [allProgs, diaActivo]);

  const misPedidosDia = useMemo(() =>
    misPedidos.filter((p) => p.dia === diaActivo),
    [misPedidos, diaActivo]);

  // ─── SGP helpers (fire-and-forget; don't block the UX) ───────────────────
  async function sgpCrearPedido(progId: string, folio: string, form: VForm, planta: string) {
    try {
      const res = await fetch("/api/sgp/crear-pedido", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prog: {
            serieErp: "ERP",
            numeroErp: folio,
            producto: "",
            productoDescripcion: form.extras.trim() || "Concreto",
            cantidadSolicitada: parseFloat(form.m3Totales) || 0,
            fechaSuministro: form.dia,
            horaEnObra: form.horaEntrega,
            bombeoPropio: form.tdBom.toUpperCase().includes("BOM") ? "S" : "N",
            bombeoCliente: "N",
            clienteRazonSocial: form.cliente.trim(),
            clienteTelefono: form.telefono.trim(),
            obraDescripcion: form.cliente.trim(),
            obraDireccion: form.direccion.trim(),
            frenteDescripcion: form.extras.trim(),
            planta,
          },
        }),
      });
      const data = await res.json() as { ok: boolean; sgpSerie?: string; sgpNumero?: string; error?: string };
      if (data.ok && data.sgpNumero) {
        await upsertDocument(COLLECTIONS.programaciones, progId, {
          sgpSerie: data.sgpSerie ?? "ERP",
          sgpNumero: data.sgpNumero,
        });
      } else if (!data.ok && data.error !== "SGP_NOT_CONFIGURED") {
        console.warn("[SGP] crear-pedido:", data.error);
      }
    } catch {
      console.warn("[SGP] crear-pedido: error de red");
    }
  }

  async function sgpCerrarPedido(prog: Programacion) {
    if (!prog.sgpSerie || !prog.sgpNumero || !prog.planta) return;
    try {
      await fetch("/api/sgp/cerrar-pedido", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ serie: prog.sgpSerie, numero: prog.sgpNumero, planta: prog.planta }),
      });
    } catch {
      console.warn("[SGP] cerrar-pedido: error de red");
    }
  }

  async function autoSaveObra(cliente: string, nombre: string, direccion: string) {
    if (!nombre.trim() || !cliente.trim()) return;
    const normCl = (s: string) => s.split("//")[0].trim().toUpperCase().replace(/\s+/g, " ");
    const ya = obrasData.find(
      (o) => normCl(o.cliente) === normCl(cliente) && o.nombre.toLowerCase() === nombre.trim().toLowerCase(),
    );
    if (ya) return;
    const id = `obra-${Date.now()}`;
    const doc: Obra = {
      id,
      cliente: cliente.trim().toUpperCase().replace(/\s+/g, " "),
      nombre: nombre.trim().toUpperCase().replace(/\s+/g, " "),
      direccion: direccion.trim(),
    };
    await upsertDocument(COLLECTIONS.obras, id, doc);
    setObrasData((prev) => [...prev, doc]);
  }

  async function syncClienteM3(clienteNorm: string, deltam3: number, dia: string) {
    if (!deltam3) return;
    const found = rawClientes.find(
      (c) => c.razonSocial.trim().toUpperCase().replace(/\s+/g, " ") === clienteNorm,
    );
    if (!found?.id) return;
    const nuevosM3 = Math.max(0, (found.m3Acumulados ?? 0) + deltam3);
    try {
      await upsertDocument(COLLECTIONS.clientes, found.id, { m3Acumulados: nuevosM3, ultimaCompra: dia });
      setRawClientes((prev) =>
        prev.map((c) => (c.id === found.id ? { ...c, m3Acumulados: nuevosM3, ultimaCompra: dia } : c)),
      );
    } catch (err) {
      console.error("syncClienteM3:", err);
    }
  }

  async function handleSaveCliente(f: NuevoClienteForm): Promise<string | null> {
    const razonSocial = f.razonSocial.trim().toUpperCase().replace(/\s+/g, " ");
    const rfc = f.rfc.trim().toUpperCase();

    // Duplicate check
    const dupRS = rawClientes.find((c) => c.razonSocial.trim().toUpperCase().replace(/\s+/g, " ") === razonSocial);
    if (dupRS) throw new Error(`Ya existe un cliente con razón social "${razonSocial}".`);
    if (rfc) {
      const dupRFC = rawClientes.find((c) => c.rfc?.trim().toUpperCase() === rfc);
      if (dupRFC) throw new Error(`Ya existe un cliente con RFC "${rfc}" (${dupRFC.razonSocial}).`);
    }

    const session = getStoredSession();
    const solId = `sol-cl-${Date.now()}`;
    const solicitud: Omit<SolicitudAutorizacion, "id"> = {
      tipo: "nuevo_cliente",
      clienteData: {
        razonSocial,
        nombreComercial: razonSocial,
        rfc,
        domicilio: "", colonia: "", municipio: "", estado: "Nuevo León", cp: "",
        contacto: f.contacto.trim(),
        cargo: "",
        telefono: f.telefono.trim(),
        email: "",
        tipoCliente: f.tipoCliente,
        vendedorAsignado: f.vendedorAsignado.trim(),
        limiteCredito: 0,
        saldoPendiente: 0,
        diasCredito: 0,
        ultimaCompra: "—",
        totalComprasAnio: 0,
        m3Acumulados: 0,
        estatus: "Activo",
        calificacion: "B",
        fechaAlta: todayCST(),
        notas: "",
      },
      motivo: `Solicitud de registro de cliente desde módulo de programación. Solicitante: ${session?.name ?? session?.email ?? "—"}.`,
      solicitanteNombre: session?.name ?? "—",
      solicitanteEmail: session?.email ?? "—",
      status: "pendiente",
      creadoEn: new Date().toISOString(),
    };
    await upsertDocument(COLLECTIONS.solicitudesAutorizacion, solId, withPlantaTag(solicitud as Record<string, unknown>));
    void notificarAutorizadores({
      solicitudId: solId,
      titulo: "Solicitud: nuevo cliente",
      detalle: `${session?.name ?? session?.email ?? "Un usuario"} solicita registrar al cliente ${razonSocial}.`,
      planta: getActivePlanta() ?? undefined,
    });
    window.dispatchEvent(new CustomEvent("duro:toast", {
      detail: { type: "info", title: "Solicitud enviada", message: `El registro de ${razonSocial} está pendiente de autorización.` },
    }));
    return null;
  }

  async function handleSave(form: VForm, existingId?: string) {
    const m3 = parseFloat(form.m3Totales) || null;
    const m3Vacios = form.m3Vacios ? parseFloat(form.m3Vacios) : null;
    const precioM3Vacios = form.precioM3Vacios ? parseFloat(form.precioM3Vacios) : null;
    const precioM3 = form.precioM3 ? parseFloat(form.precioM3) : null;
    const precioM3Bomba = form.precioM3Bomba ? parseFloat(form.precioM3Bomba) : null;
    const kiloFibra = form.kiloFibra ? parseFloat(form.kiloFibra) : null;
    const ltoAcelr = form.ltoAcelr ? parseFloat(form.ltoAcelr) : null;
    const operadorBomba = normalizeTdBom(form.tdBom) === "Bomba" ? form.operadorBomba.trim() : "";
    const m3Imper = form.m3Imper ? parseFloat(form.m3Imper) : null;
    const tuberiaExtra = form.tuberiaExtra ? parseFloat(form.tuberiaExtra) : null;
    const permisosOC = form.permisosOC ? parseFloat(form.permisosOC) : null;
    const tiempoExtraCosto = form.tiempoExtraCosto ? parseFloat(form.tiempoExtraCosto) : null;

    const m3Bomba = form.m3Bomba !== "" && normalizeTdBom(form.tdBom) === "Bomba" ? parseFloat(form.m3Bomba) : null;
    const m3Acelerante = form.m3Acelerante !== "" ? parseFloat(form.m3Acelerante) : null;
    function calcTotal(m3Reales: number | null, base: Partial<Programacion> = {}): number | null {
      return calcTotalesProgramacion({
        m3: m3Reales, precioM3, precioM3Bomba, m3Bomba,
        aplicarFactorBomba: base.aplicarFactorBomba, factorBomba: base.factorBomba, color: base.color,
        ltoAcelr, m3Acelerante, kiloFibra, m3Imper,
        m3Vacios, precioM3Vacio: precioM3Vacios, permisosOC, tuberiaExtra, tiempoExtra: tiempoExtraCosto,
      }).total;
    }
    if (existingId) {
      const current = allProgs.find((p) => p.id === existingId);
      if (!current) return;
      const { id: _id, ...rest } = current;
      // Si Transporte ya capturó m³ por chofer, esos son los m³ reales; Ventas solo cambia los solicitados.
      const m3Choferes = ((rest.choferes ?? []) as { m3?: number | null }[]).reduce((sum, c) => sum + (c.m3 ?? 0), 0);
      const m3Reales = m3Choferes > 0 ? m3Choferes : m3;

      // Detect field-level changes for the audit trail
      const TRACKED: Array<[keyof typeof rest, string]> = [
        ["dia",          "Fecha"],
        ["cliente",      "Cliente"],
        ["telefono",     "Teléfono"],
        ["direccion",    "Dirección"],
        ["m3Solicitados","m³ solicitados"],
        ["m3Bomba",      "m³ con bomba"],
        ["m3Acelerante", "m³ con acelerante"],
        ["resistencia",  "Resistencia"],
        ["extras",       "Extras"],
        ["tdBom",        "Tipo/Bomba"],
        ["hora",         "Hora entrega"],
        ["precioM3",     "Precio m³"],
        ["precioM3Bomba","Precio m³ Bomba"],
        ["m3Vacios",     "m³ vacíos"],
        ["precioM3Vacios","Precio m³ vacíos"],
        ["tiempoExtraCosto","Tiempo extra"],
        ["ltoAcelr",     "$ Lto Acelr"],
        ["operadorBomba","Operador de bomba"],
        ["nombreObra",   "Obra"],
      ];
      const newValues: Record<string, unknown> = {
        dia: form.dia, cliente: form.cliente.trim().toUpperCase().replace(/\s+/g, " "),
        telefono: form.telefono.trim(), direccion: form.direccion.trim(),
        m3Solicitados: m3, m3Totales: m3Reales, m3Bomba, m3Acelerante,
        m3Vacios, precioM3Vacios, precioM3Vacio: precioM3Vacios, paraUso: form.paraUso.trim(),
        resistencia: form.resistencia.trim(), extras: form.extras.trim(),
        tdBom: normalizeTdBom(form.tdBom), hora: form.horaEntrega.trim(), precioM3, precioM3Bomba,
        ltoAcelr, operadorBomba, kiloFibra, m3Imper, tuberiaExtra, permisosOC, tiempoExtraCosto,
        tiempoExtraDescarga: tiempoExtraCosto != null ? String(tiempoExtraCosto) : "",
        total: calcTotal(m3Reales, rest),
        nombreObra: form.obraNombre.trim() || rest.nombreObra || "",
        planta: form.planta,
      };
      const antes: Record<string, unknown> = { ...rest, m3Solicitados: m3SolicitadosDe(rest) };
      const cambios = TRACKED
        .filter(([k]) => String(antes[k] ?? "") !== String(newValues[k] ?? ""))
        .map(([k, label]) => ({ campo: label, antes: String(antes[k] ?? ""), despues: String(newValues[k] ?? "") }));

      const editorLabel = isAdmin && current.vendedor && current.vendedor !== vendedorNombre
        ? `Admin: ${vendedorNombre}`
        : vendedorNombre;
      const histEntry: FaseEntry = {
        fase: rest.fase ?? "Creado",
        fecha: new Date().toISOString(),
        usuario: editorLabel,
        nota: cambios.length
          ? cambios.map((c) => `${c.campo}: ${c.antes || "—"} → ${c.despues || "—"}`).join(" | ")
          : "Sin cambios detectados",
      };

      const merged = {
        ...rest,
        ...newValues,
        historial: [...(rest.historial ?? []), histEntry],
      };
      await upsertDocument(COLLECTIONS.programaciones, existingId, withPlantaTag(merged));
      void syncClienteM3(merged.cliente as string, (m3 ?? 0) - (m3SolicitadosDe(current) ?? 0), form.dia);
      if (form.obraNombre.trim()) void autoSaveObra(form.cliente, form.obraNombre, form.direccion);
      window.dispatchEvent(new CustomEvent("duro:toast", { detail: { type: "success", title: "Guardado", message: "Pedido actualizado." } }));
    } else {
      const id = `prog-v-${Date.now()}`;
      const folio = await nextFolioProgramacion();
      const newProg: Omit<Programacion, "id"> = {
        dia: form.dia,
        vendedor: vendedorNombre,
        vendedorEmail: session?.email ?? undefined,
        diaHoraPedido: form.diaHoraPedido,
        cliente: form.cliente.trim().toUpperCase().replace(/\s+/g, " "),
        telefono: form.telefono.trim(),
        nombreObra: form.obraNombre.trim() || undefined,
        direccion: form.direccion.trim(),
        m3Solicitados: m3,
        m3Totales: m3,
        m3Bomba,
        m3Acelerante,
        resistencia: form.resistencia.trim(),
        extras: form.extras.trim(),
        tdBom: normalizeTdBom(form.tdBom),
        hora: form.horaEntrega.trim(), hsr: "", muestras: "",
        tiempoExtraDescarga: tiempoExtraCosto != null ? String(tiempoExtraCosto) : "",
        operadorBomba,
        color: "", paraUso: form.paraUso.trim(), aditivo: "", credito: "",
        recibo: "", fact: "", pagado: "",
        metodoPago: "", fechaPago: "",
        choferes: [],
        m3Vacios,
        precioM3Vacios,
        precioM3Vacio: precioM3Vacios,
        precioM3,
        precioM3Bomba,
        factorBomba: null, aplicarFactorBomba: false, ltoAcelr,
        kiloFibra, m3Imper, tuberiaExtra, permisosOC, tiempoExtraCosto,
        totalXM3: null, total: calcTotal(m3),
        montoPagado: null,
        folio,
        planta: form.planta,
        fase: "Creado",
        historial: [{ fase: "Creado", fecha: new Date().toISOString(), usuario: vendedorNombre }],
      };
      await upsertDocument(COLLECTIONS.programaciones, id, withPlantaTag(newProg));
      void syncClienteM3(newProg.cliente, m3 ?? 0, form.dia);
      if (form.obraNombre.trim()) void autoSaveObra(form.cliente, form.obraNombre, form.direccion);
      window.dispatchEvent(new CustomEvent("duro:toast", { detail: { type: "success", title: "Pedido creado", message: `${form.cliente} — en espera de asignación.` } }));
      // Fire-and-forget: sync to SGP in background (non-blocking)
      void sgpCrearPedido(id, folio, form, getActivePlanta());
    }
  }

  // Feature 3: función de cierre
  async function handleCierre() {
    if (!cierreProg?.id) return;
    setCierreSaving(true);
    try {
      const { id, ...rest } = cierreProg;
      const nuevaFase: FaseEntry = {
        fase: "Entregado",
        fecha: new Date().toISOString(),
        nota: cierreNotas.trim() || undefined,
        usuario: vendedorNombre,
      };
      const updated = {
        fase: "Entregado",
        notasAcceso: cierreNotas.trim() || rest.notasAcceso,
        historial: [...(rest.historial ?? []), nuevaFase],
      };
      // El doc ya tiene planta; no usamos withPlantaTag para no requerir sesión con planta activa
      await upsertDocument(COLLECTIONS.programaciones, id!, updated);
      setShowCierre(false);
      setCierreProg(null);
      setCierreNotas("");
      window.dispatchEvent(new CustomEvent("duro:toast", {
        detail: { type: "success", message: `${cierreProg.folio ?? "Pedido"} cerrado como Entregado.` },
      }));
      void sgpCerrarPedido(cierreProg);
    } catch (err) {
      window.dispatchEvent(new CustomEvent("duro:toast", {
        detail: { type: "error", message: err instanceof Error ? err.message : "Error al cerrar el pedido." },
      }));
    } finally {
      setCierreSaving(false);
    }
  }

  function exportXLSX() {
    const XLSX = require("xlsx");
    const rows = pedidosFiltrados.map((p) => ({
      Folio: p.folio ?? "",
      Día: p.dia,
      Cliente: p.cliente,
      Vendedor: p.vendedor ?? "",
      Dirección: p.direccion ?? "",
      "m³ solicitados": m3SolicitadosDe(p) ?? "",
      "m³ reales": p.m3Totales ?? "",
      "Precio/m³": p.precioM3 ?? "",
      Total: p.total ?? "",
      Pagado: p.pagado ?? "",
      "Monto pagado": p.montoPagado ?? "",
      Estatus: p.fase ?? "",
      Planta: p.planta ?? "",
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Programación");
    XLSX.writeFile(wb, "ventas-programacion.xlsx");
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-gray-500 text-sm" suppressHydrationWarning>
          {isAdmin
            ? <span>Vista administrador · <span className="text-[#CC2229] font-medium">todos los vendedores</span></span>
            : <span>Tus pedidos · <span className="text-white font-medium">{vendedorNombre}</span></span>
          }
        </p>
        <div className="flex items-center gap-2">
          <button
            onClick={exportXLSX}
            disabled={pedidosFiltrados.length === 0}
            className="flex items-center gap-2 border border-[#3A3A3A] bg-[#242424] px-3 py-2 text-sm text-gray-300 hover:border-emerald-500/50 hover:text-emerald-300 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <FileSpreadsheet size={15} /> Excel
          </button>
          <PlantaRequired>
            {(ok) => (
              <button
                onClick={() => { if (!ok) return; setEditing(null); setShowDrawer(true); }}
                disabled={!ok}
                title={!ok ? "Selecciona Allende o Pesquería primero" : undefined}
                className={`flex items-center gap-2 bg-[#CC2229] text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors shadow-lg shadow-[#CC2229]/20 ${ok ? "hover:bg-[#B01E24] cursor-pointer" : "opacity-40 cursor-not-allowed"}`}
              >
                <Plus size={15} /> Nuevo pedido
              </button>
            )}
          </PlantaRequired>
        </div>
      </div>

      {/* Selector de día + disponibilidad */}
      <div className="bg-[#242424] border border-[#3A3A3A] rounded-xl p-4">
        <div className="flex items-center gap-3 mb-4">
          <button onClick={() => setDiaActivo((d) => addDays(d, -1))}
            className="p-2 rounded-lg border border-[#3A3A3A] text-gray-400 hover:text-white hover:bg-[#3A3A3A] transition-colors cursor-pointer">
            <ChevronLeft size={15} />
          </button>
          <input type="date" value={diaActivo} onChange={(e) => setDiaActivo(e.target.value)}
            className="bg-[#1A1A1A] border border-[#3A3A3A] text-white text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-1 focus:ring-[#CC2229] cursor-pointer" />
          <span className="text-gray-400 text-sm capitalize flex-1">{fmtDia(diaActivo)}</span>
          <button onClick={() => setDiaActivo((d) => addDays(d, 1))}
            className="p-2 rounded-lg border border-[#3A3A3A] text-gray-400 hover:text-white hover:bg-[#3A3A3A] transition-colors cursor-pointer">
            <ChevronRight size={15} />
          </button>
          <button onClick={() => setDiaActivo(todayISO())}
            className="text-xs text-gray-500 hover:text-white border border-[#3A3A3A] rounded-lg px-3 py-2 transition-colors cursor-pointer">
            Hoy
          </button>
        </div>

        {/* Carga del día */}
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2 bg-[#1A1A1A] rounded-lg px-3 py-2">
            <Truck size={13} className="text-gray-500" />
            <span className="text-xs text-gray-400">Pedidos del día</span>
            <span className="text-sm font-semibold text-white">{pedidosDia.length}</span>
          </div>
          <div className="flex items-center gap-2 bg-[#1A1A1A] rounded-lg px-3 py-2">
            <Package size={13} className="text-gray-500" />
            <span className="text-xs text-gray-400">M³ en agenda</span>
            <span className="text-sm font-semibold text-white">
              {pedidosDia.reduce((s, p) => s + (m3SolicitadosDe(p) ?? 0), 0).toLocaleString("es-MX")}
            </span>
          </div>
          <div className="flex items-center gap-2 bg-[#1A1A1A] rounded-lg px-3 py-2">
            <CalendarDays size={13} className="text-gray-500" />
            <span className="text-xs text-gray-400">Mis pedidos hoy</span>
            <span className="text-sm font-semibold text-amber-400">{misPedidosDia.length}</span>
          </div>
          {pedidosDia.length >= 8 && (
            <span className="text-xs font-semibold text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
              Día con alta demanda — confirma con programación
            </span>
          )}
        </div>
      </div>

      {/* Mis pedidos */}
      <div>
        <div className="flex items-center justify-between gap-3 mb-3 flex-wrap">
          <h3 className="text-xs font-semibold uppercase tracking-widest text-gray-500">
            {isAdmin ? "Todos los pedidos" : "Todos mis pedidos"}
          </h3>
          <div className="flex items-center gap-2 flex-wrap">
            {/* Filtro por vendedor — solo admin */}
            {isAdmin && vendedoresUnicos.length > 0 && (
              <select
                value={vendedorFiltro}
                onChange={(e) => setVendedorFiltro(e.target.value)}
                className="bg-[#1A1A1A] border border-[#3A3A3A] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:ring-1 focus:ring-[#CC2229] cursor-pointer"
              >
                <option value="todos">Todos los vendedores</option>
                {vendedoresUnicos.map((v) => (
                  <option key={v} value={v}>{v}</option>
                ))}
              </select>
            )}
            <div className="relative">
              <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
              <input
                value={folioSearch}
                onChange={(e) => setFolioSearch(e.target.value)}
                placeholder="Buscar folio, cliente o dirección..."
                className="w-72 bg-[#1A1A1A] border border-[#3A3A3A] rounded-lg pl-9 pr-3 py-2 text-sm text-white focus:outline-none focus:ring-1 focus:ring-[#CC2229]"
              />
            </div>
          </div>
        </div>

        {loading ? (
          <div className="bg-[#242424] border border-[#3A3A3A] rounded-xl overflow-hidden">
            <ModuleLoading label="Cargando programaciones…" />
          </div>
        ) : pedidosFiltrados.length === 0 ? (
          <div className="text-center py-16 text-gray-600 text-sm bg-[#242424] border border-[#3A3A3A] rounded-xl">
            {folioSearch.trim()
              ? "Sin resultados para esa búsqueda."
              : "Sin pedidos registrados. Crea el primero con el botón de arriba."}
          </div>
        ) : (
          <div className="space-y-2">
            {pedidosFiltrados.map((p) => {
              const asignado = !!(p.hora && p.choferes && (p.choferes as unknown[]).length > 0);
              return (
                <div key={p.id}
                  className="bg-[#242424] border border-[#3A3A3A] rounded-xl px-4 py-3 flex items-start gap-4 hover:border-[#4A4A4A] transition-colors">
                  {/* Fecha */}
                  <div className="shrink-0 w-14 text-center">
                    <p className="text-[10px] text-gray-500 uppercase">{new Date(p.dia + "T12:00:00").toLocaleDateString("es-MX", { month: "short" })}</p>
                    <p className="text-xl font-bold text-white leading-none">{new Date(p.dia + "T12:00:00").getDate()}</p>
                    <p className="text-[10px] text-gray-500">{new Date(p.dia + "T12:00:00").toLocaleDateString("es-MX", { weekday: "short" })}</p>
                  </div>

                  <div className="flex-1 min-w-0">
                    {/* Folio + badge vendedor (admin) */}
                    <div className="flex items-center gap-2 mb-0.5">
                      {p.folio && (
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); setTimelineProg(p); setShowTimeline(true); }}
                          className="text-[10px] font-mono font-semibold text-[#CC2229] hover:text-[#FF3A42] transition-colors"
                        >
                          #{p.folio}
                        </button>
                      )}
                      {isAdmin && p.vendedor && (
                        <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded-full bg-blue-500/15 text-blue-400 border border-blue-500/20">
                          {p.vendedor}
                        </span>
                      )}
                    </div>

                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <p className="text-sm font-semibold text-white truncate">{p.cliente}</p>
                        {p.cliente && catalogoNombres.size > 0 && !catalogoNombres.has(p.cliente.trim().toLowerCase()) && (
                          <span className="shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-red-500/15 text-red-400 border border-red-500/20">
                            Sin vínculo
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {/* Feature 3: badge Entregado */}
                        {p.fase === "Entregado" && (
                          <span className="shrink-0 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/20">
                            Entregado
                          </span>
                        )}
                        <span className={`shrink-0 text-[10px] font-semibold px-2 py-0.5 rounded-full ${asignado ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/20" : "bg-amber-500/15 text-amber-400 border border-amber-500/20"}`}>
                          {asignado ? "Asignado" : "Pendiente"}
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1.5">
                      {p.direccion && (
                        isUrl(p.direccion) ? (
                          <a
                            href={p.direccion}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300 transition-colors"
                          >
                            <MapPin size={10} /> Ver ubicación
                          </a>
                        ) : (
                          <span className="text-xs text-gray-400 truncate max-w-[200px]">{p.direccion}</span>
                        )
                      )}
                      {m3SolicitadosDe(p) != null && (
                        <span className="text-xs text-blue-400 font-semibold">
                          {m3SolicitadosDe(p)} m³
                          {p.m3Totales != null && p.m3Totales !== m3SolicitadosDe(p) && (
                            <span className="text-gray-400 font-normal"> · entregados {p.m3Totales}</span>
                          )}
                        </span>
                      )}
                      {p.tdBom && (
                        <span className="text-xs text-gray-500">{p.tdBom}</span>
                      )}
                      {p.extras && (
                        <span className="text-xs text-gray-500 truncate max-w-[160px]">{p.extras}</span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 mt-1.5">
                      {p.telefono && (
                        <span className="flex items-center gap-1 text-[11px] text-gray-500">
                          <Phone size={10} /> {p.telefono}
                        </span>
                      )}
                      {p.diaHoraPedido && (
                        <span className="flex items-center gap-1 text-[11px] text-gray-600">
                          <Clock size={10} /> Pedido: {fmtHoraPedido(p.diaHoraPedido)}
                        </span>
                      )}
                      {/* Feature 2: badge de acceso especial */}
                      {p.notasAcceso && (
                        <span className="text-[10px] text-orange-400 flex items-center gap-1">
                          <AlertTriangle size={9} /> Acceso especial
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col gap-2 shrink-0">
                    {/* Feature 3: botón Cerrar */}
                    {p.fase !== "Entregado" && (
                      <button
                        onClick={() => { setCierreProg(p); setCierreNotas(p.notasAcceso ?? ""); setShowCierre(true); }}
                        className="shrink-0 text-xs text-emerald-400 hover:text-emerald-300 border border-emerald-500/30 rounded-lg px-3 py-1.5 transition-colors cursor-pointer hover:border-emerald-500/50"
                      >
                        Cerrar
                      </button>
                    )}
                    <button
                      onClick={() => { setEditing(p); setShowDrawer(true); }}
                      className="shrink-0 text-xs text-gray-500 hover:text-white border border-[#3A3A3A] rounded-lg px-3 py-1.5 transition-colors cursor-pointer hover:border-[#4A4A4A]"
                    >
                      Editar
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Feature 3: Modal de cierre */}
      {showCierre && cierreProg && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center">
          <button className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setShowCierre(false)} />
          <div className="relative bg-[#1A1A1A] border border-[#3A3A3A] rounded-2xl w-full max-w-md flex flex-col shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-white">Cerrar pedido</h3>
                <p className="text-xs text-gray-500 mt-0.5">{cierreProg.folio} · {cierreProg.cliente}</p>
              </div>
              <button onClick={() => setShowCierre(false)} className="p-1.5 rounded-lg text-gray-500 hover:text-white hover:bg-white/5"><X size={16} /></button>
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2">
                Notas de acceso a la ubicación
              </label>
              <textarea
                value={cierreNotas}
                onChange={(e) => setCierreNotas(e.target.value)}
                rows={4}
                placeholder="Ej: Acceso difícil por rampa en terreno. Llegar 15 min antes. Portón derecho."
                className="w-full bg-[#242424] border border-[#3A3A3A] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-gray-600 focus:outline-none focus:ring-1 focus:ring-[#CC2229] resize-none"
              />
              <p className="text-xs text-gray-600 mt-1">Se guardan para pedidos futuros a esta ubicación.</p>
            </div>
            <div className="flex gap-3 pt-2">
              <button onClick={() => setShowCierre(false)} className="flex-1 py-2.5 text-sm text-gray-400 border border-[#3A3A3A] rounded-xl hover:border-gray-500 transition-colors">
                Cancelar
              </button>
              <button onClick={handleCierre} disabled={cierreSaving}
                className="flex-1 py-2.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors disabled:opacity-50">
                {cierreSaving ? "Guardando…" : "Marcar como Entregado"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Feature 4: Modal de timeline */}
      {showTimeline && timelineProg && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center">
          <button className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setShowTimeline(false)} />
          <div className="relative bg-[#1A1A1A] border border-[#3A3A3A] rounded-2xl w-full max-w-md flex flex-col shadow-2xl p-6 space-y-4 max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-sm font-semibold text-white">Rastreo del pedido</h3>
                <p className="text-xs text-gray-500 mt-0.5">{timelineProg.folio} · {timelineProg.cliente}</p>
              </div>
              <button onClick={() => setShowTimeline(false)} className="p-1.5 rounded-lg text-gray-500 hover:text-white hover:bg-white/5"><X size={16} /></button>
            </div>

            {/* Datos del pedido */}
            <div className="bg-[#242424] border border-[#3A3A3A] rounded-xl p-4 text-xs text-gray-400 space-y-3">
              <div className="grid grid-cols-2 gap-x-4 gap-y-2.5">
                <div>
                  <p className="text-gray-600 mb-0.5">Folio</p>
                  <p className="text-white font-mono font-semibold">{timelineProg.folio ?? "—"}</p>
                </div>
                <div>
                  <p className="text-gray-600 mb-0.5">Fase actual</p>
                  <p className={timelineProg.fase === "Entregado" ? "text-emerald-400 font-semibold" : "text-amber-400 font-semibold"}>{timelineProg.fase ?? "Creado"}</p>
                </div>
                <div>
                  <p className="text-gray-600 mb-0.5">Cliente</p>
                  <p className="text-white">{timelineProg.cliente || "—"}</p>
                </div>
                <div>
                  <p className="text-gray-600 mb-0.5">Vendedor</p>
                  <p className="text-white">{timelineProg.vendedor || "—"}</p>
                </div>
                <div>
                  <p className="text-gray-600 mb-0.5">Día de entrega</p>
                  <p className="text-white">{timelineProg.dia || "—"}</p>
                </div>
                {timelineProg.hora && (
                  <div>
                    <p className="text-gray-600 mb-0.5">Hora de llegada</p>
                    <p className="text-white font-semibold">{timelineProg.hora}</p>
                  </div>
                )}
                {m3SolicitadosDe(timelineProg) != null && (
                  <div>
                    <p className="text-gray-600 mb-0.5">m³ pedidos</p>
                    <p className="text-blue-400 font-semibold">{m3SolicitadosDe(timelineProg)} m³</p>
                  </div>
                )}
                {timelineProg.m3Totales != null && timelineProg.m3Totales !== m3SolicitadosDe(timelineProg) && (
                  <div>
                    <p className="text-gray-600 mb-0.5">m³ entregados</p>
                    <p className="text-blue-400 font-semibold">{timelineProg.m3Totales} m³</p>
                  </div>
                )}
                {timelineProg.tdBom && (
                  <div>
                    <p className="text-gray-600 mb-0.5">Tipo</p>
                    <p className="text-white">{timelineProg.tdBom}</p>
                  </div>
                )}
                {timelineProg.resistencia && (
                  <div>
                    <p className="text-gray-600 mb-0.5">Resistencia</p>
                    <p className="text-white">{timelineProg.resistencia}</p>
                  </div>
                )}
                {timelineProg.precioM3 != null && (
                  <div>
                    <p className="text-gray-600 mb-0.5">Precio / m³</p>
                    <p className="text-white">${timelineProg.precioM3.toLocaleString("es-MX")}</p>
                  </div>
                )}
                {timelineProg.total != null && (
                  <div>
                    <p className="text-gray-600 mb-0.5">Total</p>
                    <p className="text-white font-semibold">${timelineProg.total.toLocaleString("es-MX")}</p>
                  </div>
                )}
                {timelineProg.pagado && (
                  <div>
                    <p className="text-gray-600 mb-0.5">Pagado</p>
                    <p className={timelineProg.pagado === "Sí" ? "text-emerald-400 font-semibold" : "text-amber-400"}>{timelineProg.pagado}</p>
                  </div>
                )}
                {timelineProg.credito && (
                  <div>
                    <p className="text-gray-600 mb-0.5">Crédito</p>
                    <p className="text-white">{timelineProg.credito}</p>
                  </div>
                )}
                {timelineProg.exhibiciones && (
                  <div className="col-span-2 border-t border-[#3A3A3A] pt-2.5 mt-1">
                    <p className="text-gray-600 mb-1.5 font-semibold">{timelineProg.exhibiciones === "2" ? "Pago en 2 exhibiciones" : "Fecha de pago"}</p>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-2">
                      <div>
                        <p className="text-gray-600 mb-0.5">{timelineProg.exhibiciones === "2" ? "Exhibición 1 — Fecha" : "Fecha"}</p>
                        <p className="text-white">{timelineProg.fechaPago || "—"}</p>
                      </div>
                      <div>
                        <p className="text-gray-600 mb-0.5">{timelineProg.exhibiciones === "2" ? "Exhibición 1 — Método" : "Método"}</p>
                        <p className="text-white">{timelineProg.metodoPago || "—"}</p>
                      </div>
                      {timelineProg.exhibiciones === "2" && (
                        <>
                          {timelineProg.montoPagado != null && (
                            <div>
                              <p className="text-gray-600 mb-0.5">Exhibición 1 — Monto</p>
                              <p className="text-white">${timelineProg.montoPagado.toLocaleString("es-MX")}</p>
                            </div>
                          )}
                          {timelineProg.montoPago2 != null && (
                            <div>
                              <p className="text-gray-600 mb-0.5">Exhibición 2 — Monto</p>
                              <p className="text-white">${timelineProg.montoPago2.toLocaleString("es-MX")}</p>
                            </div>
                          )}
                          <div>
                            <p className="text-gray-600 mb-0.5">Exhibición 2 — Fecha</p>
                            <p className="text-white">{timelineProg.fechaPago2 || "—"}</p>
                          </div>
                          <div>
                            <p className="text-gray-600 mb-0.5">Exhibición 2 — Método</p>
                            <p className="text-white">{timelineProg.metodoPago2 || "—"}</p>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>
              {(timelineProg.kiloFibra || timelineProg.m3Imper || timelineProg.tuberiaExtra || timelineProg.permisosOC) && (
                <div className="border-t border-[#3A3A3A] pt-2.5">
                  <p className="text-gray-600 mb-1.5">Extras (costos adicionales)</p>
                  <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-xs">
                    {timelineProg.kiloFibra != null && timelineProg.kiloFibra > 0 && (
                      <div className="flex justify-between"><span className="text-gray-500">Fibra</span><span className="text-white font-medium">${timelineProg.kiloFibra}/kg/m³</span></div>
                    )}
                    {timelineProg.m3Imper != null && timelineProg.m3Imper > 0 && (
                      <div className="flex justify-between"><span className="text-gray-500">Impermeabilizante</span><span className="text-white font-medium">${timelineProg.m3Imper}/m³</span></div>
                    )}
                    {timelineProg.tuberiaExtra != null && timelineProg.tuberiaExtra > 0 && (
                      <div className="flex justify-between"><span className="text-gray-500">Tubería extra</span><span className="text-white font-medium">${timelineProg.tuberiaExtra}</span></div>
                    )}
                    {timelineProg.permisosOC != null && timelineProg.permisosOC > 0 && (
                      <div className="flex justify-between"><span className="text-gray-500">Permisos OC</span><span className="text-white font-medium">${timelineProg.permisosOC}/m³</span></div>
                    )}
                  </div>
                </div>
              )}
              {timelineProg.extras && (
                <div className="border-t border-[#3A3A3A] pt-2.5">
                  <p className="text-gray-600 mb-0.5">Notas extras</p>
                  <p className="text-gray-300">{timelineProg.extras}</p>
                </div>
              )}
              {Array.isArray(timelineProg.choferes) && (timelineProg.choferes as unknown[]).length > 0 && (
                <div className="border-t border-[#3A3A3A] pt-2.5">
                  <p className="text-gray-600 mb-1">Choferes / Unidades asignadas</p>
                  <div className="space-y-1">
                    {(timelineProg.choferes as { nombre?: string; unidad?: string; m3?: number }[]).map((c, i) => (
                      <p key={i} className="text-gray-300">
                        {c.nombre || `Chofer ${i + 1}`}{c.unidad ? ` · ${c.unidad}` : ""}{c.m3 ? ` · ${c.m3} m³` : ""}
                      </p>
                    ))}
                  </div>
                </div>
              )}
              {timelineProg.notas && (
                <div className="border-t border-[#3A3A3A] pt-2.5">
                  <p className="text-gray-600 mb-0.5">Notas generales</p>
                  <p className="text-gray-300">{timelineProg.notas}</p>
                </div>
              )}
              {timelineProg.vehiculoSamsaraId && (
                <div className="border-t border-[#3A3A3A] pt-2.5">
                  <p className="text-gray-600 mb-0.5">Unidad Samsara</p>
                  <p className="text-white font-mono">{timelineProg.vehiculoSamsaraId}</p>
                </div>
              )}
            </div>

            {/* Timeline de fases */}
            <div className="space-y-0">
              {(timelineProg.historial ?? [{ fase: "Creado", fecha: "", usuario: timelineProg.vendedor }]).map((entry, i) => {
                const isLast = i === (timelineProg.historial?.length ?? 1) - 1;
                const color = entry.fase === "Entregado" ? "text-emerald-400 border-emerald-500" :
                  entry.fase === "Cancelado" ? "text-red-400 border-red-500" :
                  entry.fase === "En camino" ? "text-blue-400 border-blue-500" : "text-amber-400 border-amber-500";
                return (
                  <div key={i} className="flex gap-4">
                    <div className="flex flex-col items-center">
                      <div className={`w-7 h-7 rounded-full border-2 flex items-center justify-center shrink-0 bg-[#1A1A1A] ${color}`}>
                        <div className="w-2 h-2 rounded-full bg-current" />
                      </div>
                      {!isLast && <div className="w-0.5 flex-1 bg-[#3A3A3A] my-1" />}
                    </div>
                    <div className={`pb-4 ${isLast ? "" : ""}`}>
                      <p className={`text-sm font-semibold ${color.split(" ")[0]}`}>{entry.fase}</p>
                      {entry.fecha && <p className="text-xs text-gray-600 mt-0.5">{new Date(entry.fecha).toLocaleString("es-MX", { dateStyle: "short", timeStyle: "short" })}</p>}
                      {entry.usuario && <p className="text-xs text-gray-600">{entry.usuario}</p>}
                      {entry.nota && (
                        <div className="mt-1.5 bg-[#242424] border border-[#3A3A3A] rounded-lg px-3 py-2">
                          <p className="text-xs text-gray-300">{entry.nota}</p>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
              {/* Fase futura Samsara */}
              <div className="flex gap-4 opacity-30">
                <div className="flex flex-col items-center">
                  <div className="w-7 h-7 rounded-full border-2 border-dashed border-gray-600 flex items-center justify-center shrink-0">
                    <div className="w-2 h-2 rounded-full bg-gray-600" />
                  </div>
                </div>
                <div>
                  <p className="text-sm font-semibold text-gray-500">GPS en tiempo real</p>
                  <p className="text-xs text-gray-600">Proximamente · Integracion Samsara</p>
                </div>
              </div>
            </div>

            {timelineProg.notasAcceso && (
              <div className="bg-orange-500/5 border border-orange-500/20 rounded-xl p-3">
                <p className="text-xs font-semibold text-orange-400 mb-1 flex items-center gap-1.5">
                  <AlertTriangle size={11} /> Notas de acceso
                </p>
                <p className="text-xs text-gray-300">{timelineProg.notasAcceso}</p>
              </div>
            )}
          </div>
        </div>
      )}

      <PedidoDrawer
        open={showDrawer}
        prog={editing}
        clientesList={clientesList}
        obrasData={obrasData}
        rawClientes={rawClientes}
        operadoresList={operadoresList}
        vendedorNombre={vendedorNombre}
        onClose={() => { setShowDrawer(false); setEditing(null); }}
        onSave={handleSave}
        onSaveCliente={handleSaveCliente}
        onSaveObra={(cliente, nombre, direccion) => void autoSaveObra(cliente, nombre, direccion)}
      />


    </div>
  );
}
