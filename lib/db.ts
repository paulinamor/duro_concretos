import {
  collection,
  doc,
  getDocs,
  getDoc,
  setDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  getCountFromServer,
  onSnapshot,
  runTransaction,
  QueryConstraint,
  DocumentData,
  WithFieldValue,
  writeBatch,
} from "firebase/firestore";
import { db, authReady } from "./firebase";
import type { Planta } from "./auth";
import { logAudit } from "./errorLogger";

// ---------- generic helpers ----------

function getDb() {
  if (!db) {
    throw new Error("missing-firebase-config");
  }
  return db;
}

export async function getCollectionDocs<T>(
  collectionName: string,
  constraints: QueryConstraint[] = [],
): Promise<T[]> {
  await authReady;
  const ref = collection(getDb(), collectionName);
  const q = constraints.length ? query(ref, ...constraints) : ref;
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as T));
}

export async function getDocument<T>(
  collectionName: string,
  id: string,
): Promise<T | null> {
  const snap = await getDoc(doc(getDb(), collectionName, id));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() } as T;
}

export async function upsertDocument<T extends WithFieldValue<DocumentData>>(
  collectionName: string,
  id: string,
  data: Omit<T, "id">,
): Promise<void> {
  await setDoc(doc(getDb(), collectionName, id), data, { merge: true });
}

export async function deleteDocument(
  collectionName: string,
  id: string,
  auditSummary?: string,
): Promise<void> {
  let before: Record<string, unknown> | undefined;
  try {
    const snap = await getDoc(doc(getDb(), collectionName, id));
    if (snap.exists()) before = { id: snap.id, ...snap.data() } as Record<string, unknown>;
  } catch { /* silent — don't block deletion */ }

  await deleteDoc(doc(getDb(), collectionName, id));

  logAudit({
    action: "delete",
    collection: collectionName,
    documentId: id,
    summary: auditSummary ?? `Eliminado: ${collectionName}/${id}`,
    before,
  }).catch(() => {});
}

// Borra TODOS los documentos de una colección donde field == value (batch)
export async function deleteDocumentsByField(
  collectionName: string,
  field: string,
  value: unknown,
): Promise<number> {
  await authReady;
  const ref  = collection(getDb(), collectionName);
  const snap = await getDocs(query(ref, where(field, "==", value)));
  if (snap.empty) return 0;
  const batch = writeBatch(getDb());
  snap.docs.forEach(d => batch.delete(d.ref));
  await batch.commit();
  return snap.docs.length;
}

// ---------- user profiles ----------

export interface UserProfile {
  id: string;
  email: string;
  nombre: string;
  role: "admin" | "operador";
  modules: "all" | string[];
  status: "Activo" | "Inactivo";
  planta?: "Pesquería" | "Allende" | "Todas";
  createdAt: string;
  canAuthorize?: boolean;                        // puede ver y resolver solicitudes de autorización
  permisos?: Record<string, "r" | "w" | "rw">;  // permiso granular por módulo (default: "rw")
}

// Solicitudes de autorización para acciones sensibles
export interface SolicitudAutorizacion {
  id?: string;
  tipo: "eliminar_programacion" | "editar_inventario" | "nuevo_cliente" | "editar_pago" | "eliminar_pago" | "cambio_planta_programacion" | "eliminar_recibo" | "editar_recibo";
  // eliminar_programacion / cambio_planta_programacion
  programacionId?: string;
  folio?: string;
  dia?: string;
  cliente?: string;
  // eliminar_recibo / editar_recibo
  reciboId?: string;
  reciboFolio?: string;
  // cambio_planta_programacion
  plantaOrigen?: string;
  plantaDestino?: string;
  // editar_inventario
  documentoId?: string;
  camposActuales?: Record<string, unknown>;
  camposPropuestos?: Record<string, unknown>;
  materialLabel?: string;
  // nuevo_cliente
  clienteData?: Record<string, unknown>;
  // shared
  motivo: string;
  solicitanteNombre: string;
  solicitanteEmail: string;
  status: "pendiente" | "aprobada" | "rechazada";
  creadoEn: string;
  resueltoPor?: string;
  resueltaEn?: string;
  comentarioResolucion?: string;
  planta?: string;
}

// Notificaciones del sistema (reales, desde Firestore)
export interface Notificacion {
  id?: string;
  titulo: string;
  detalle: string;
  href: string;
  tag: string;
  tipo: "sistema" | "autorizacion" | "transporte" | "finanzas" | "operaciones" | "rrhh";
  prioridad?: "normal" | "alta";
  destinatarioEmail: string;   // email específico o "todos"
  leidoPor: string[];           // array de emails que ya la leyeron
  creadoEn: string;
  expiraEn?: string;
  planta?: string;
}

export interface AppError {
  id?: string;
  message: string;
  stack?: string;
  route: string;
  userEmail: string;
  userName: string;
  timestamp: string;
  type: "runtime" | "unhandled_promise" | "network" | "react";
  resolved: boolean;
  context?: Record<string, unknown>;
}

export interface AuditEntry {
  id?: string;
  action: "create" | "update" | "delete";
  collection: string;
  documentId: string;
  userEmail: string;
  userName: string;
  timestamp: string;
  planta?: string;
  summary?: string;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
}

export async function getAllUserProfiles(): Promise<UserProfile[]> {
  return getCollectionDocs<UserProfile>("users");
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  return getDocument<UserProfile>("users", uid);
}

export async function getUserProfileByEmail(
  email: string,
): Promise<UserProfile | null> {
  const results = await getCollectionDocs<UserProfile>("users", [
    where("email", "==", email),
  ]);
  return results[0] ?? null;
}

export async function upsertUserProfile(
  uid: string,
  data: Omit<UserProfile, "id">,
): Promise<void> {
  return upsertDocument<UserProfile>("users", uid, data);
}

export function withoutUserProfileId(profile: UserProfile): Omit<UserProfile, "id"> {
  const { id, ...data } = profile;
  void id;
  return data;
}

export async function deleteUserProfile(uid: string): Promise<void> {
  return deleteDocument("users", uid);
}

// ---------- collection names ----------

export const COLLECTIONS = {
  users: "users",
  operadores: "operadores",
  unidades: "unidades",
  clientes: "clientes",
  viajes: "viajes",
  pipeline: "pipeline",
  mantenimientos: "mantenimientos",
  refacciones: "refacciones",
  seguros: "seguros",
  diesel: "diesel",
  reparaciones: "reparaciones",
  fallas: "fallas",
  cajaChica: "cajaChica",
  efectivo: "efectivo",
  inventarioMovimientos: "inventarioMovimientos",
  inventarioStock: "inventarioStock",
  remisiones: "remisiones",
  entradasMaterial: "entradasMaterial",
  existenciasIniciales: "existenciasIniciales",
  nomina: "nomina",
  programaciones: "programaciones",
  cuentasPorCobrar: "cuentasPorCobrar",
  cuentasPorPagar: "cuentasPorPagar",
  configuracion: "configuracion",
  cfdiEmitidos: "cfdiEmitidos",
  descargasSAT: "descargasSAT",
  obras: "obras",
  salidasEfectivo: "salidasEfectivo",
  pagos: "pagos",
  solicitudesAutorizacion: "solicitudesAutorizacion",
  notificaciones: "notificaciones",
  asistencias: "asistencias",
  productos: "productos",
  errores:   "errores",
  auditLog:  "auditLog",
  cajasConfig:          "cajasConfig",
  cajasDistribuciones:  "cajasDistribuciones",
  cajasSalidas:         "cajasSalidas",
  traspasos:            "traspasos",
  tickets:              "tickets",
  pagosProveedorMat:    "pagosProveedorMat",
} as const;

export type TicketTipo     = "bug" | "mejora" | "pregunta" | "otro";
export type TicketPrioridad = "baja" | "media" | "alta" | "crítica";
export type TicketStatus   = "abierto" | "en-proceso" | "resuelto" | "cerrado";

export interface Ticket {
  id?: string;
  tipo: TicketTipo;
  titulo: string;
  descripcion: string;
  prioridad: TicketPrioridad;
  status: TicketStatus;
  autorEmail: string;
  autorNombre: string;
  planta?: string;
  ruta?: string;
  creadoEn: string;
  actualizadoEn?: string;
  respuesta?: string;
  resueltoPor?: string;
  resueltaEn?: string;
  adjuntos?: string[];
  modulo?: string;
  pasos?: string;
  navegador?: string;
  sistemaInfo?: Record<string, string>;
}

export { where, orderBy, limit, startAfter, type QueryConstraint };

export async function countCollectionDocs(
  collectionName: string,
  constraints: QueryConstraint[] = [],
): Promise<number> {
  const dbInstance = getDb();
  const ref = collection(dbInstance, collectionName);
  const q = constraints.length ? query(ref, ...constraints) : ref;
  const snap = await getCountFromServer(q);
  return snap.data().count;
}

export function subscribeToCollection<T>(
  collectionName: string,
  onData: (docs: T[]) => void,
  constraints: QueryConstraint[] = [],
  onError?: (err: Error) => void,
): () => void {
  let unsub: (() => void) | null = null;
  let cancelled = false;

  // Wait for Firebase Auth to confirm its initial state before opening the
  // Firestore listener — prevents "Missing or insufficient permissions" errors
  // that occur when onSnapshot fires before request.auth is populated server-side.
  authReady.then(() => {
    if (cancelled) return;
    const ref = collection(getDb(), collectionName);
    const q = constraints.length ? query(ref, ...constraints) : ref;
    unsub = onSnapshot(
      q,
      (snap) => { onData(snap.docs.map((d) => ({ id: d.id, ...d.data() } as T))); },
      onError ?? ((err) => console.error(`[Firestore] subscribeToCollection error (${collectionName}):`, err)),
    );
  });

  return () => { cancelled = true; unsub?.(); };
}

// ---------- multi-tenant server-side helpers ----------

/**
 * Fetches docs for a specific plant using Firestore server-side filtering.
 * Pesquería: exact `where("planta", "==", "Pesquería")` — never sees Allende data.
 * Allende / Todas: full fetch (legacy docs have no planta field, so we can't
 *   filter server-side until migrateLegacyPlanta() has been run).
 *
 * After running migrateLegacyPlanta() on every collection, Allende can also
 * use `where("planta", "in", ["Allende", "Todas"])` for true server-side filtering.
 */
export async function getCollectionDocsByPlanta<T extends { planta?: string }>(
  collectionName: string,
  planta: Planta,
  extraConstraints: QueryConstraint[] = [],
): Promise<T[]> {
  if (planta === "Pesquería") {
    return getCollectionDocs<T>(collectionName, [
      where("planta", "==", "Pesquería"),
      ...extraConstraints,
    ]);
  }
  // Allende / Todas: still needs full fetch due to legacy docs without planta field.
  // Run migrateLegacyPlanta() first to enable server-side filtering here too.
  const all = await getCollectionDocs<T>(collectionName, extraConstraints);
  if (planta === "Todas") return all;
  // Allende: include docs with no planta (legacy) or planta === "Allende"
  return all.filter((d) => !d.planta || d.planta === "Todas" || d.planta === "Allende");
}

/**
 * One-time migration: sets planta: "Allende" on every document in the collection
 * that is missing the planta field (or has planta: "Todas").
 * Safe to run multiple times — skips docs that already have a concrete planta.
 * After running this on all collections, Allende queries can use server-side
 * where("planta", "in", ["Allende"]) instead of full-fetch + client filter.
 *
 * Usage (run once from the browser console or a one-off admin page):
 *   import { migrateLegacyPlanta, COLLECTIONS } from "@/lib/db";
 *   await migrateLegacyPlanta(COLLECTIONS.programaciones);
 */
export async function migrateLegacyPlanta(collectionName: string): Promise<{ migrated: number; skipped: number }> {
  const database = getDb();
  const snap = await getDocs(collection(database, collectionName));
  let migrated = 0;
  let skipped = 0;
  let batch = writeBatch(database);
  let batchCount = 0;

  for (const docSnap of snap.docs) {
    const data = docSnap.data();
    if (!data.planta || data.planta === "Todas") {
      batch.update(docSnap.ref, { planta: "Allende" });
      migrated++;
      batchCount++;
      if (batchCount === 499) {
        await batch.commit();
        batch = writeBatch(database);
        batchCount = 0;
      }
    } else {
      skipped++;
    }
  }

  if (batchCount > 0) await batch.commit();
  return { migrated, skipped };
}

/**
 * Atomically returns the next folio number for programaciones.
 * Uses a Firestore transaction on `counters/programaciones` to prevent
 * duplicate folios when multiple users save simultaneously.
 *
 * Returns e.g. "PROG-2026-0051"
 */
export async function nextFolioProgramacion(): Promise<string> {
  const database = getDb();
  const year = new Date().getFullYear();
  const counterRef = doc(database, "counters", `programaciones-${year}`);

  // On first use, seed counter from existing max folio so we don't restart at 1
  let seed = 0;
  const counterSnap = await getDoc(counterRef);
  if (!counterSnap.exists()) {
    const existing = await getDocs(
      query(
        collection(database, "programaciones"),
        where("folio", ">=", `PROG-${year}-`),
        where("folio", "<", `PROG-${year + 1}-`),
        orderBy("folio", "desc"),
        limit(1),
      ),
    );
    if (!existing.empty) {
      const maxFolio = existing.docs[0].data().folio as string;
      const m = maxFolio.match(/PROG-\d{4}-(\d+)/);
      if (m) seed = parseInt(m[1]);
    }
  }

  const nextNum = await runTransaction(database, async (tx) => {
    const snap = await tx.get(counterRef);
    // If another concurrent request already initialized the counter, use its value
    const current = snap.exists() ? (snap.data().last as number) : seed;
    const next = current + 1;
    tx.set(counterRef, { last: next, year });
    return next;
  });

  return `PROG-${year}-${String(nextNum).padStart(4, "0")}`;
}
