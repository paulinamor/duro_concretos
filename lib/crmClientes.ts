export type TipoCliente = "Constructora" | "Gobierno" | "Particular" | "Inmobiliaria" | "Industrial";
export type EstatusCliente = "Activo" | "Inactivo" | "Prospecto" | "Bloqueado";
export type CalificacionCliente = "A" | "B" | "C";

export interface Cliente {
  id: string;
  razonSocial: string;
  nombreComercial: string;
  rfc: string;
  domicilio: string;
  colonia: string;
  municipio: string;
  estado: string;
  cp: string;
  contacto: string;
  cargo: string;
  telefono: string;
  email: string;
  tipoCliente: TipoCliente;
  vendedorAsignado: string;
  limiteCredito: number;
  saldoPendiente: number;
  diasCredito: number;
  ultimaCompra: string;
  totalComprasAnio: number;
  m3Acumulados: number;
  estatus: EstatusCliente;
  calificacion: CalificacionCliente;
  fechaAlta: string;
  notas: string;
  regimenFiscal?: string;
  usoCfdi?: string;
  esContratista?: boolean;
  clienteFinalRfc?: string;
  clienteFinalNombre?: string;
  /** Razones sociales adicionales a las que también se le factura a este cliente. */
  razonesSociales?: RazonSocialFiscal[];
}

export interface RazonSocialFiscal {
  id: string;
  razonSocial: string;
  rfc: string;
  regimenFiscal?: string;
  cp?: string;
  usoCfdi?: string;
  email?: string;
}

type ClienteFiscal = Pick<Cliente, "id" | "razonSocial" | "rfc" | "regimenFiscal" | "cp" | "usoCfdi" | "email" | "razonesSociales">;

/** Todas las razones sociales del cliente; la principal (datos del propio cliente) va primero con id "principal". */
export function razonesFiscalesDe(c: Partial<ClienteFiscal>): (RazonSocialFiscal & { principal: boolean })[] {
  const principal = {
    id: "principal",
    razonSocial: c.razonSocial ?? "",
    rfc: (c.rfc ?? "").trim().toUpperCase(),
    regimenFiscal: c.regimenFiscal,
    cp: c.cp,
    usoCfdi: c.usoCfdi,
    email: c.email,
    principal: true,
  };
  const extras = (c.razonesSociales ?? [])
    .filter((r) => r.razonSocial?.trim() || r.rfc?.trim())
    .map((r) => ({ ...r, rfc: (r.rfc ?? "").trim().toUpperCase(), principal: false }));
  return [principal, ...extras];
}

/** Busca por RFC en la razón principal y en las adicionales de todos los clientes. */
export function buscarRazonPorRfc<T extends Partial<ClienteFiscal>>(clientes: T[], rfc: string): { cliente: T; razon: RazonSocialFiscal & { principal: boolean } } | null {
  const clean = rfc.trim().toUpperCase();
  if (!clean) return null;
  for (const cliente of clientes) {
    const razon = razonesFiscalesDe(cliente).find((r) => r.rfc === clean);
    if (razon) return { cliente, razon };
  }
  return null;
}

export const tiposCliente: TipoCliente[] = ["Constructora", "Gobierno", "Particular", "Inmobiliaria", "Industrial"];
export const estatusCliente: EstatusCliente[] = ["Activo", "Inactivo", "Prospecto", "Bloqueado"];
