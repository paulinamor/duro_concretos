"use client";

import { useEffect, useMemo, useState } from "react";
import { usePlantaSync } from "@/lib/usePlantaSync";
import { AlertTriangle, ArrowLeft, CheckCircle2, ChevronRight, FileSpreadsheet, GitMerge, Link2, Loader2, Pencil, Plus, Search, Shield, Trash2, X, XCircle } from "lucide-react";
import type { SolicitudAutorizacion } from "@/lib/db";
import type { ConcreteReceipt } from "@/lib/concreteReceipts";
import { calculateConcreteReceiptTotal } from "@/lib/concreteReceipts";
import type { RemisionDespacho } from "@/app/(dashboard)/ventas/remisiones/page";
import AppSelect from "@/components/AppSelect";
import { upsertDocument, deleteDocument, getCollectionDocs, COLLECTIONS, subscribeToCollection, where } from "@/lib/db";
import { currency } from "@/lib/formatters";
import { filterByPlanta, withPlantaTag, getStoredSession } from "@/lib/auth";
import { todayCST } from "@/lib/dateUtils";
import { notificarAutorizadores } from "@/lib/notificaciones";
import PlantaRequired from "@/components/PlantaRequired";

// ─── Types ────────────────────────────────────────────────────────────────────

interface ClienteDoc {
  id: string;
  razonSocial: string;
  nombreComercial?: string;
}

interface Pago {
  id: string;
  fecha: string;
  cliente: string;
  clienteId?: string;
  cantidad: number;
  tipoPago: string;
  banco: string;
  anticipo: boolean;
  observaciones: string;
  abonos: AbonoAplicado[];
  saldoAplicado: number;
  planta?: string;
  creadoEn: string;
  _isRecibo?: boolean;
}

interface AbonoAplicado {
  programacionId: string;
  folio: string;
  monto: number;
}

interface Prog {
  id: string;
  dia: string;
  cliente: string;
  folio?: string;
  total: number | null;
  montoPagado: number | null;
  nombreObra?: string;
  planta?: string;
  origenRecibo?: boolean;
  reciboId?: string;
  reciboFolio?: string;
  recibo?: string;
  recibos?: string[];
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function norm(s?: string | null) {
  return (s ?? "").trim().toUpperCase().replace(/\s+/g, " ");
}
function fmtDate(iso: string) {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-");
  const M = ["","Ene","Feb","Mar","Abr","May","Jun","Jul","Ago","Sep","Oct","Nov","Dic"];
  return `${d}-${M[parseInt(m)]}-${y}`;
}
function saldoPendiente(p: Prog) {
  return Math.max(0, (p.total ?? 0) - (p.montoPagado ?? 0));
}

const METODOS = ["Cheque", "Efectivo", "Tarjeta", "Transferencia"] as const;
const BANCOS  = ["Banamex", "Banregio", "BBVA", "HSBC", "Otro", "Santander"] as const;

type View = "list" | "new" | "detail";

interface DiscrepanciaAbono {
  id: string;
  folio: string;
  cliente: string;
  nombreObra?: string;
  actual: number;
  correcto: number;
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function CobrosPage() {
  const syncKey = usePlantaSync();
  const [pagos, setPagos]           = useState<Pago[]>([]);
  const [progs, setProgs]           = useState<Prog[]>([]);
  const [clientesList, setClientesList] = useState<ClienteDoc[]>([]);
  const [loading, setLoading]       = useState(true);
  const [view, setView]             = useState<View>("list");
  const [selected, setSelected]     = useState<Pago | null>(null);

  const [pagoAElim, setPagoAElim]   = useState<Pago | null>(null);
  const [eliminando, setEliminando] = useState(false);
  const [prefillClienteId, setPrefillClienteId]       = useState<string | null>(null);
  const [prefillClienteNombre, setPrefillClienteNombre] = useState<string>("");
  const [editPago, setEditPago]     = useState<Pago | null>(null);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [solicitudesPagos, setSolicitudesPagos] = useState<SolicitudAutorizacion[]>([]);
  const [reconcilPreview, setReconcilPreview] = useState<DiscrepanciaAbono[] | null>(null);
  const [aplicandoReconcil, setAplicandoReconcil] = useState(false);
  useEffect(() => {
    const session = getStoredSession();
    setIsSuperAdmin(session?.email?.toLowerCase() === "leonardo@lpsoft.mx");
  }, []);

  // Recibos de concreto globales — para calcular saldo correcto en el landing
  const [todosRecibos, setTodosRecibos]     = useState<ConcreteReceipt[]>([]);

  // Estado de Cuenta por cliente
  const [cuentaCliente, setCuentaCliente]   = useState("");
  const [cuentaRecibos, setCuentaRecibos]   = useState<ConcreteReceipt[]>([]);
  const [cuentaRemisiones, setCuentaRemisiones] = useState<RemisionDespacho[]>([]);
  const [cuentaAllProgs, setCuentaAllProgs] = useState<Prog[]>([]);  // todas plantas
  const [cuentaAllPagos, setCuentaAllPagos] = useState<Pago[]>([]);  // todas plantas
  const [cuentaLoading, setCuentaLoading]   = useState(false);
  const [cuentaTab, setCuentaTab]           = useState<"entregas" | "remisiones" | "programaciones" | "pagos">("entregas");
  const [saldarRemision, setSaldarRemision] = useState<RemisionDespacho | null>(null);

  useEffect(() => {
    let loadedPagos = false;
    let loadedProgs = false;
    let loadedClientes = false;
    function checkDone() {
      if (loadedPagos && loadedProgs && loadedClientes) setLoading(false);
    }

    // Server-side planta filter for Pesquería — Allende/Todas still do client-side filter
    const planta = getStoredSession()?.planta;
    const plantaQ = planta === "Pesquería" ? [where("planta", "==", "Pesquería")] : [];

    const unsubPagos = subscribeToCollection<Pago>(COLLECTIONS.pagos, (docs) => {
      if (!loadedPagos) { loadedPagos = true; checkDone(); }
      setPagos(filterByPlanta(docs).sort((a, b) => (b.fecha ?? "").localeCompare(a.fecha ?? "")));
    }, plantaQ, () => { if (!loadedPagos) { loadedPagos = true; checkDone(); } });
    const unsubProgs = subscribeToCollection<Prog>(COLLECTIONS.programaciones, (docs) => {
      if (!loadedProgs) { loadedProgs = true; checkDone(); }
      setProgs(filterByPlanta(docs));
    }, plantaQ, () => { if (!loadedProgs) { loadedProgs = true; checkDone(); } });

    getCollectionDocs<ClienteDoc>(COLLECTIONS.clientes).then((cl) => {
      loadedClientes = true;
      checkDone();
      setClientesList(cl.sort((a, b) => (a.razonSocial ?? "").localeCompare(b.razonSocial ?? "", "es")));
    }).catch(() => { loadedClientes = true; checkDone(); });

    // Carga en background — recibos de concreto para calcular saldo real en el landing
    getCollectionDocs<ConcreteReceipt & { receiptNumber?: number }>(COLLECTIONS.remisiones).then((docs) => {
      setTodosRecibos(
        filterByPlanta(docs).filter(
          (d) => typeof d.receiptNumber === "number" && d.receiptNumber >= 1
        ) as ConcreteReceipt[]
      );
    });

    // Cargar solicitudes de edición de pagos pendientes
    getCollectionDocs<SolicitudAutorizacion>(COLLECTIONS.solicitudesAutorizacion, [
      where("tipo", "==", "editar_pago"),
    ]).then((docs) => {
      setSolicitudesPagos(
        docs
          .filter((d) => d.status === "pendiente")
          .sort((a, b) => (b.creadoEn ?? "").localeCompare(a.creadoEn ?? ""))
      );
    });

    return () => { unsubPagos(); unsubProgs(); };
  }, [syncKey]);


  function onPagoCreated(pago: Pago, progUpdates?: { id: string; montoPagado: number }[]) {
    setPagos((prev) => [pago, ...prev].sort((a, b) => b.fecha.localeCompare(a.fecha)));
    if (progUpdates?.length) {
      setProgs((prev) => prev.map((p) => {
        const upd = progUpdates.find((u) => u.id === p.id);
        return upd ? { ...p, montoPagado: upd.montoPagado } : p;
      }));
    }
    setSelected(pago);
    setView("detail");
  }

  async function handleEliminar(pago: Pago) {
    setEliminando(true);
    try {
      // Revertir montoPagado en cada programación afectada
      await Promise.all(
        pago.abonos.map(async (abono) => {
          const prog = progs.find((p) => p.id === abono.programacionId);
          if (!prog) return;
          const nuevo = Math.max(0, (prog.montoPagado ?? 0) - abono.monto);
          await upsertDocument(COLLECTIONS.programaciones, abono.programacionId, { montoPagado: nuevo });
          setProgs((prev) => prev.map((p) => p.id === abono.programacionId ? { ...p, montoPagado: nuevo } : p));
        })
      );
      await deleteDocument(COLLECTIONS.pagos, pago.id, `Pago eliminado: ${pago.id} — ${pago.cliente ?? ""}`);
      setPagos((prev) => prev.filter((p) => p.id !== pago.id));
      setPagoAElim(null);
      window.dispatchEvent(new CustomEvent("duro:toast", { detail: { type: "success", message: "Pago eliminado correctamente." } }));
    } catch (err) {
      console.error("handleEliminar:", err);
      window.dispatchEvent(new CustomEvent("duro:toast", { detail: { type: "error", message: "Error al eliminar el pago. Intenta de nuevo." } }));
    } finally {
      setEliminando(false);
    }
  }

  async function handleSolicitarEditPago(
    pago: Pago,
    propuestos: { fecha?: string; cantidad?: number; tipoPago?: string; banco?: string; observaciones?: string },
    motivo: string,
  ) {
    const session = getStoredSession();
    if (isSuperAdmin) {
      await upsertDocument(COLLECTIONS.pagos, pago.id, propuestos);
      setPagos((prev) => prev.map((p) => p.id === pago.id ? { ...p, ...propuestos } : p));
      window.dispatchEvent(new CustomEvent("duro:toast", { detail: { type: "success", message: "Pago actualizado." } }));
    } else {
      const id = `sa-pago-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const sol: SolicitudAutorizacion = {
        tipo: "editar_pago",
        documentoId: pago.id,
        camposActuales: { fecha: pago.fecha, cantidad: pago.cantidad, tipoPago: pago.tipoPago, banco: pago.banco, observaciones: pago.observaciones },
        camposPropuestos: propuestos,
        materialLabel: `Pago ${pago.cliente} — ${currency(pago.cantidad)}`,
        motivo,
        solicitanteNombre: session?.name ?? session?.email ?? "—",
        solicitanteEmail: session?.email ?? "",
        status: "pendiente",
        creadoEn: new Date().toISOString(),
      };
      await upsertDocument(COLLECTIONS.solicitudesAutorizacion, id, sol);
      setSolicitudesPagos((prev) => [{ ...sol, id }, ...prev]);
      void notificarAutorizadores({
        solicitudId: id,
        titulo: "Solicitud: edición de pago",
        detalle: `${session?.name ?? session?.email ?? "Un usuario"} solicita editar ${sol.materialLabel}.`,
      });
      window.dispatchEvent(new CustomEvent("duro:toast", { detail: { type: "success", message: "Solicitud enviada. Pendiente de autorización." } }));
    }
    setEditPago(null);
  }

  async function handleAprobarpagosol(sol: SolicitudAutorizacion) {
    if (!sol.id || !sol.documentoId) return;
    try {
      await upsertDocument(COLLECTIONS.pagos, sol.documentoId, sol.camposPropuestos as Record<string, unknown>);
      setPagos((prev) => prev.map((p) => p.id === sol.documentoId ? { ...p, ...sol.camposPropuestos } : p));
      const upd = { status: "aprobada" as const, resueltoPor: getStoredSession()?.email ?? "", resueltaEn: new Date().toISOString() };
      await upsertDocument(COLLECTIONS.solicitudesAutorizacion, sol.id, upd);
      setSolicitudesPagos((prev) => prev.map((s) => s.id === sol.id ? { ...s, ...upd } : s));
      window.dispatchEvent(new CustomEvent("duro:toast", { detail: { type: "success", message: "Edición de pago aprobada." } }));
    } catch (err) {
      console.error("handleAprobarpagosol:", err);
      window.dispatchEvent(new CustomEvent("duro:toast", { detail: { type: "error", message: "Error al aprobar la solicitud. Intenta de nuevo." } }));
    }
  }

  async function handleRechazarPagosol(sol: SolicitudAutorizacion) {
    if (!sol.id) return;
    const upd = { status: "rechazada" as const, resueltoPor: getStoredSession()?.email ?? "", resueltaEn: new Date().toISOString() };
    await upsertDocument(COLLECTIONS.solicitudesAutorizacion, sol.id, upd);
    setSolicitudesPagos((prev) => prev.map((s) => s.id === sol.id ? { ...s, ...upd } : s));
    window.dispatchEvent(new CustomEvent("duro:toast", { detail: { type: "info", message: "Solicitud rechazada." } }));
  }

  function onAbonosUpdated(updated: Pago, progUpdates: { id: string; montoPagado: number }[]) {
    setPagos((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    setSelected(updated);
    setProgs((prev) =>
      prev.map((pr) => {
        const upd = progUpdates.find((u) => u.id === pr.id);
        return upd ? { ...pr, montoPagado: upd.montoPagado } : pr;
      }),
    );
  }

  async function handleMergeClientes(fuentes: string[], canonico: string) {
    const sources = fuentes.filter((f) => norm(f) !== norm(canonico));
    if (sources.length === 0) return;

    try {
      const updates: Promise<void>[] = [];

      progs
        .filter((p) => sources.some((s) => norm(p.cliente) === norm(s)))
        .forEach((p) => updates.push(upsertDocument(COLLECTIONS.programaciones, p.id, { cliente: canonico })));

      pagos
        .filter((p) => sources.some((s) => norm(p.cliente) === norm(s)))
        .forEach((p) => updates.push(upsertDocument(COLLECTIONS.pagos, p.id, { cliente: canonico })));

      // Fetch all remisiones (recibos + despachos) for each source and update
      const fetches = await Promise.all(
        sources.map((src) => getCollectionDocs<{ id?: string }>(COLLECTIONS.remisiones, [where("cliente", "==", src)]))
      );
      fetches.flat().forEach((d) => {
        if (d.id) updates.push(upsertDocument(COLLECTIONS.remisiones, d.id, { cliente: canonico }));
      });

      await Promise.all(updates);

      setTodosRecibos((prev) =>
        prev.map((r) => (sources.some((s) => norm(r.cliente) === norm(s)) ? { ...r, cliente: canonico } : r))
      );
      window.dispatchEvent(new CustomEvent("duro:toast", { detail: { type: "success", message: `Clientes unificados en "${canonico}".` } }));
    } catch (err) {
      console.error("handleMergeClientes:", err);
      window.dispatchEvent(new CustomEvent("duro:toast", { detail: { type: "error", message: "Error al unificar clientes. Intenta de nuevo." } }));
    }
  }

  async function handleReconciliarAbonos() {
    // Solo calcula diferencias y abre el modal de vista previa — sin escribir a Firestore
    const reconMap = new Map<string, number>();
    for (const pago of pagos) {
      for (const abono of pago.abonos ?? []) {
        if (!abono.programacionId) continue;
        reconMap.set(abono.programacionId, parseFloat(((reconMap.get(abono.programacionId) ?? 0) + abono.monto).toFixed(2)));
      }
    }
    const diff: DiscrepanciaAbono[] = [];
    for (const prog of progs) {
      const correcto = reconMap.get(prog.id) ?? 0;
      const actual   = prog.montoPagado ?? 0;
      if (Math.abs(actual - correcto) > 0.001) {
        diff.push({
          id: prog.id,
          folio: prog.folio || prog.id.slice(-8),
          cliente: prog.cliente,
          nombreObra: prog.nombreObra,
          actual,
          correcto,
        });
      }
    }
    if (diff.length === 0) {
      window.dispatchEvent(new CustomEvent("duro:toast", { detail: { type: "success", message: "Todo consistente — no hay discrepancias en los abonos." } }));
      return;
    }
    setReconcilPreview(diff);
  }

  async function handleConfirmarReconciliacion(diff: DiscrepanciaAbono[]) {
    setAplicandoReconcil(true);
    try {
      await Promise.all(diff.map((d) =>
        upsertDocument(COLLECTIONS.programaciones, d.id, { montoPagado: d.correcto })
      ));
      setProgs((prev) => prev.map((p) => {
        const d = diff.find((x) => x.id === p.id);
        return d ? { ...p, montoPagado: d.correcto } : p;
      }));
      setReconcilPreview(null);
      window.dispatchEvent(new CustomEvent("duro:toast", { detail: { type: "success", message: `Reconciliación completa — ${diff.length} programación${diff.length !== 1 ? "es" : ""} corregida${diff.length !== 1 ? "s" : ""}.` } }));
    } finally {
      setAplicandoReconcil(false);
    }
  }

  async function handleVincularCliente(nombre: string, clienteId: string, newDoc?: ClienteDoc) {
    const progTargets = progs.filter((p) => norm(p.cliente) === norm(nombre));
    const pagoTargets = pagos.filter((p) => norm(p.cliente) === norm(nombre));
    await Promise.all([
      ...progTargets.map((p) => upsertDocument(COLLECTIONS.programaciones, p.id, { clienteId })),
      ...pagoTargets.map((p) => upsertDocument(COLLECTIONS.pagos, p.id, { clienteId })),
    ]);
    const rems = await getCollectionDocs<{ id?: string }>(COLLECTIONS.remisiones, [where("cliente", "==", nombre)]);
    await Promise.all(rems.filter((r) => r.id).map((r) => upsertDocument(COLLECTIONS.remisiones, r.id!, { clienteId })));
    setProgs((prev) => prev.map((p) => norm(p.cliente) === norm(nombre) ? { ...p, clienteId } : p));
    setPagos((prev) => prev.map((p) => norm(p.cliente) === norm(nombre) ? { ...p, clienteId } : p));
    if (newDoc) {
      setClientesList((prev) => [...prev, newDoc].sort((a, b) => a.razonSocial.localeCompare(b.razonSocial, "es")));
    }
    window.dispatchEvent(new CustomEvent("duro:toast", { detail: { type: "success", message: "Cliente vinculado al CRM correctamente." } }));
  }

  async function loadCuentaCliente(nombre: string) {
    setCuentaCliente(nombre);
    setCuentaRecibos([]);
    setCuentaRemisiones([]);
    setCuentaAllProgs([]);
    setCuentaAllPagos([]);
    if (!nombre) return;
    setCuentaLoading(true);
    try {
      // Recibos/remisiones guardan cliente en MAYÚSCULAS; progs/pagos pueden tener case diferente.
      // Buscamos ambas variantes en una sola pasada sin índice compuesto.
      const nameU = nombre.trim().toUpperCase().replace(/\s+/g, " ");
      const variants = [nombre];
      if (nameU !== nombre) variants.push(nameU);

      // Carga en paralelo: remisiones/recibos + programaciones (todas plantas) + pagos (todas plantas)
      const [allRemisResults, allProgResults, allPagosResults] = await Promise.all([
        Promise.all(variants.map((v) =>
          getCollectionDocs<ConcreteReceipt & RemisionDespacho & { tipo?: string; receiptNumber?: number }>(
            COLLECTIONS.remisiones, [where("cliente", "==", v)]
          )
        )),
        Promise.all(variants.map((v) =>
          getCollectionDocs<Prog>(COLLECTIONS.programaciones, [where("cliente", "==", v)])
        )),
        Promise.all(variants.map((v) =>
          getCollectionDocs<Pago>(COLLECTIONS.pagos, [where("cliente", "==", v)])
        )),
      ]);

      const dedup = <T extends { id: string }>(arr: T[]): T[] => {
        const seen = new Set<string>();
        return arr.filter((d) => { if (seen.has(d.id)) return false; seen.add(d.id); return true; });
      };

      const allDocs    = dedup(allRemisResults.flat());
      const allProgs   = dedup(allProgResults.flat());
      const allPagosC  = dedup(allPagosResults.flat());

      const recibos = allDocs.filter((r) => typeof r.receiptNumber === "number" && r.receiptNumber >= 1) as unknown as ConcreteReceipt[];
      const remisiones = allDocs.filter((r) => r.tipo === "despacho") as unknown as RemisionDespacho[];
      setCuentaRecibos(recibos.sort((a, b) => b.receiptNumber - a.receiptNumber));
      const fToMs = (f: string) => { const [d, m, y] = f.split("/").map(Number); return new Date(y, m - 1, d).getTime(); };
      setCuentaRemisiones(remisiones.sort((a, b) => fToMs(b.fecha) - fToMs(a.fecha)));
      setCuentaAllProgs(allProgs.filter((p) => !p.origenRecibo).sort((a, b) => (b.dia ?? "").localeCompare(a.dia ?? "")));
      setCuentaAllPagos(allPagosC.sort((a, b) => (b.fecha ?? "").localeCompare(a.fecha ?? "")));
    } catch (e) {
      console.error("loadCuentaCliente:", e);
    } finally {
      setCuentaLoading(false);
    }
  }

  async function handleDeleteRecibo(r: ConcreteReceipt) {
    await deleteDocument(COLLECTIONS.remisiones, r.id!, `Recibo eliminado desde cobros: ${r.id} — ${r.cliente ?? ""}`);
    setCuentaRecibos((prev) => prev.filter((x) => x.id !== r.id));
    setTodosRecibos((prev) => prev.filter((x) => x.id !== r.id));
  }

  function handleSaldarRemision(remision: RemisionDespacho, data: { montoPagado: number; fechaPago: string; metodoPago: string }) {
    const updated = { ...remision, pagado: true, ...data };
    upsertDocument(COLLECTIONS.remisiones, remision.id!, { pagado: true, montoPagado: data.montoPagado, fechaPago: data.fechaPago, metodoPago: data.metodoPago })
      .then(() => setCuentaRemisiones((prev) => prev.map((r) => r.id === remision.id ? updated : r)))
      .catch(console.error);
    setSaldarRemision(null);
  }

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <div className="w-6 h-6 rounded-full border-2 border-[#CC2229] border-t-transparent animate-spin" />
    </div>
  );

  if (view === "new") return (
    <NuevoPagoView
      clientesList={clientesList}
      progs={progs}
      prefillClienteId={prefillClienteId ?? undefined}
      prefillClienteNombre={prefillClienteNombre || undefined}
      onBack={() => { setView("list"); setPrefillClienteId(null); setPrefillClienteNombre(""); }}
      onCreated={onPagoCreated}
    />
  );

  if (view === "detail" && selected) return (
    <DetallePagoView pago={selected} progs={progs} onBack={() => setView("list")} onUpdated={onAbonosUpdated} />
  );

  function exportXLSX() {
    const XLSX = require("xlsx");
    const rows = pagos.map((p) => ({
      Folio: p.id,
      Fecha: p.fecha,
      Cliente: p.cliente,
      Total: p.cantidad,
      "Saldo aplicado": p.saldoAplicado,
      Pendiente: Math.max(0, p.cantidad - p.saldoAplicado),
      "Tipo de pago": p.tipoPago,
      Banco: p.banco,
      Observaciones: p.observaciones,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Cobros");
    XLSX.writeFile(wb, "cobros.xlsx");
  }

  // ── LIST ──────────────────────────────────────────────────────────────────
  return (
    <div className="max-w-6xl mx-auto px-4 py-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Cobros</h1>
          <p className="text-xs text-gray-400 mt-0.5">Estado de cuenta por cliente</p>
        </div>
        <button onClick={exportXLSX} disabled={pagos.length === 0}
          className="flex items-center gap-2 border border-gray-200 bg-white px-3 py-2 text-sm text-gray-600 hover:border-emerald-500/50 hover:text-emerald-600 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer">
          <FileSpreadsheet size={15} /> Excel
        </button>
      </div>

      <CuentaClienteView
        clientesList={clientesList}
        progs={progs}
        pagos={pagos}
        todosRecibos={todosRecibos}
        cuentaCliente={cuentaCliente}
        cuentaRecibos={cuentaRecibos}
        cuentaRemisiones={cuentaRemisiones}
        cuentaAllProgs={cuentaAllProgs}
        cuentaAllPagos={cuentaAllPagos}
        cuentaLoading={cuentaLoading}
        cuentaTab={cuentaTab}
        onSelectCliente={(n) => { loadCuentaCliente(n); setCuentaTab("entregas"); }}
        onCuentaTab={setCuentaTab}
        onNuevoPago={(cid, nombre) => { setPrefillClienteId(cid); setPrefillClienteNombre(nombre ?? ""); setView("new"); }}
        onSaldarRemision={setSaldarRemision}
        onMerge={handleMergeClientes}
        isSuperAdmin={isSuperAdmin}
        solicitudesPagos={solicitudesPagos}
        onEditPago={setEditPago}
        onDetallePago={(p) => { setSelected(p); setView("detail"); }}
        onEliminarPago={setPagoAElim}
        onAprobarpagosol={handleAprobarpagosol}
        onRechazarPagosol={handleRechazarPagosol}
        onVincular={handleVincularCliente}
        onDeleteRecibo={handleDeleteRecibo}
        onReconciliar={handleReconciliarAbonos}
      />
      {saldarRemision && (
        <SaldarRemisionModal
          remision={saldarRemision}
          onClose={() => setSaldarRemision(null)}
          onConfirm={(data) => handleSaldarRemision(saldarRemision, data)}
        />
      )}

      {/* Modal editar pago */}
      {editPago && (
        <EditPagoModal
          pago={editPago}
          isSuperAdmin={isSuperAdmin}
          onClose={() => setEditPago(null)}
          onSubmit={handleSolicitarEditPago}
        />
      )}

      {/* Modal confirmación eliminar */}
      {pagoAElim && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => !eliminando && setPagoAElim(null)} />
          <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden" style={{ colorScheme: 'light' }}>
            <div className="bg-red-50 px-6 py-5 flex items-start gap-3">
              <AlertTriangle size={18} className="text-red-500 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-gray-900">Eliminar pago</p>
                <p className="text-xs text-gray-500 mt-1">
                  Pago de <strong>{pagoAElim.cliente}</strong> por <strong>{currency(pagoAElim.cantidad)}</strong> del {fmtDate(pagoAElim.fecha)}
                </p>
                {pagoAElim.abonos.length > 0 && (
                  <p className="text-xs text-red-600 mt-2 font-medium">
                    Este pago tiene {pagoAElim.abonos.length} abono{pagoAElim.abonos.length > 1 ? "s" : ""} aplicado{pagoAElim.abonos.length > 1 ? "s" : ""}. El saldo de las remisiones se revertirá automáticamente.
                  </p>
                )}
              </div>
            </div>
            <div className="px-6 py-4 flex gap-3">
              <button onClick={() => setPagoAElim(null)} disabled={eliminando}
                className="flex-1 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-600 hover:bg-gray-50 cursor-pointer transition-colors font-medium disabled:opacity-50">
                Cancelar
              </button>
              <button onClick={() => handleEliminar(pagoAElim)} disabled={eliminando}
                className="flex-1 py-2.5 rounded-xl bg-red-600 text-white text-sm font-semibold hover:bg-red-700 cursor-pointer transition-colors disabled:opacity-60 flex items-center justify-center gap-2">
                {eliminando ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                {eliminando ? "Eliminando…" : "Eliminar"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal vista previa reconciliación */}
      {reconcilPreview && (
        <ReconciliacionModal
          diff={reconcilPreview}
          aplicando={aplicandoReconcil}
          onClose={() => setReconcilPreview(null)}
          onConfirmar={() => handleConfirmarReconciliacion(reconcilPreview)}
        />
      )}
    </div>
  );
}

// ─── Reconciliación Modal ────────────────────────────────────────────────────

function ReconciliacionModal({
  diff, aplicando, onClose, onConfirmar,
}: {
  diff: DiscrepanciaAbono[];
  aplicando: boolean;
  onClose: () => void;
  onConfirmar: () => void;
}) {
  const aumentos  = diff.filter((d) => d.correcto > d.actual);
  const reducciones = diff.filter((d) => d.correcto < d.actual);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => !aplicando && onClose()} />
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden" style={{ colorScheme: "light" }}>
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-sm font-bold text-gray-900">Vista previa — Reconciliación de abonos</h2>
            <p className="text-xs text-gray-400 mt-0.5">
              {diff.length} programación{diff.length !== 1 ? "es" : ""} con discrepancia ·{" "}
              {aumentos.length > 0 && <span className="text-green-700">{aumentos.length} corrección{aumentos.length !== 1 ? "es" : ""} al alza</span>}
              {aumentos.length > 0 && reducciones.length > 0 && " · "}
              {reducciones.length > 0 && <span className="text-amber-700">{reducciones.length} reducción{reducciones.length !== 1 ? "es" : ""}</span>}
            </p>
          </div>
          <button onClick={() => !aplicando && onClose()} className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-xl cursor-pointer transition-colors">
            <X size={16} />
          </button>
        </div>

        {/* Tabla */}
        <div className="overflow-y-auto flex-1">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-gray-50/95 backdrop-blur-sm">
              <tr className="border-b border-gray-100">
                <th className="px-4 py-2.5 text-left text-gray-400 font-semibold uppercase tracking-wide">Cliente</th>
                <th className="px-4 py-2.5 text-left text-gray-400 font-semibold uppercase tracking-wide">Folio / Obra</th>
                <th className="px-4 py-2.5 text-right text-gray-400 font-semibold uppercase tracking-wide">Actual</th>
                <th className="px-4 py-2.5 text-right text-gray-400 font-semibold uppercase tracking-wide">Correcto</th>
                <th className="px-4 py-2.5 text-right text-gray-400 font-semibold uppercase tracking-wide">Cambio</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {diff.map((d) => {
                const delta = d.correcto - d.actual;
                const sube  = delta > 0;
                return (
                  <tr key={d.id} className="hover:bg-gray-50/50 transition-colors">
                    <td className="px-4 py-2.5 font-medium text-gray-800">{d.cliente}</td>
                    <td className="px-4 py-2.5">
                      <p className="font-semibold text-gray-700">{d.folio}</p>
                      {d.nombreObra && <p className="text-gray-400 truncate max-w-[180px]">{d.nombreObra}</p>}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-gray-500">{currency(d.actual)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums font-semibold text-gray-900">{currency(d.correcto)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      <span className={`font-bold ${sube ? "text-green-600" : "text-amber-600"}`}>
                        {sube ? "+" : ""}{currency(delta)}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-gray-100 flex gap-3 shrink-0 bg-gray-50/50">
          <button onClick={() => !aplicando && onClose()} disabled={aplicando}
            className="flex-1 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-600 hover:bg-gray-100 cursor-pointer transition-colors font-medium disabled:opacity-50">
            Cancelar
          </button>
          <button onClick={onConfirmar} disabled={aplicando}
            className="flex-1 py-2.5 rounded-xl bg-[#CC2229] text-white text-sm font-semibold hover:bg-[#B01E24] disabled:opacity-60 cursor-pointer transition-colors flex items-center justify-center gap-2">
            {aplicando ? <><Loader2 size={14} className="animate-spin" /> Aplicando…</> : <><CheckCircle2 size={14} /> Aplicar {diff.length} cambio{diff.length !== 1 ? "s" : ""}</>}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Saldar Remisión Modal ────────────────────────────────────────────────────

function SaldarRemisionModal({
  remision, onClose, onConfirm,
}: {
  remision: RemisionDespacho;
  onClose: () => void;
  onConfirm: (data: { montoPagado: number; fechaPago: string; metodoPago: string }) => void;
}) {
  const [monto, setMonto] = useState("");
  const [fecha, setFecha] = useState(new Date().toISOString().slice(0, 10));
  const [metodo, setMetodo] = useState("Transferencia");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const m = parseFloat(monto);
    if (!m || m <= 0) return;
    setLoading(true);
    await onConfirm({ montoPagado: m, fechaPago: fecha, metodoPago: metodo });
    setLoading(false);
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-xl border border-gray-100 w-full max-w-md mx-4 overflow-hidden" style={{ colorScheme: 'light' }}>
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-gray-900">Saldar Remisión</h3>
            <p className="text-xs text-gray-400 mt-0.5">No. {remision.noRemision} · {remision.m3} m³</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 transition-colors cursor-pointer">
            <X size={18} />
          </button>
        </div>
        <form onSubmit={submit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1.5">Monto Pagado</label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-400 font-medium">$</span>
              <input
                type="number"
                step="0.01"
                min="0"
                value={monto}
                onChange={(e) => setMonto(e.target.value)}
                placeholder="0.00"
                required
                className="w-full pl-7 pr-4 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-[#CC2229] focus:ring-1 focus:ring-[#CC2229]/20 transition-colors"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1.5">Fecha de Pago</label>
            <input
              type="date"
              value={fecha}
              onChange={(e) => setFecha(e.target.value)}
              required
              className="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-[#CC2229] focus:ring-1 focus:ring-[#CC2229]/20 transition-colors"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1.5">Método de Pago</label>
            <select
              value={metodo}
              onChange={(e) => setMetodo(e.target.value)}
              className="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-[#CC2229] focus:ring-1 focus:ring-[#CC2229]/20 transition-colors bg-white cursor-pointer"
            >
              {["Transferencia", "Efectivo", "Cheque", "Tarjeta", "Otro"].map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose}
              className="flex-1 py-2.5 text-sm font-semibold text-gray-600 bg-gray-50 hover:bg-gray-100 rounded-xl transition-colors cursor-pointer">
              Cancelar
            </button>
            <button type="submit" disabled={loading}
              className="flex-1 py-2.5 text-sm font-semibold text-white bg-[#CC2229] hover:bg-[#B01E24] disabled:opacity-60 rounded-xl transition-colors cursor-pointer">
              {loading ? "Guardando…" : "Confirmar Pago"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── Estado de Cuenta por Cliente ────────────────────────────────────────────

function CuentaClienteView({
  clientesList, progs, pagos, todosRecibos, cuentaCliente, cuentaRecibos, cuentaRemisiones, cuentaAllProgs, cuentaAllPagos, cuentaLoading,
  cuentaTab, onSelectCliente, onCuentaTab, onNuevoPago, onSaldarRemision, onMerge,
  isSuperAdmin, solicitudesPagos, onEditPago, onDetallePago, onEliminarPago, onAprobarpagosol, onRechazarPagosol, onVincular, onDeleteRecibo, onReconciliar,
}: {
  clientesList: ClienteDoc[];
  progs: Prog[];
  pagos: Pago[];
  todosRecibos: ConcreteReceipt[];
  cuentaCliente: string;
  cuentaRecibos: ConcreteReceipt[];
  cuentaRemisiones: RemisionDespacho[];
  cuentaAllProgs: Prog[];
  cuentaAllPagos: Pago[];
  cuentaLoading: boolean;
  cuentaTab: "entregas" | "remisiones" | "programaciones" | "pagos";
  onSelectCliente: (nombre: string) => void;
  onCuentaTab: (t: "entregas" | "remisiones" | "programaciones" | "pagos") => void;
  onNuevoPago: (clienteId: string | null, nombre?: string) => void;
  onSaldarRemision: (r: RemisionDespacho) => void;
  onMerge: (fuentes: string[], canonico: string) => Promise<void>;
  isSuperAdmin: boolean;
  solicitudesPagos: SolicitudAutorizacion[];
  onEditPago: (p: Pago) => void;
  onDetallePago: (p: Pago) => void;
  onEliminarPago: (p: Pago) => void;
  onAprobarpagosol: (sol: SolicitudAutorizacion) => Promise<void>;
  onRechazarPagosol: (sol: SolicitudAutorizacion) => Promise<void>;
  onVincular: (nombre: string, clienteId: string, newDoc?: ClienteDoc) => Promise<void>;
  onDeleteRecibo: (r: ConcreteReceipt) => Promise<void>;
  onReconciliar: () => Promise<void>;
}) {
  const [search, setSearch] = useState("");
  const [saldoFilter, setSaldoFilter] = useState<"todos" | "pendiente" | "al_corriente" | "a_favor">("todos");
  const [seleccionados, setSeleccionados] = useState<Set<string>>(new Set());
  const [mergeOpen, setMergeOpen] = useState(false);
  const [vincularOpen, setVincularOpen] = useState(false);
  const [reciboAElim, setReciboAElim] = useState<ConcreteReceipt | null>(null);
  const [eliminandoRecibo, setEliminandoRecibo] = useState(false);
  const [reconciliando, setReconciliando] = useState(false);

  async function doReconciliar() {
    setReconciliando(true);
    try { await onReconciliar(); } finally { setReconciliando(false); }
  }

  function toggleSel(nombre: string) {
    setSeleccionados((prev) => {
      const next = new Set(prev);
      if (next.has(nombre)) next.delete(nombre); else next.add(nombre);
      return next;
    });
  }

  // Clientes únicos con actividad — deduplicados por nombre normalizado para
  // evitar que "CLIENTE" y "Cliente" aparezcan como dos entradas distintas.
  const clientesActivos = useMemo(() => {
    const seen = new Map<string, string>(); // normed → primer raw encontrado
    function add(raw: string) {
      const k = norm(raw);
      if (!seen.has(k)) seen.set(k, raw);
    }
    progs.forEach((p) => { if (p.cliente && !p.origenRecibo) add(p.cliente); });
    pagos.forEach((p) => { if (p.cliente) add(p.cliente); });
    todosRecibos.forEach((r) => {
      if (r.cliente && calculateConcreteReceiptTotal(r).resta > 0.01) add(r.cliente);
    });
    return Array.from(seen.values()).sort((a, b) => a.localeCompare(b, "es"));
  }, [progs, pagos, todosRecibos]);

  const clientesFiltrados = useMemo(() =>
    search ? clientesActivos.filter((c) => norm(c).includes(norm(search))) : clientesActivos,
    [clientesActivos, search],
  );

  // Datos para el dashboard de landing — dos modelos según tipo de cliente
  const clientesData = useMemo(() =>
    clientesFiltrados.map((nombre) => {
      const cp = progs.filter((p) => norm(p.cliente) === norm(nombre) && !p.origenRecibo);
      const clienteRecibos = todosRecibos.filter((r) => norm(r.cliente) === norm(nombre));
      const hasProgs = cp.length > 0;

      let cartera: number;
      let saldo: number;

      if (hasProgs) {
        // Modelo crédito: COMPRAS=progs, PAGOS=recibos(total)+pagos
        cartera = cp.reduce((s, p) => s + (p.total ?? 0), 0);
        const cobradoRecibos = clienteRecibos.reduce((s, r) => s + (r.anticipo ?? 0), 0);
        const cobradoPagos   = pagos.filter((p) => norm(p.cliente) === norm(nombre)).reduce((s, p) => s + p.cantidad, 0);
        saldo = cartera - cobradoRecibos - cobradoPagos;
      } else {
        // Modelo efectivo parcial: cartera=recibo.total, saldo=recibo.resta
        cartera = clienteRecibos.reduce((s, r) => s + calculateConcreteReceiptTotal(r).total, 0);
        saldo   = clienteRecibos.reduce((s, r) => s + calculateConcreteReceiptTotal(r).resta, 0);
      }

      return { nombre, numProgs: cp.length, cartera, saldo };
    }),
    [clientesFiltrados, progs, todosRecibos, pagos],
  );
  const totalCartera   = useMemo(() => clientesData.reduce((s, c) => s + c.cartera, 0), [clientesData]);
  const totalPorCobrar = useMemo(() => clientesData.reduce((s, c) => s + c.saldo, 0), [clientesData]);
  const numConSaldo    = useMemo(() => clientesData.filter((c) => c.saldo > 0.01).length, [clientesData]);

  const clientesDataFiltrados = useMemo(() => {
    if (saldoFilter === "pendiente")    return clientesData.filter((c) => c.saldo > 0.01);
    if (saldoFilter === "al_corriente") return clientesData.filter((c) => c.saldo <= 0.01 && c.saldo >= -0.01);
    if (saldoFilter === "a_favor")      return clientesData.filter((c) => c.saldo < -0.01);
    return clientesData;
  }, [clientesData, saldoFilter]);

  // Datos del cliente seleccionado — usa cuentaAllProgs/cuentaAllPagos (todas plantas)
  // para que el saldo sea correcto en clientes con colados multi-planta.
  // clienteProgs sigue siendo útil para operaciones que requieren la vista de planta actual.
  const clienteProgs = useMemo(() =>
    progs.filter((p) => norm(p.cliente) === norm(cuentaCliente) && !p.origenRecibo),
    [progs, cuentaCliente],
  );
  const clientePagos = useMemo(() =>
    pagos.filter((p) => norm(p.cliente) === norm(cuentaCliente)).sort((a, b) => b.fecha.localeCompare(a.fecha)),
    [pagos, cuentaCliente],
  );

  // Para cálculos de COMPRAS / PAGOS / SALDO usamos los datos de todas las plantas
  const progsParaCalculo = cuentaAllProgs.length > 0 ? cuentaAllProgs : clienteProgs;
  const pagosParaCalculo = cuentaAllPagos.length > 0 ? cuentaAllPagos : clientePagos;

  // Modelo según tipo de cliente
  const esClienteRecibo = progsParaCalculo.length === 0; // sin programaciones → modelo efectivo parcial

  // Modelo crédito: COMPRAS=progs (todas plantas), PAGOS=recibos.total+pagos (todas plantas)
  const totalCompras   = useMemo(() => progsParaCalculo.reduce((s, p) => s + (p.total ?? 0), 0), [progsParaCalculo]);
  const totalEfectivo  = useMemo(() => cuentaRecibos.reduce((s, r) => s + (r.anticipo ?? 0), 0), [cuentaRecibos]);
  const totalPagosAd   = useMemo(() => pagosParaCalculo.reduce((s, p) => s + p.cantidad, 0), [pagosParaCalculo]);

  // Modelo efectivo parcial: FACTURADO=recibos.total, COBRADO=recibos.anticipo, POR COBRAR=recibos.resta
  const totalFacturado = useMemo(() => cuentaRecibos.reduce((s, r) => s + calculateConcreteReceiptTotal(r).total, 0), [cuentaRecibos]);
  const totalCobrado   = useMemo(() => cuentaRecibos.reduce((s, r) => s + (r.anticipo ?? 0), 0), [cuentaRecibos]);
  const totalResta     = useMemo(() => cuentaRecibos.reduce((s, r) => s + calculateConcreteReceiptTotal(r).resta, 0), [cuentaRecibos]);

  const totalPagos = esClienteRecibo ? totalCobrado : (totalEfectivo + totalPagosAd);
  const compras    = esClienteRecibo ? totalFacturado : totalCompras;
  const saldo      = esClienteRecibo ? totalResta : totalCompras - totalEfectivo - totalPagosAd;
  const saldoAFavor = saldo < -0.01;

  const clienteDoc = clientesList.find(
    (c) => norm(c.razonSocial) === norm(cuentaCliente) || norm(c.nombreComercial) === norm(cuentaCliente)
  );

  if (!cuentaCliente) {
    return (
      <div className="space-y-5">
        {/* KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white rounded-2xl border border-gray-100 p-5">
            <p className="text-xs text-gray-400 font-medium uppercase tracking-wide">Cartera total</p>
            <p className="text-2xl font-bold text-gray-900 mt-1">{currency(totalCartera)}</p>
            <p className="text-xs text-gray-400 mt-1">{clientesActivos.length} clientes activos</p>
          </div>
          <div className="bg-white rounded-2xl border border-gray-100 p-5">
            <p className="text-xs text-gray-400 font-medium uppercase tracking-wide">Por cobrar</p>
            <p className={`text-2xl font-bold mt-1 ${totalPorCobrar > 0 ? "text-red-600" : "text-green-600"}`}>{currency(totalPorCobrar)}</p>
            <p className="text-xs text-gray-400 mt-1">saldo pendiente acumulado</p>
          </div>
          <div className="bg-white rounded-2xl border border-gray-100 p-5">
            <p className="text-xs text-gray-400 font-medium uppercase tracking-wide">Con saldo pendiente</p>
            <p className={`text-2xl font-bold mt-1 ${numConSaldo > 0 ? "text-amber-600" : "text-green-600"}`}>{numConSaldo}</p>
            <p className="text-xs text-gray-400 mt-1">{numConSaldo === 1 ? "cliente" : "clientes"} con deuda activa</p>
          </div>
        </div>

        {/* Buscador + filtros */}
        <div className="flex gap-3 items-center">
          <div className="relative flex-1">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-300" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar cliente…"
              className="w-full pl-8 pr-3 py-2.5 text-sm rounded-xl border border-gray-200 focus:outline-none focus:border-[#CC2229]/60 bg-white" />
          </div>
          <div className="flex gap-1.5">
            {([
              { key: "todos",        label: "Todos",        count: clientesData.length },
              { key: "pendiente",    label: "Pendiente",    count: clientesData.filter((c) => c.saldo > 0.01).length },
              { key: "al_corriente", label: "Al corriente", count: clientesData.filter((c) => c.saldo <= 0.01 && c.saldo >= -0.01).length },
              { key: "a_favor",      label: "A favor",      count: clientesData.filter((c) => c.saldo < -0.01).length },
            ] as const).map(({ key, label, count }) => (
              <button key={key} onClick={() => setSaldoFilter(key)}
                className={`px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap border ${
                  saldoFilter === key
                    ? "bg-gray-100 border-gray-300 text-gray-900"
                    : "bg-white border-gray-200 text-gray-400 hover:text-gray-600 hover:bg-gray-50"
                }`}>
                {label} ({count})
              </button>
            ))}
          </div>
        </div>

        {/* Tabla de clientes */}
        <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
          {clientesDataFiltrados.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-gray-400">Sin clientes en esta categoría</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50/50">
                  <th className="w-10 pl-4" />
                  <th className="px-5 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wider text-left">Cliente</th>
                  <th className="px-5 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wider text-center">Progs.</th>
                  <th className="px-5 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wider text-right">Cartera</th>
                  <th className="px-5 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wider text-right">Saldo</th>
                  <th className="w-8" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {clientesDataFiltrados.map(({ nombre, numProgs, cartera, saldo: sd }) => (
                  <tr key={nombre} onClick={() => onSelectCliente(nombre)}
                    className={`hover:bg-gray-50 transition-colors cursor-pointer ${seleccionados.has(nombre) ? "bg-red-50/30" : ""}`}>
                    <td className="pl-4 pr-2 py-3.5" onClick={(e) => { e.stopPropagation(); toggleSel(nombre); }}>
                      <input type="checkbox" checked={seleccionados.has(nombre)} readOnly
                        className="w-4 h-4 rounded accent-[#CC2229] cursor-pointer" />
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-[#CC2229]/10 flex items-center justify-center shrink-0">
                          <span className="text-xs font-bold text-[#CC2229]">{nombre.charAt(0)}</span>
                        </div>
                        <span className="font-medium text-gray-800">{nombre}</span>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-center text-gray-500 text-xs">{numProgs}</td>
                    <td className="px-5 py-3.5 text-right font-medium text-gray-700">{currency(cartera)}</td>
                    <td className="px-5 py-3.5 text-right">
                      {sd > 0.01
                        ? <span className="inline-block font-semibold text-red-600 bg-red-50 rounded-full px-2.5 py-0.5 text-xs">{currency(sd)}</span>
                        : sd < -0.01
                        ? <span className="inline-block font-semibold text-blue-600 bg-blue-50 rounded-full px-2.5 py-0.5 text-xs">+{currency(Math.abs(sd))} a favor</span>
                        : <span className="text-xs text-green-600 font-medium">Al corriente</span>}
                    </td>
                    <td className="pr-4 text-right">
                      <ChevronRight size={15} className="text-gray-300 inline-block" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Floating bar desde 1 seleccionado */}
        {seleccionados.size >= 1 && (
          <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 bg-gray-900 text-white px-5 py-3 rounded-2xl shadow-2xl">
            <span className="text-sm font-medium">{seleccionados.size} {seleccionados.size === 1 ? "cliente" : "clientes"} seleccionado{seleccionados.size !== 1 ? "s" : ""}</span>
            <button onClick={() => setMergeOpen(true)}
              className="flex items-center gap-2 px-4 py-1.5 bg-[#CC2229] hover:bg-[#B01E24] text-sm font-semibold rounded-xl transition-colors cursor-pointer">
              <GitMerge size={14} /> {seleccionados.size === 1 ? "Renombrar" : "Unificar"}
            </button>
            <button onClick={() => setSeleccionados(new Set())}
              className="p-1.5 text-gray-400 hover:text-white transition-colors cursor-pointer">
              <X size={14} />
            </button>
          </div>
        )}

        {/* Panel superadmin: solicitudes pendientes + reconciliación */}
        {isSuperAdmin && (
          <div className="space-y-3">
            {/* Solicitudes de edición de pagos pendientes */}
            {solicitudesPagos.filter((s) => s.status === "pendiente").length > 0 && (
              <div className="bg-amber-50 border border-amber-200 rounded-2xl overflow-hidden">
                <div className="flex items-center gap-2 px-5 py-3 border-b border-amber-200">
                  <Shield size={14} className="text-amber-600" />
                  <p className="text-sm font-semibold text-amber-900">Solicitudes de edición pendientes</p>
                  <span className="ml-auto text-xs font-bold px-2 py-0.5 rounded-full bg-amber-200 text-amber-800">
                    {solicitudesPagos.filter((s) => s.status === "pendiente").length}
                  </span>
                </div>
                {solicitudesPagos.filter((s) => s.status === "pendiente").map((sol) => {
                  const act  = sol.camposActuales as Record<string, unknown> | undefined;
                  const prop = sol.camposPropuestos as Record<string, unknown> | undefined;
                  return (
                    <div key={sol.id} className="px-5 py-4 flex items-start justify-between gap-3 border-b border-amber-100 last:border-0">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-gray-900">{sol.materialLabel}</p>
                        <p className="text-xs text-gray-500 mt-0.5 font-mono">
                          {prop?.fecha != null && <span>Fecha: <span className="line-through text-gray-400">{String(act?.fecha ?? "—")}</span> → <span className="text-amber-700 font-semibold">{String(prop.fecha)}</span> · </span>}
                          {prop?.cantidad != null && <span>Monto: <span className="line-through text-gray-400">{currency(Number(act?.cantidad ?? 0))}</span> → <span className="text-amber-700 font-semibold">{currency(Number(prop.cantidad))}</span></span>}
                        </p>
                        <p className="text-xs text-gray-600 mt-1 italic">"{sol.motivo}"</p>
                        <p className="text-[10px] text-gray-400 mt-1">Por {sol.solicitanteNombre}</p>
                      </div>
                      <div className="flex gap-2 shrink-0">
                        <button onClick={() => onAprobarpagosol(sol)} className="flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg transition-colors cursor-pointer"><CheckCircle2 size={12} /> Aprobar</button>
                        <button onClick={() => onRechazarPagosol(sol)} className="flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-red-600 bg-white border border-red-200 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"><XCircle size={12} /> Rechazar</button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            {/* Reconciliación de abonos */}
            <div className="bg-gray-50 border border-gray-200 rounded-xl px-5 py-3 flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-gray-700">Reconciliación de abonos</p>
                <p className="text-[11px] text-gray-400 mt-0.5">Recalcula montoPagado de cada programación a partir de los abonos reales registrados en los pagos.</p>
              </div>
              <button
                onClick={doReconciliar}
                disabled={reconciliando}
                className="shrink-0 flex items-center gap-2 px-4 py-2 text-xs font-semibold text-gray-700 bg-white border border-gray-300 hover:border-gray-400 hover:bg-gray-50 rounded-xl transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap">
                {reconciliando ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />}
                {reconciliando ? "Reconciliando…" : "Reconciliar datos"}
              </button>
            </div>
          </div>
        )}

        {mergeOpen && (
          <MergeClientesModal
            fuentes={Array.from(seleccionados)}
            progs={progs}
            pagos={pagos}
            recibos={todosRecibos}
            onClose={() => setMergeOpen(false)}
            onConfirm={async (canonico) => {
              await onMerge(Array.from(seleccionados), canonico);
              setSeleccionados(new Set());
              setMergeOpen(false);
            }}
          />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header cliente */}
      <div className="flex items-center gap-3">
        <button onClick={() => onSelectCliente("")}
          className="p-2 rounded-xl hover:bg-gray-100 transition-colors cursor-pointer text-gray-500">
          <ArrowLeft size={16} />
        </button>
        <div className="flex-1">
          <h2 className="text-lg font-bold text-gray-900">{cuentaCliente}</h2>
          <div className="flex items-center gap-2 mt-0.5">
            <p className="text-xs text-gray-400">Estado de cuenta</p>
            {cuentaCliente && !clienteDoc && (
              <button
                onClick={() => setVincularOpen(true)}
                className="flex items-center gap-1 text-[10px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-full px-2 py-0.5 hover:bg-amber-100 transition-colors cursor-pointer"
              >
                <Link2 size={9} /> Sin vincular al CRM
              </button>
            )}
            {cuentaCliente && clienteDoc && (
              <span className="flex items-center gap-1 text-[10px] font-semibold text-green-700 bg-green-50 border border-green-200 rounded-full px-2 py-0.5">
                <CheckCircle2 size={9} /> Vinculado
              </span>
            )}
          </div>
        </div>
        <button
          onClick={() => onNuevoPago(clienteDoc?.id ?? null, cuentaCliente)}
          className="flex items-center gap-2 px-4 py-2 bg-[#CC2229] hover:bg-[#B01E24] text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer">
          <Plus size={14} /> Registrar pago
        </button>
      </div>

      {/* Resumen COMPRAS / PAGOS / SALDO */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          {
            label: esClienteRecibo ? "Facturado" : "Compras",
            value: currency(compras),
            color: "text-gray-900",
          },
          {
            label: esClienteRecibo ? "Cobrado" : "Pagos",
            value: currency(totalPagos),
            sub: esClienteRecibo
              ? `${cuentaRecibos.length} recibo${cuentaRecibos.length !== 1 ? "s" : ""}`
              : `${currency(totalEfectivo)} efectivo · ${currency(totalPagosAd)} adicional`,
            color: "text-green-700",
          },
          {
            label: "Saldo",
            value: saldoAFavor ? `+${currency(Math.abs(saldo))}` : currency(saldo),
            color: saldo > 0.01 ? "text-red-600" : saldoAFavor ? "text-blue-600" : "text-green-600",
            badge: saldo > 0.01 ? "Por cobrar" : saldoAFavor ? "Saldo a favor" : "Al corriente",
            badgeColor: saldo > 0.01 ? "bg-red-50 text-red-600" : saldoAFavor ? "bg-blue-50 text-blue-600" : "bg-green-50 text-green-600",
          },
        ].map((k) => (
          <div key={k.label} className={`bg-white rounded-2xl border p-5 ${saldoAFavor && k.label === "Saldo" ? "border-blue-200 bg-blue-50/30" : "border-gray-100"}`}>
            <p className="text-xs text-gray-400 font-medium uppercase tracking-wide">{k.label}</p>
            <p className={`text-2xl font-bold mt-1 ${k.color}`}>{k.value}</p>
            {k.sub && <p className="text-xs text-gray-400 mt-1">{k.sub}</p>}
            {k.badge && (
              <span className={`inline-block mt-2 text-xs font-semibold rounded-full px-2 py-0.5 ${"badgeColor" in k ? k.badgeColor : ""}`}>
                {k.badge}
              </span>
            )}
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-gray-100">
        {([
          ["entregas",       `Efectivo (${cuentaRecibos.length})`],
          ["remisiones",     `Remisiones (${cuentaRemisiones.length})`],
          ["programaciones", `Programaciones (${progsParaCalculo.length})`],
          ["pagos",          `Pagos (${pagosParaCalculo.length + cuentaRecibos.length})`],
        ] as const).map(([t, label]) => (
          <button key={t} onClick={() => onCuentaTab(t)}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors cursor-pointer -mb-px ${cuentaTab === t ? "border-[#CC2229] text-[#CC2229]" : "border-transparent text-gray-500 hover:text-gray-700"}`}>
            {label}
          </button>
        ))}
      </div>

      {/* Tab: Entregas (recibos de concreto) */}
      {cuentaTab === "entregas" && (
        <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
          {cuentaLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 size={20} className="animate-spin text-[#CC2229]" />
            </div>
          ) : cuentaRecibos.length === 0 ? (
            <p className="text-center text-sm text-gray-400 py-10">Sin recibos de concreto para este cliente</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50/50">
                  {["Folio","Fecha","m³","Precio/m³","Total","Anticipo","Resta"].map((h) => (
                    <th key={h} className={`px-4 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wider ${["Total","Anticipo","Resta","m³","Precio/m³"].includes(h) ? "text-right" : "text-left"}`}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {cuentaRecibos.map((r) => {
                  const { total, resta } = calculateConcreteReceiptTotal(r);
                  return (
                    <tr key={r.id} className="hover:bg-gray-50/50 transition-colors">
                      <td className="px-4 py-3 font-medium text-[#CC2229]">#{String(r.receiptNumber).padStart(4, "0")}</td>
                      <td className="px-4 py-3 text-gray-600">{fmtDate(r.fecha)}</td>
                      <td className="px-4 py-3 text-right text-gray-700">{r.m3}</td>
                      <td className="px-4 py-3 text-right text-gray-600">{currency(r.precioPorM3)}</td>
                      <td className="px-4 py-3 text-right font-semibold text-gray-900">{currency(total)}</td>
                      <td className="px-4 py-3 text-right text-green-700">{currency(r.anticipo ?? 0)}</td>
                      <td className="px-4 py-3 text-right">
                        <span className={resta > 0.01 ? "font-semibold text-amber-600" : "text-gray-400"}>{currency(resta)}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Tab: Remisiones de despacho */}
      {cuentaTab === "remisiones" && (
        <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
          {cuentaLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 size={20} className="animate-spin text-[#CC2229]" />
            </div>
          ) : cuentaRemisiones.length === 0 ? (
            <p className="text-center text-sm text-gray-400 py-10">Sin remisiones de despacho para este cliente</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50/50">
                  {["No.","Fecha","m³","Monto","Mezcla","Obra","CR","Estado","Pago",""].map((h) => (
                    <th key={h} className="px-4 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wider text-left">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {cuentaRemisiones.map((r) => (
                  <tr key={r.id ?? r.noRemision} className="hover:bg-gray-50/50 transition-colors">
                    <td className="px-4 py-3 font-mono font-bold text-[#CC2229] text-xs">{r.noRemision}</td>
                    <td className="px-4 py-3 text-gray-600 text-xs">{r.fecha}</td>
                    <td className="px-4 py-3 font-semibold text-gray-900">{r.m3} m³</td>
                    <td className="px-4 py-3 font-semibold text-gray-900 tabular-nums">{currency(r.monto ?? 0)}</td>
                    <td className="px-4 py-3 text-xs">
                      {r.mezcla ? <span className="bg-blue-50 border border-blue-200 text-blue-700 rounded-full px-2 py-0.5 text-[11px] font-semibold">{r.mezcla}</span> : "—"}
                    </td>
                    <td className="px-4 py-3 text-gray-500 text-xs max-w-[140px] truncate">{r.obra || "—"}</td>
                    <td className="px-4 py-3 text-gray-500 text-xs font-mono">{r.cr || "—"}</td>
                    <td className="px-4 py-3">
                      {r.status === "creada"
                        ? <span className="bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-full px-2 py-0.5 text-[11px] font-semibold">Creada</span>
                        : <span className="bg-amber-50 border border-amber-200 text-amber-700 rounded-full px-2 py-0.5 text-[11px] font-semibold">Pendiente</span>}
                    </td>
                    <td className="px-4 py-3">
                      {(() => {
                        const progVinculada = r.programacionId ? progs.find((p) => p.id === r.programacionId) : undefined;
                        const tieneRecibo = !!(progVinculada?.reciboFolio || progVinculada?.recibo || (progVinculada?.recibos?.length ?? 0) > 0);
                        const saldadaPorProg = progVinculada ? (saldoPendiente(progVinculada) <= 0.01 || tieneRecibo) : false;
                        const esSaldada = r.pagado || saldadaPorProg;
                        return esSaldada
                          ? <span className="bg-green-50 border border-green-200 text-green-700 rounded-full px-2 py-0.5 text-[11px] font-semibold">Saldada</span>
                          : <span className="bg-red-50 border border-red-200 text-red-600 rounded-full px-2 py-0.5 text-[11px] font-semibold">Por cobrar</span>;
                      })()}
                    </td>
                    <td className="px-4 py-3">
                      {(() => {
                        const progVinculada = r.programacionId ? progs.find((p) => p.id === r.programacionId) : undefined;
                        const tieneRecibo = !!(progVinculada?.reciboFolio || progVinculada?.recibo || (progVinculada?.recibos?.length ?? 0) > 0);
                        const saldadaPorProg = progVinculada ? (saldoPendiente(progVinculada) <= 0.01 || tieneRecibo) : false;
                        const esSaldada = r.pagado || saldadaPorProg;
                        if (esSaldada) {
                          const monto = r.montoPagado ?? progVinculada?.montoPagado ?? null;
                          return monto ? <span className="text-xs text-green-700 font-medium">{currency(monto)}</span> : null;
                        }
                        if (r.monto && r.monto > 0) {
                          return (
                            <button onClick={() => onSaldarRemision(r)}
                              className="px-3 py-1.5 text-xs font-semibold text-white bg-[#CC2229] hover:bg-[#B01E24] rounded-lg transition-colors cursor-pointer">
                              Saldar
                            </button>
                          );
                        }
                        return <span className="text-xs text-gray-400">Sin monto</span>;
                      })()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Tab: Programaciones — muestra todas las plantas para dar balance completo */}
      {cuentaTab === "programaciones" && (
        <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
          {progsParaCalculo.length === 0 ? (
            <p className="text-center text-sm text-gray-400 py-10">Sin programaciones</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50/50">
                  {["Fecha","Folio","Planta","Obra","Total","Pagado","Saldo","Recibo"].map((h) => (
                    <th key={h} className={`px-4 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wider ${["Total","Pagado","Saldo"].includes(h) ? "text-right" : "text-left"}`}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {[...progsParaCalculo].sort((a, b) => b.dia.localeCompare(a.dia)).map((p) => {
                  const sp = saldoPendiente(p);
                  return (
                    <tr key={p.id} className="hover:bg-gray-50/50 transition-colors">
                      <td className="px-4 py-3 text-[#CC2229] font-medium">{fmtDate(p.dia)}</td>
                      <td className="px-4 py-3 text-gray-600">{p.folio || "—"}</td>
                      <td className="px-4 py-3 text-gray-500 text-xs">{p.planta || "—"}</td>
                      <td className="px-4 py-3 text-gray-500 text-xs max-w-[160px] truncate">{p.nombreObra || "—"}</td>
                      <td className="px-4 py-3 text-right font-medium text-gray-800">{currency(p.total ?? 0)}</td>
                      <td className="px-4 py-3 text-right text-green-700">{currency(p.montoPagado ?? 0)}</td>
                      <td className="px-4 py-3 text-right">
                        <span className={sp > 0.01 ? "font-semibold text-amber-600" : "text-gray-400"}>{currency(sp)}</span>
                      </td>
                      <td className="px-4 py-3 text-xs text-gray-500">{p.reciboFolio || "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Tab: Pagos adicionales */}
      {cuentaTab === "pagos" && (
        <div className="space-y-3">
          {/* Solicitudes pendientes — solo superadmin */}
          {isSuperAdmin && solicitudesPagos.filter((s) => s.status === "pendiente").length > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl overflow-hidden">
              <div className="flex items-center gap-2 px-5 py-3 border-b border-amber-200">
                <Shield size={14} className="text-amber-600" />
                <p className="text-sm font-semibold text-amber-900">Solicitudes de edición de pagos</p>
                <span className="ml-auto text-xs font-bold px-2 py-0.5 rounded-full bg-amber-200 text-amber-800">{solicitudesPagos.filter((s) => s.status === "pendiente").length}</span>
              </div>
              {solicitudesPagos.filter((s) => s.status === "pendiente").map((sol) => {
                const act = sol.camposActuales as Record<string, unknown> | undefined;
                const prop = sol.camposPropuestos as Record<string, unknown> | undefined;
                return (
                  <div key={sol.id} className="px-5 py-4 flex items-start justify-between gap-3 border-b border-amber-100 last:border-0">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-gray-900">{sol.materialLabel}</p>
                      <p className="text-xs text-gray-500 mt-0.5 font-mono">
                        {prop?.fecha != null && <span>Fecha: <span className="line-through text-gray-400">{String(act?.fecha ?? "—")}</span> → <span className="text-amber-700 font-semibold">{String(prop.fecha)}</span> · </span>}
                        {prop?.cantidad != null && <span>Monto: <span className="line-through text-gray-400">{currency(Number(act?.cantidad ?? 0))}</span> → <span className="text-amber-700 font-semibold">{currency(Number(prop.cantidad))}</span></span>}
                      </p>
                      <p className="text-xs text-gray-600 mt-1 italic">"{sol.motivo}"</p>
                      <p className="text-[10px] text-gray-400 mt-1">Por {sol.solicitanteNombre}</p>
                    </div>
                    <div className="flex gap-2 shrink-0">
                      <button onClick={() => onAprobarpagosol(sol)} className="flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg transition-colors cursor-pointer"><CheckCircle2 size={12} /> Aprobar</button>
                      <button onClick={() => onRechazarPagosol(sol)} className="flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-red-600 bg-white border border-red-200 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"><XCircle size={12} /> Rechazar</button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
            {pagosParaCalculo.length === 0 && cuentaRecibos.length === 0 ? (
              <p className="text-center text-sm text-gray-400 py-10">Sin pagos registrados</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100 bg-gray-50/50">
                    {["Fecha","Tipo","Referencia","Cantidad","Anticipo",""].map((h) => (
                      <th key={h} className={`px-4 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wider ${h === "Cantidad" ? "text-right" : h === "Anticipo" ? "text-center" : "text-left"}`}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {/* Recibos de concreto (efectivo) */}
                  {[...cuentaRecibos].sort((a, b) => b.fecha.localeCompare(a.fecha)).map((r) => (
                    <tr key={`rec-${r.id}`} className="hover:bg-gray-50/50 transition-colors bg-green-50/30">
                      <td className="px-4 py-3 text-[#CC2229] font-medium">{fmtDate(r.fecha)}</td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-green-700 bg-green-100 border border-green-200 rounded-full px-2 py-0.5">Recibo efectivo</span>
                      </td>
                      <td className="px-4 py-3 text-gray-500 font-mono text-xs">#{String(r.receiptNumber).padStart(4, "0")}</td>
                      <td className="px-4 py-3 text-right font-semibold text-gray-900">{currency(r.anticipo ?? 0)}</td>
                      <td className="px-4 py-3 text-center text-xs"><span className="text-gray-300">—</span></td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1 justify-end">
                          <button
                            onClick={() => {
                              const folio = `#${String(r.receiptNumber).padStart(4, "0")}`;
                              const linkedProg = progs.find((p) =>
                                (p.reciboId && p.reciboId === r.id) ||
                                p.reciboFolio === folio ||
                                p.recibo === folio ||
                                p.recibos?.includes(folio)
                              );
                              const preAbonos: AbonoAplicado[] = linkedProg
                                ? [{ programacionId: linkedProg.id, folio: linkedProg.folio ?? linkedProg.id.slice(-6), monto: linkedProg.montoPagado ?? (r.anticipo ?? 0) }]
                                : [];
                              const preAplicado = preAbonos.reduce((s, a) => s + a.monto, 0);
                              onDetallePago({
                                id: r.id,
                                fecha: r.fecha,
                                cliente: r.cliente,
                                cantidad: r.anticipo ?? 0,
                                tipoPago: "Efectivo",
                                banco: "",
                                anticipo: false,
                                observaciones: `Recibo #${String(r.receiptNumber).padStart(4, "0")}`,
                                abonos: preAbonos,
                                saldoAplicado: preAplicado,
                                creadoEn: r.fecha,
                                _isRecibo: true,
                              });
                            }}
                            className="p-1.5 text-gray-400 hover:text-blue-500 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer" title="Aplicar a programaciones"><ChevronRight size={13} /></button>
                          <button onClick={() => setReciboAElim(r)} className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors cursor-pointer" title="Eliminar recibo"><Trash2 size={13} /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {/* Pagos adicionales (crédito) */}
                  {pagosParaCalculo.map((p) => (
                    <tr key={p.id} className="hover:bg-gray-50/50 transition-colors">
                      <td className="px-4 py-3 text-[#CC2229] font-medium">{fmtDate(p.fecha)}</td>
                      <td className="px-4 py-3 text-gray-600">{p.tipoPago || "—"}</td>
                      <td className="px-4 py-3 text-gray-500">{p.banco || "—"}</td>
                      <td className="px-4 py-3 text-right font-semibold text-gray-900">{currency(p.cantidad)}</td>
                      <td className="px-4 py-3 text-center text-xs">
                        <span className={p.anticipo ? "text-blue-600 font-medium" : "text-gray-300"}>{p.anticipo ? "Sí" : "No"}</span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1 justify-end">
                          <button onClick={() => onDetallePago(p)} className="p-1.5 text-gray-400 hover:text-blue-500 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer" title="Aplicar a programaciones"><ChevronRight size={13} /></button>
                          <button onClick={() => onEditPago(p)} className="p-1.5 text-gray-400 hover:text-amber-500 hover:bg-amber-50 rounded-lg transition-colors cursor-pointer" title="Editar pago"><Pencil size={13} /></button>
                          <button onClick={() => onEliminarPago(p)} className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors cursor-pointer" title="Eliminar pago"><Trash2 size={13} /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {vincularOpen && (
        <VincularClienteModal
          nombre={cuentaCliente}
          clientesList={clientesList}
          onClose={() => setVincularOpen(false)}
          onConfirm={async (clienteId, newDoc) => {
            await onVincular(cuentaCliente, clienteId, newDoc);
            setVincularOpen(false);
          }}
        />
      )}

      {reciboAElim && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl shadow-xl p-6 max-w-sm w-full mx-4">
            <h3 className="font-semibold text-gray-900 text-base mb-1">Eliminar recibo</h3>
            <p className="text-sm text-gray-500 mb-4">
              ¿Eliminar el recibo <span className="font-semibold text-gray-800">#{String(reciboAElim.receiptNumber).padStart(4,"0")}</span> por{" "}
              <span className="font-semibold text-gray-800">{currency(reciboAElim.anticipo ?? 0)}</span>?
              Esta acción no se puede deshacer.
            </p>
            <div className="flex gap-2 justify-end">
              <button onClick={() => setReciboAElim(null)} disabled={eliminandoRecibo}
                className="px-4 py-2 text-sm font-medium text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-xl transition-colors cursor-pointer">
                Cancelar
              </button>
              <button
                disabled={eliminandoRecibo}
                onClick={async () => {
                  setEliminandoRecibo(true);
                  try { await onDeleteRecibo(reciboAElim); }
                  finally { setEliminandoRecibo(false); setReciboAElim(null); }
                }}
                className="px-4 py-2 text-sm font-semibold text-white bg-red-600 hover:bg-red-700 rounded-xl transition-colors cursor-pointer disabled:opacity-50">
                {eliminandoRecibo ? "Eliminando…" : "Eliminar"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Vincular Cliente Modal ───────────────────────────────────────────────────

function VincularClienteModal({
  nombre, clientesList, onClose, onConfirm,
}: {
  nombre: string;
  clientesList: ClienteDoc[];
  onClose: () => void;
  onConfirm: (clienteId: string, newDoc?: ClienteDoc) => Promise<void>;
}) {
  const [busqueda, setBusqueda] = useState(nombre);
  const [saving, setSaving]    = useState(false);

  const filtrados = useMemo(() => {
    const q = norm(busqueda);
    return clientesList.filter(
      (c) => norm(c.razonSocial).includes(q) || norm(c.nombreComercial).includes(q)
    ).slice(0, 8);
  }, [busqueda, clientesList]);

  const handleSeleccionar = async (c: ClienteDoc) => {
    setSaving(true);
    try { await onConfirm(c.id); }
    finally { setSaving(false); }
  };

  const handleCrearNuevo = async () => {
    setSaving(true);
    try {
      const id = `cl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const newDoc: ClienteDoc = { id, razonSocial: nombre, nombreComercial: "" };
      await upsertDocument(COLLECTIONS.clientes, id, {
        razonSocial: nombre, nombreComercial: "", rfc: "", status: "Activo",
        alta: todayCST(), domicilio: "", colonia: "", municipio: "", estado: "",
        cp: "", contacto: "", telefono: "", correo: "", vendedor: "",
      });
      await onConfirm(id, newDoc);
    } finally { setSaving(false); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button className="absolute inset-0 bg-black/50 backdrop-blur-sm" />
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-md flex flex-col overflow-hidden max-h-[80vh]" style={{ colorScheme: 'light' }}>
        <div className="flex items-center gap-3 px-6 py-4 border-b border-gray-100 shrink-0">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600">
            <Link2 size={18} />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-gray-900">Vincular al CRM</h2>
            <p className="text-xs text-gray-500 truncate max-w-[260px]">{nombre}</p>
          </div>
          <button onClick={onClose} className="ml-auto p-2 text-gray-400 hover:bg-gray-100 rounded-xl cursor-pointer"><X size={16} /></button>
        </div>

        <div className="px-6 pt-4 shrink-0">
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              autoFocus
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar cliente en el CRM…"
              className="w-full pl-8 pr-4 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-[#CC2229]/60 focus:ring-1 focus:ring-[#CC2229]/20 transition-colors"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-1">
          {filtrados.length === 0 && (
            <p className="text-center text-xs text-gray-400 py-6">Sin resultados</p>
          )}
          {filtrados.map((c) => (
            <button
              key={c.id}
              onClick={() => handleSeleccionar(c)}
              disabled={saving}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-gray-50 transition-colors cursor-pointer text-left disabled:opacity-60"
            >
              <div className="w-8 h-8 rounded-full bg-[#CC2229]/10 flex items-center justify-center shrink-0">
                <span className="text-xs font-bold text-[#CC2229]">{c.razonSocial.charAt(0)}</span>
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium text-gray-800 truncate">{c.razonSocial}</p>
                {c.nombreComercial && c.nombreComercial !== c.razonSocial && (
                  <p className="text-[11px] text-gray-400 truncate">{c.nombreComercial}</p>
                )}
              </div>
            </button>
          ))}
        </div>

        <div className="shrink-0 border-t border-gray-100 px-6 py-4 space-y-2">
          <p className="text-[10px] text-gray-400 text-center">¿No existe en el CRM?</p>
          <button
            onClick={handleCrearNuevo}
            disabled={saving}
            className="w-full py-2.5 text-sm font-semibold text-gray-700 bg-gray-50 border border-gray-200 hover:bg-gray-100 rounded-xl transition-colors cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2"
          >
            {saving ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
            Crear "{nombre}" en el CRM
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Edit Pago Modal ─────────────────────────────────────────────────────────

const lbl = "block text-[10px] font-semibold uppercase tracking-widest text-gray-500 mb-1.5";
const inp = "w-full bg-white border border-gray-200 rounded-xl px-3.5 py-2.5 text-gray-900 text-sm placeholder-gray-400 focus:outline-none focus:border-[#CC2229]/60 focus:ring-1 focus:ring-[#CC2229]/20 transition-colors";

function EditPagoModal({ pago, isSuperAdmin, onClose, onSubmit }: {
  pago: Pago;
  isSuperAdmin: boolean;
  onClose: () => void;
  onSubmit: (pago: Pago, propuestos: Record<string, unknown>, motivo: string) => Promise<void>;
}) {
  const [fecha, setFecha]     = useState(pago.fecha);
  const [cantidad, setCantidad] = useState(String(pago.cantidad));
  const [tipoPago, setTipoPago] = useState(pago.tipoPago);
  const [banco, setBanco]     = useState(pago.banco);
  const [obs, setObs]         = useState(pago.observaciones ?? "");
  const [motivo, setMotivo]   = useState("");
  const [saving, setSaving]   = useState(false);

  const canSubmit = isSuperAdmin || motivo.trim().length >= 10;

  const handleSubmit = async () => {
    if (!canSubmit) return;
    const propuestos: Record<string, unknown> = {};
    if (fecha !== pago.fecha) propuestos.fecha = fecha;
    const cant = parseFloat(cantidad);
    if (!isNaN(cant) && cant !== pago.cantidad) propuestos.cantidad = cant;
    if (tipoPago !== pago.tipoPago) propuestos.tipoPago = tipoPago;
    if (banco !== pago.banco) propuestos.banco = banco;
    if (obs !== (pago.observaciones ?? "")) propuestos.observaciones = obs;
    if (Object.keys(propuestos).length === 0) { onClose(); return; }
    setSaving(true);
    try { await onSubmit(pago, propuestos, motivo.trim()); }
    finally { setSaving(false); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button className="absolute inset-0 bg-black/50 backdrop-blur-sm" />
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-md flex flex-col overflow-hidden max-h-[90vh]" style={{ colorScheme: 'light' }}>
        <div className="flex items-center gap-3 px-6 py-4 border-b border-gray-100 shrink-0">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600"><Shield size={18} /></div>
          <div>
            <h2 className="text-sm font-semibold text-gray-900">{isSuperAdmin ? "Editar pago" : "Solicitar edición"}</h2>
            <p className="text-xs text-gray-500">{pago.cliente} · {currency(pago.cantidad)}</p>
          </div>
          <button onClick={onClose} className="ml-auto p-2 text-gray-400 hover:bg-gray-100 rounded-xl cursor-pointer"><X size={16} /></button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div><label className={lbl}>Fecha</label><input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className={inp} /></div>
            <div><label className={lbl}>Cantidad</label><input type="number" step="0.01" min="0" value={cantidad} onChange={(e) => setCantidad(e.target.value)} className={inp} /></div>
            <div>
              <label className={lbl}>Tipo</label>
              <select value={tipoPago} onChange={(e) => setTipoPago(e.target.value)} className={inp}>
                {METODOS.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
            <div>
              <label className={lbl}>Banco</label>
              <select value={banco} onChange={(e) => setBanco(e.target.value)} className={inp}>
                <option value="">—</option>
                {BANCOS.map((b) => <option key={b} value={b}>{b}</option>)}
              </select>
            </div>
            <div className="col-span-2"><label className={lbl}>Observaciones</label><input type="text" value={obs} onChange={(e) => setObs(e.target.value)} placeholder="—" className={inp} /></div>
          </div>
          {!isSuperAdmin && (
            <>
              <div>
                <label className={lbl}>Motivo del cambio <span className="text-[#CC2229]">*</span></label>
                <textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={3} placeholder="Describe por qué se necesita este cambio…" className={`${inp} resize-none`} />
                <p className="text-[10px] text-gray-400 mt-1">{motivo.length < 10 ? `Mínimo 10 caracteres · ${motivo.length} escritos` : `✓ ${motivo.length} caracteres`}</p>
              </div>
              <div className="flex items-start gap-2 px-3.5 py-3 bg-amber-50 border border-amber-200 rounded-xl">
                <AlertTriangle size={14} className="text-amber-500 shrink-0 mt-0.5" />
                <p className="text-xs text-amber-700">El cambio quedará <strong>pendiente de autorización</strong> hasta que el administrador lo apruebe.</p>
              </div>
            </>
          )}
        </div>
        <div className="shrink-0 border-t border-gray-100 px-6 py-4 flex justify-end gap-3">
          <button onClick={onClose} className="px-4 py-2.5 text-sm font-medium text-gray-600 border border-gray-200 rounded-xl hover:bg-gray-50 cursor-pointer">Cancelar</button>
          <button onClick={handleSubmit} disabled={saving || !canSubmit} className="px-5 py-2.5 text-sm font-semibold bg-amber-600 hover:bg-amber-700 text-white rounded-xl disabled:opacity-60 cursor-pointer">
            {saving ? "Guardando…" : isSuperAdmin ? "Guardar cambios" : "Enviar solicitud"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Merge Clientes Modal ────────────────────────────────────────────────────

function MergeClientesModal({
  fuentes, progs, pagos, recibos, onClose, onConfirm,
}: {
  fuentes: string[];
  progs: Prog[];
  pagos: Pago[];
  recibos: ConcreteReceipt[];
  onClose: () => void;
  onConfirm: (canonico: string) => Promise<void>;
}) {
  const [canonico, setCanonnico]   = useState(fuentes[0] ?? "");
  const [useCustom, setUseCustom]  = useState(false);
  const [customName, setCustomName] = useState("");
  const [saving, setSaving]        = useState(false);

  const esRename = fuentes.length === 1;
  const nombreFinal = useCustom ? customName.trim().toUpperCase() : canonico;

  const counts = fuentes.map((nombre) => ({
    nombre,
    total:
      progs.filter((p) => norm(p.cliente) === norm(nombre) && !p.origenRecibo).length +
      pagos.filter((p) => norm(p.cliente) === norm(nombre)).length +
      recibos.filter((r) => norm(r.cliente) === norm(nombre)).length,
  }));

  const totalMovidos = counts
    .filter((c) => norm(c.nombre) !== norm(nombreFinal))
    .reduce((s, c) => s + c.total, 0);

  async function confirm() {
    if (!nombreFinal) return;
    setSaving(true);
    try { await onConfirm(nombreFinal); }
    finally { setSaving(false); }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden" style={{ colorScheme: 'light' }}>
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-gray-900">{esRename ? "Renombrar cliente" : "Unificar clientes"}</h3>
            <p className="text-xs text-gray-400 mt-0.5">{esRename ? "Elige el nombre correcto" : "Elige qué nombre queda como definitivo"}</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 cursor-pointer transition-colors">
            <X size={18} />
          </button>
        </div>

        <div className="p-6 space-y-2">
          {/* Opciones: uno por cada fuente (solo visibles cuando hay >1 o cuando no se usa nombre custom) */}
          {!useCustom && counts.map((c) => (
            <label key={c.nombre} className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${norm(canonico) === norm(c.nombre) ? "border-[#CC2229] bg-red-50/40" : "border-gray-100 hover:border-gray-200"}`}>
              <input type="radio" name="merge-canonico" value={c.nombre} checked={norm(canonico) === norm(c.nombre)}
                onChange={() => setCanonnico(c.nombre)} className="accent-[#CC2229] cursor-pointer shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-gray-800 truncate">{c.nombre}</p>
                <p className="text-xs text-gray-400 mt-0.5">{c.total} registro{c.total !== 1 ? "s" : ""}</p>
              </div>
              {norm(canonico) === norm(c.nombre) && !useCustom && (
                <span className="shrink-0 text-[10px] font-bold text-[#CC2229] bg-red-50 border border-red-100 rounded-full px-2 py-0.5">QUEDA</span>
              )}
            </label>
          ))}

          {/* Opción: nombre personalizado */}
          <label className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${useCustom ? "border-[#CC2229] bg-red-50/40" : "border-gray-100 hover:border-gray-200"}`}>
            <input type="radio" name="merge-canonico" checked={useCustom}
              onChange={() => setUseCustom(true)} className="accent-[#CC2229] cursor-pointer shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="text-sm font-semibold text-gray-800 mb-1.5">Nombre diferente</p>
              <input
                type="text"
                placeholder="Escribe el nombre correcto…"
                value={customName}
                onChange={(e) => { setCustomName(e.target.value.toUpperCase()); setUseCustom(true); }}
                onFocus={() => setUseCustom(true)}
                className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-[#CC2229]/60 focus:ring-1 focus:ring-[#CC2229]/20"
              />
            </div>
          </label>

          <div className="pt-1">
            {nombreFinal && totalMovidos > 0 ? (
              <p className="text-xs text-amber-700 bg-amber-50 border border-amber-100 rounded-xl px-4 py-3">
                Se reasignarán <strong>{totalMovidos} registro{totalMovidos !== 1 ? "s" : ""}</strong> al nombre <strong>&ldquo;{nombreFinal}&rdquo;</strong>. Esta acción no se puede deshacer.
              </p>
            ) : nombreFinal ? (
              <p className="text-xs text-gray-400 bg-gray-50 rounded-xl px-4 py-3">
                Todos los registros ya tienen este nombre — no se realizarán cambios.
              </p>
            ) : null}
          </div>
        </div>

        <div className="px-6 pb-6 flex gap-3">
          <button onClick={onClose} disabled={saving}
            className="flex-1 py-2.5 text-sm font-semibold text-gray-600 bg-gray-50 hover:bg-gray-100 rounded-xl cursor-pointer transition-colors disabled:opacity-50">
            Cancelar
          </button>
          <button onClick={confirm} disabled={saving || !nombreFinal || totalMovidos === 0}
            className="flex-1 py-2.5 text-sm font-semibold text-white bg-[#CC2229] hover:bg-[#B01E24] rounded-xl cursor-pointer transition-colors disabled:opacity-60 flex items-center justify-center gap-2">
            {saving && <Loader2 size={14} className="animate-spin" />}
            {saving ? (esRename ? "Renombrando…" : "Unificando…") : (esRename ? "Renombrar" : "Unificar")}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Nuevo Pago ───────────────────────────────────────────────────────────────

function NuevoPagoView({ clientesList, progs, prefillClienteId, prefillClienteNombre, onBack, onCreated }: {
  clientesList: ClienteDoc[];
  progs: Prog[];
  prefillClienteId?: string;
  prefillClienteNombre?: string;
  onBack: () => void;
  onCreated: (pago: Pago, progUpdates?: { id: string; montoPagado: number }[]) => void;
}) {
  const [fecha, setFecha]               = useState(todayCST());
  const [clienteId, setClienteId]       = useState(prefillClienteId ?? "");
  const [cliente, setCliente]           = useState(() => {
    if (prefillClienteNombre) return norm(prefillClienteNombre);
    if (prefillClienteId) {
      const found = clientesList.find((c) => c.id === prefillClienteId);
      if (found) return norm(found.razonSocial);
    }
    return "";
  });
  const [cantidad, setCantidad]         = useState("");
  const [tipoPago, setTipoPago]         = useState("");
  const [banco, setBanco]               = useState("");
  const [anticipo, setAnticipo]         = useState(false);
  const [observaciones, setObservaciones] = useState("");
  const [saving, setSaving]             = useState(false);
  const [err, setErr]                   = useState("");
  const [selProgs, setSelProgs]         = useState<Set<string>>(new Set());

  // Coladas pendientes del cliente seleccionado
  const progsCliente = useMemo(() => {
    if (!cliente) return [];
    return progs
      .filter((p) => norm(p.cliente) === norm(cliente) && saldoPendiente(p) > 0.01)
      .sort((a, b) => b.dia.localeCompare(a.dia));
  }, [progs, cliente]);

  // Al cambiar el cliente, seleccionar todas las coladas por defecto
  useEffect(() => {
    setSelProgs(new Set(progsCliente.map((p) => p.id)));
  }, [cliente]); // eslint-disable-line react-hooks/exhaustive-deps

  const progsSeleccionadas = progsCliente.filter((p) => selProgs.has(p.id));
  const totalSeleccionado  = progsSeleccionadas.reduce((s, p) => s + saldoPendiente(p), 0);

  function toggleProg(id: string) {
    setSelProgs((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  function handleClienteChange(id: string) {
    setClienteId(id);
    const found = clientesList.find((c) => c.id === id);
    setCliente(found ? norm(found.razonSocial) : "");
    setCantidad("");
    setSelProgs(new Set());
  }

  const needsBanco = tipoPago === "Transferencia" || tipoPago === "Cheque";

  async function handleSave() {
    if (!fecha || !cliente.trim() || !cantidad || parseFloat(cantidad) <= 0 || !tipoPago) {
      setErr("Completa los campos requeridos: cliente, cantidad y tipo de pago.");
      return;
    }
    setSaving(true);
    setErr("");
    try {
      const id = `PAGO-${Date.now()}`;
      const montoTotal = parseFloat(cantidad);

      // Auto-aplicar a coladas seleccionadas en orden (más antiguas primero, FIFO)
      const abonos: AbonoAplicado[] = [];
      const progUpdates: { id: string; montoPagado: number }[] = [];
      let remaining = montoTotal;
      for (const prog of [...progsSeleccionadas].sort((a, b) => a.dia.localeCompare(b.dia))) {
        if (remaining <= 0.001) break;
        const sp = saldoPendiente(prog);
        if (sp <= 0.001) continue;
        const monto = parseFloat(Math.min(sp, remaining).toFixed(2));
        abonos.push({ programacionId: prog.id, folio: prog.folio ?? prog.id.slice(-6), monto });
        progUpdates.push({ id: prog.id, montoPagado: parseFloat(((prog.montoPagado ?? 0) + monto).toFixed(2)) });
        remaining = parseFloat((remaining - monto).toFixed(2));
      }
      const saldoAplicado = parseFloat((montoTotal - remaining).toFixed(2));

      const doc = {
        id,
        fecha,
        cliente: norm(cliente),
        ...(clienteId ? { clienteId } : {}),
        cantidad: montoTotal,
        tipoPago,
        banco: banco || "",
        anticipo,
        observaciones: observaciones.trim(),
        abonos,
        saldoAplicado,
        creadoEn: new Date().toISOString(),
      };
      const pago: Pago = withPlantaTag(doc);

      // Guardar pago y actualizar programaciones en paralelo
      const saves: Promise<unknown>[] = [upsertDocument(COLLECTIONS.pagos, id, pago)];
      for (const upd of progUpdates) {
        saves.push(upsertDocument(COLLECTIONS.programaciones, upd.id, {
          montoPagado: upd.montoPagado,
          fechaPago: fecha,
          metodoPago: tipoPago,
        }));
      }
      await Promise.all(saves);
      onCreated(pago, progUpdates);
    } catch (e) {
      setErr("Error al guardar. Intenta de nuevo.");
      console.error(e);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 space-y-6">
      <div className="flex items-center gap-3">
        <button onClick={onBack} className="p-2 rounded-xl text-gray-400 hover:bg-gray-100 cursor-pointer transition-colors">
          <ArrowLeft size={18} />
        </button>
        <div>
          <p className="text-xs text-gray-400">Pagos</p>
          <h1 className="text-xl font-bold text-gray-900">Nuevo Pago</h1>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 p-6 space-y-5">
        <p className="text-xs font-semibold text-gray-400 uppercase tracking-widest">Información general</p>

        <div className="grid grid-cols-2 gap-4">
          {/* Fecha */}
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1.5">Fecha</label>
            <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-gray-200 focus:outline-none focus:border-[#CC2229]/60 focus:ring-1 focus:ring-[#CC2229]/20" />
          </div>
          {/* Cliente */}
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1.5">Cliente <span className="text-[#CC2229]">*</span></label>
            <AppSelect value={clienteId} onChange={(e) => handleClienteChange(e.target.value)}>
              <option value="">Seleccionar cliente…</option>
              {clientesList.map((c) => (
                <option key={c.id} value={c.id}>{c.razonSocial}</option>
              ))}
            </AppSelect>
          </div>
        </div>

        {/* Coladas pendientes — seleccionables */}
        {cliente && progsCliente.length > 0 && (
          <div className="rounded-xl border border-amber-100 overflow-hidden">
            <div className="bg-amber-50 px-4 py-2.5 flex items-center justify-between border-b border-amber-100">
              <div className="flex items-center gap-2">
                <input type="checkbox"
                  checked={selProgs.size === progsCliente.length}
                  ref={(el) => { if (el) el.indeterminate = selProgs.size > 0 && selProgs.size < progsCliente.length; }}
                  onChange={() => setSelProgs(selProgs.size === progsCliente.length ? new Set() : new Set(progsCliente.map((p) => p.id)))}
                  className="w-3.5 h-3.5 accent-amber-600 cursor-pointer" />
                <p className="text-xs font-semibold text-amber-700">
                  {progsCliente.length} colada{progsCliente.length !== 1 ? "s" : ""} pendiente{progsCliente.length !== 1 ? "s" : ""}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <p className="text-xs text-amber-600 font-medium">{selProgs.size} seleccionada{selProgs.size !== 1 ? "s" : ""} · {currency(totalSeleccionado)}</p>
                {totalSeleccionado > 0 && (
                  <button type="button" onClick={() => setCantidad(totalSeleccionado.toFixed(2))}
                    className="text-[11px] font-semibold text-amber-700 underline cursor-pointer">
                    Usar monto
                  </button>
                )}
              </div>
            </div>
            <ul className="divide-y divide-amber-50 bg-white max-h-48 overflow-y-auto">
              {progsCliente.map((p) => {
                const sp = saldoPendiente(p);
                return (
                  <li key={p.id} onClick={() => toggleProg(p.id)}
                    className={`flex items-center gap-3 px-4 py-2.5 cursor-pointer transition-colors ${selProgs.has(p.id) ? "bg-amber-50/60" : "hover:bg-gray-50"}`}>
                    <input type="checkbox" checked={selProgs.has(p.id)} onChange={() => toggleProg(p.id)}
                      onClick={(e) => e.stopPropagation()}
                      className="w-3.5 h-3.5 accent-amber-600 cursor-pointer shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold text-gray-700">{p.reciboFolio || p.folio || p.id.slice(-6)}</p>
                      {p.nombreObra && <p className="text-[11px] text-gray-400 truncate">{p.nombreObra}</p>}
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs font-bold text-amber-700">{currency(sp)}</p>
                      <p className="text-[11px] text-gray-400">{fmtDate(p.dia)}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        {cliente && progsCliente.length === 0 && (
          <p className="text-xs text-gray-400 bg-gray-50 rounded-xl px-4 py-3">
            Este cliente no tiene coladas pendientes de pago.
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {/* Cantidad */}
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1.5">Cantidad <span className="text-[#CC2229]">*</span></label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-400 font-medium">$</span>
              <input type="number" min="0" step="0.01" value={cantidad} onChange={(e) => setCantidad(e.target.value)}
                placeholder="0.00"
                className="w-full pl-7 pr-3 py-2 text-sm rounded-lg border border-gray-200 focus:outline-none focus:border-[#CC2229]/60 focus:ring-1 focus:ring-[#CC2229]/20" />
            </div>
          </div>
          {/* Tipo */}
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1.5">Tipo de transacción <span className="text-[#CC2229]">*</span></label>
            <AppSelect value={tipoPago} onChange={(e) => { setTipoPago(e.target.value); if (e.target.value === "Efectivo" || e.target.value === "Tarjeta") setBanco(""); }}>
              <option value="">Seleccionar…</option>
              {METODOS.map((m) => <option key={m}>{m}</option>)}
            </AppSelect>
          </div>
          {/* Banco */}
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1.5">
              Cuenta bancaria {needsBanco && <span className="text-[#CC2229]">*</span>}
            </label>
            <AppSelect value={banco} onChange={(e) => setBanco(e.target.value)} disabled={!needsBanco}>
              <option value="">Seleccionar…</option>
              {BANCOS.map((b) => <option key={b}>{b}</option>)}
            </AppSelect>
          </div>
        </div>

        {/* Anticipo */}
        <label className="flex items-center gap-2 cursor-pointer w-fit">
          <input type="checkbox" checked={anticipo} onChange={(e) => setAnticipo(e.target.checked)}
            className="w-4 h-4 rounded accent-[#CC2229] cursor-pointer" />
          <span className="text-sm text-gray-600">Anticipo</span>
        </label>

        {/* Observaciones */}
        <div>
          <label className="block text-xs font-medium text-gray-500 mb-1.5">Observaciones</label>
          <textarea value={observaciones} onChange={(e) => setObservaciones(e.target.value)} rows={2}
            placeholder="Notas adicionales…"
            className="w-full px-3 py-2 text-sm rounded-lg border border-gray-200 focus:outline-none focus:border-[#CC2229]/60 resize-none" />
        </div>

        {err && <p className="text-xs text-[#CC2229] font-medium">{err}</p>}

        <PlantaRequired>
          {(ok) => (
            <div className="grid grid-cols-2 gap-3 pt-1">
              <button onClick={onBack}
                className="py-2.5 rounded-xl border border-gray-200 text-sm text-gray-600 hover:bg-gray-50 cursor-pointer transition-colors font-medium">
                Cancelar
              </button>
              <button onClick={handleSave} disabled={saving || !ok}
                className="py-2.5 rounded-xl bg-[#CC2229] text-white text-sm font-semibold hover:bg-[#B01E24] disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer transition-colors">
                {saving ? "Guardando…" : "Registrar pago"}
              </button>
            </div>
          )}
        </PlantaRequired>
      </div>
    </div>
  );
}

// ─── Detalle Pago ─────────────────────────────────────────────────────────────

function DetallePagoView({ pago, progs, onBack, onUpdated }: {
  pago: Pago;
  progs: Prog[];
  onBack: () => void;
  onUpdated: (pago: Pago, progUpdates: { id: string; montoPagado: number }[]) => void;
}) {
  const [pagoLocal, setPagoLocal]       = useState<Pago>(pago);
  const [progsLocal, setProgsLocal]     = useState<Prog[]>(progs);
  const [remTab, setRemTab]             = useState<"pendientes" | "pagadas">("pendientes");
  const [selectedProgId, setSelectedId] = useState("");
  const [montoAbono, setMontoAbono]     = useState("");
  const [saving, setSaving]             = useState(false);

  const progsCliente = useMemo(
    () => progsLocal.filter((p) => norm(p.cliente) === norm(pagoLocal.cliente)).sort((a, b) => b.dia.localeCompare(a.dia)),
    [progsLocal, pagoLocal.cliente],
  );

  const aplicadosIds = new Set(pagoLocal.abonos.map((a) => a.programacionId));

  function progTieneRecibo(p: Prog) {
    return !!(p.reciboFolio || p.recibo || (p.recibos?.length ?? 0) > 0);
  }
  function progRecibosLabel(p: Prog): string {
    const lista = p.recibos && p.recibos.length > 0 ? p.recibos : p.recibo ? [p.recibo] : p.reciboFolio ? [p.reciboFolio] : [];
    return lista.join(", ");
  }

  const pendientes = progsCliente.filter((p) => saldoPendiente(p) > 0.01 && !aplicadosIds.has(p.id) && !progTieneRecibo(p));
  const pagadas    = progsCliente.filter((p) => aplicadosIds.has(p.id) || saldoPendiente(p) <= 0.01 || progTieneRecibo(p));

  const selectedProg = progsCliente.find((p) => p.id === selectedProgId);
  const saldoRem     = selectedProg ? saldoPendiente(selectedProg) : 0;
  const restante     = pagoLocal.cantidad - pagoLocal.saldoAplicado;

  // Pago registrado sin asociaciones — ofrece aplicar automáticamente
  const puedeAutoAplicar = pagoLocal.abonos.length === 0 && pagoLocal.saldoAplicado === 0 && pendientes.length > 0 && !pagoLocal._isRecibo;

  async function handleAutoAplicar() {
    setSaving(true);
    try {
      const abonos: AbonoAplicado[] = [];
      const progUpdates: { id: string; montoPagado: number }[] = [];
      let remaining = pagoLocal.cantidad;
      for (const prog of [...pendientes].sort((a, b) => a.dia.localeCompare(b.dia))) {
        if (remaining <= 0.001) break;
        const sp = saldoPendiente(prog);
        if (sp <= 0.001) continue;
        const monto = parseFloat(Math.min(sp, remaining).toFixed(2));
        abonos.push({ programacionId: prog.id, folio: prog.folio ?? prog.id.slice(-6), monto });
        progUpdates.push({ id: prog.id, montoPagado: parseFloat(((prog.montoPagado ?? 0) + monto).toFixed(2)) });
        remaining = parseFloat((remaining - monto).toFixed(2));
      }
      if (abonos.length === 0) return;
      const nuevoSaldo = parseFloat((pagoLocal.cantidad - remaining).toFixed(2));
      const updatedPago = { ...pagoLocal, abonos, saldoAplicado: nuevoSaldo };

      const saves: Promise<unknown>[] = [
        upsertDocument(COLLECTIONS.pagos, pagoLocal.id, { abonos, saldoAplicado: nuevoSaldo }),
      ];
      for (const upd of progUpdates) {
        saves.push(upsertDocument(COLLECTIONS.programaciones, upd.id, {
          montoPagado: upd.montoPagado,
          fechaPago: pagoLocal.fecha,
          metodoPago: pagoLocal.tipoPago,
        }));
      }
      await Promise.all(saves);

      setProgsLocal((prev) => prev.map((p) => {
        const upd = progUpdates.find((u) => u.id === p.id);
        return upd ? { ...p, montoPagado: upd.montoPagado } : p;
      }));
      setPagoLocal(updatedPago);
      onUpdated(updatedPago, progUpdates);
    } finally {
      setSaving(false);
    }
  }

  function handleSelectProg(id: string) {
    setSelectedId(id);
    const prog = progsCliente.find((p) => p.id === id);
    if (!prog) return;
    setMontoAbono(Math.min(saldoPendiente(prog), restante).toFixed(2));
  }

  async function handleGuardar() {
    const monto = parseFloat(montoAbono);
    if (!selectedProgId || !monto || monto <= 0 || monto > restante + 0.001) return;
    setSaving(true);
    try {
      const nuevoAbono: AbonoAplicado = {
        programacionId: selectedProgId,
        folio: selectedProg?.folio ?? selectedProgId,
        monto,
      };
      const updatedAbonos = [...pagoLocal.abonos, nuevoAbono];
      const nuevoSaldo    = pagoLocal.saldoAplicado + monto;
      const updatedPago   = { ...pagoLocal, abonos: updatedAbonos, saldoAplicado: nuevoSaldo };

      const prog         = selectedProg!;
      const nuevoPagado  = (prog.montoPagado ?? 0) + monto;

      const saves: Promise<unknown>[] = [
        upsertDocument(COLLECTIONS.programaciones, selectedProgId, {
          montoPagado: nuevoPagado,
          fechaPago: pagoLocal.fecha,
          metodoPago: pagoLocal.tipoPago,
        }),
      ];
      if (!pagoLocal._isRecibo) {
        saves.push(upsertDocument(COLLECTIONS.pagos, pagoLocal.id, { abonos: updatedAbonos, saldoAplicado: nuevoSaldo }));
      }
      await Promise.all(saves);

      // Update local progs
      setProgsLocal((prev) =>
        prev.map((p) => p.id === selectedProgId ? { ...p, montoPagado: nuevoPagado } : p),
      );
      setPagoLocal(updatedPago);
      onUpdated(updatedPago, [{ id: selectedProgId, montoPagado: nuevoPagado }]);
      setSelectedId("");
      setMontoAbono("");
    } finally {
      setSaving(false);
    }
  }

  const pct = pagoLocal.cantidad > 0 ? (pagoLocal.saldoAplicado / pagoLocal.cantidad) * 100 : 0;

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 space-y-5">
      {/* Header */}
      <div className="flex items-center gap-3">
        <button onClick={onBack} className="p-2 rounded-xl text-gray-400 hover:bg-gray-100 cursor-pointer transition-colors">
          <ArrowLeft size={18} />
        </button>
        <div>
          <p className="text-xs text-gray-400">{pagoLocal._isRecibo ? "Recibos" : "Pagos"} / {fmtDate(pagoLocal.fecha)}</p>
          <h1 className="text-xl font-bold text-gray-900">
            {pagoLocal._isRecibo ? "Recibo" : "Pago"} de cliente <span className="text-[#CC2229]">{pagoLocal.cliente}</span> por {currency(pagoLocal.cantidad)}
          </h1>
        </div>
      </div>

      {/* Info */}
      <div className="bg-white rounded-2xl border border-gray-100 p-4 flex flex-wrap gap-x-8 gap-y-1.5 text-sm">
        <span><span className="text-gray-400">Transacción:</span> <span className="font-medium text-gray-700">{pagoLocal.tipoPago || "—"}</span></span>
        <span><span className="text-gray-400">Banco:</span> <span className="font-medium text-gray-700">{pagoLocal.banco || "—"}</span></span>
        <span><span className="text-gray-400">Anticipo:</span> <span className="font-medium text-gray-700">{pagoLocal.anticipo ? "Sí" : "No"}</span></span>
        {pagoLocal.observaciones && (
          <span><span className="text-gray-400">Notas:</span> <span className="font-medium text-gray-700">{pagoLocal.observaciones}</span></span>
        )}
      </div>

      {/* Banner */}
      <div className="bg-[#1A1A1A] rounded-2xl p-5">
        <p className="text-[10px] text-white/40 font-semibold uppercase tracking-widest text-center mb-4">Pago a múltiples remisiones</p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-center">
          {[
            { label: "Cantidad de abono", val: currency(pagoLocal.cantidad) },
            { label: "Abonado", val: currency(pagoLocal.saldoAplicado) },
            { label: "Restante", val: currency(restante) },
          ].map((k) => (
            <div key={k.label}>
              <p className="text-[10px] text-white/40 uppercase tracking-widest mb-1">{k.label}</p>
              <p className="text-2xl font-bold text-white">{k.val}</p>
            </div>
          ))}
        </div>
        <div className="mt-4 bg-white/10 rounded-full h-1.5">
          <div className="h-1.5 rounded-full bg-[#CC2229] transition-all" style={{ width: `${Math.min(pct, 100)}%` }} />
        </div>
      </div>

      {/* Banner: pago sin asociar — aplicar automáticamente */}
      {puedeAutoAplicar && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl px-5 py-4 flex items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertTriangle size={16} className="text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-amber-900">Pago sin asociar a coladas</p>
              <p className="text-xs text-amber-700 mt-0.5">
                Este pago no tiene abonos registrados. Se puede aplicar automáticamente a las {pendientes.length} colada{pendientes.length !== 1 ? "s" : ""} pendientes (de la más antigua a la más reciente).
              </p>
            </div>
          </div>
          <button
            onClick={handleAutoAplicar}
            disabled={saving}
            className="shrink-0 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer disabled:opacity-60 flex items-center gap-2 whitespace-nowrap">
            {saving ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />}
            Aplicar automáticamente
          </button>
        </div>
      )}

      {/* Registro de pago */}
      {restante > 0.01 && (
        <div className="bg-white rounded-2xl border border-gray-100 p-5 space-y-3">
          <p className="text-sm font-semibold text-gray-700">Registro de pago</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
            {/* Remisión */}
            <div>
              <label className="block text-xs font-medium text-gray-400 mb-1.5">Remisión</label>
              <AppSelect value={selectedProgId} onChange={(e) => handleSelectProg(e.target.value)}>
                <option value="">Seleccionar…</option>
                {pendientes.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.reciboFolio || p.folio || p.id.slice(-6)} · {fmtDate(p.dia)} · {currency(saldoPendiente(p))}
                  </option>
                ))}
              </AppSelect>
            </div>
            {/* Saldo remisión */}
            <div>
              <label className="block text-xs font-medium text-gray-400 mb-1.5">Saldo de la remisión</label>
              <input readOnly value={selectedProg ? currency(saldoRem) : ""}
                className="w-full px-3 py-2 text-sm rounded-lg border border-gray-100 bg-gray-50 text-gray-500" />
            </div>
            {/* Monto + saldar completa */}
            <div>
              <label className="block text-xs font-medium text-gray-400 mb-1.5">Saldo restante de la remisión</label>
              <input readOnly value={selectedProg ? currency(Math.max(0, saldoRem - parseFloat(montoAbono || "0"))) : ""}
                className="w-full px-3 py-2 text-sm rounded-lg border border-gray-100 bg-gray-50 text-gray-500" />
              {selectedProg && (
                <button onClick={() => setMontoAbono(Math.min(saldoRem, restante).toFixed(2))}
                  className="mt-1 text-[11px] text-[#CC2229] font-semibold hover:text-[#B01E24] cursor-pointer transition-colors">
                  Saldar completa
                </button>
              )}
            </div>
            {/* Restante + guardar */}
            <div>
              <label className="block text-xs font-medium text-gray-400 mb-1.5">Restante</label>
              <div className="flex gap-2 items-stretch">
                <input readOnly value={currency(Math.max(0, restante - parseFloat(montoAbono || "0")))}
                  className="flex-1 px-3 py-2 text-sm rounded-lg border border-gray-100 bg-gray-50 text-gray-500 min-w-0" />
                <button onClick={handleGuardar}
                  disabled={saving || !selectedProgId || !montoAbono || parseFloat(montoAbono) <= 0}
                  className="px-4 py-2 bg-[#CC2229] text-white text-sm font-semibold rounded-lg hover:bg-[#B01E24] disabled:opacity-50 cursor-pointer transition-colors whitespace-nowrap">
                  {saving ? "…" : "Guardar"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Remisiones / Abonos */}
      <div className="grid grid-cols-2 gap-4">
        {/* Coladas cliente */}
        <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
          <div className="flex border-b border-gray-100">
            {(["pendientes", "pagadas"] as const).map((t) => (
              <button key={t} onClick={() => setRemTab(t)}
                className={`flex-1 py-3 text-xs font-semibold transition-colors cursor-pointer capitalize ${remTab === t ? "bg-[#1A1A1A] text-white" : "text-gray-400 hover:bg-gray-50"}`}>
                {t === "pendientes" ? `Pendientes (${pendientes.length})` : `Pagadas (${pagadas.length})`}
              </button>
            ))}
          </div>
          <ul className="divide-y divide-gray-50 max-h-72 overflow-y-auto">
            {(remTab === "pendientes" ? pendientes : pagadas).length === 0 && (
              <li className="px-4 py-6 text-sm text-gray-400 text-center">Sin coladas</li>
            )}
            {(remTab === "pendientes" ? pendientes : pagadas).map((p) => {
              const sp = saldoPendiente(p);
              const conRecibo = progTieneRecibo(p);
              const recibosLabel = progRecibosLabel(p);
              return (
                <li key={p.id} className="px-4 py-3 text-xs">
                  <div className="flex justify-between gap-2">
                    <div>
                      <p className="font-semibold text-gray-700 flex items-center gap-1">
                        <span className={`inline-block w-2 h-2 rounded-full ${conRecibo || sp <= 0.01 ? "bg-green-400" : "bg-[#CC2229]"}`} />
                        Remisión: {p.reciboFolio || p.folio || p.id.slice(-6)}
                      </p>
                      <p className="text-gray-400 mt-0.5">Cantidad {currency(p.total ?? 0)}</p>
                      {conRecibo ? (
                        <p className="text-green-600 font-medium mt-0.5">Pagado con recibo{recibosLabel ? `: ${recibosLabel}` : ""}</p>
                      ) : (
                        <>
                          <p className="text-gray-400">Abonado {currency(p.montoPagado ?? 0)}</p>
                          <p className="text-gray-400">Restante {currency(sp)}</p>
                        </>
                      )}
                      {p.nombreObra && <p className="text-gray-300 mt-0.5">{p.nombreObra}</p>}
                    </div>
                    <p className="text-gray-300 shrink-0">{fmtDate(p.dia)}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Abonos aplicados */}
        <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-100">
            <p className="text-xs font-semibold text-gray-500">Abonos</p>
          </div>
          <ul className="divide-y divide-gray-50 max-h-72 overflow-y-auto">
            {pagoLocal.abonos.length === 0 && (
              <li className="px-4 py-6 text-sm text-gray-400 text-center">Sin abonos registrados</li>
            )}
            {pagoLocal.abonos.map((a, i) => (
              <li key={i} className="px-4 py-3 flex items-center justify-between">
                <p className="text-xs font-semibold text-gray-700">Remisión: {a.folio}</p>
                <p className="text-sm font-bold text-green-600">{currency(a.monto)}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
