import { NextRequest, NextResponse } from "next/server";

// Valida la e.firma y devuelve certB64, keyB64 y RFC.
// El CLIENTE es quien escribe en Firestore (tiene sesión autenticada).
// La contraseña NO se guarda — se pide en cada sesión de descarga.

async function fileToBase64(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  return Buffer.from(buf).toString("base64");
}

export async function POST(req: NextRequest) {
  try {
    const form = await req.formData();
    const cerFile = form.get("cer") as File | null;
    const keyFile = form.get("key") as File | null;
    const password = (form.get("password") as string | null)?.trim() ?? "";

    if (!cerFile || !keyFile || !password) {
      return NextResponse.json({ error: "Se requieren los archivos .cer, .key y la contraseña." }, { status: 400 });
    }

    const certB64 = await fileToBase64(cerFile);
    const keyB64  = await fileToBase64(keyFile);

    // Validar e.firma
    const { Fiel } = await import("@nodecfdi/sat-ws-descarga-masiva");
    const certBinary = Buffer.from(certB64, "base64").toString("binary");
    const keyBinary  = Buffer.from(keyB64,  "base64").toString("binary");

    let rfc = "";
    try {
      const fiel = Fiel.create(certBinary, keyBinary, password);
      if (!fiel.isValid()) {
        // Contraseña y archivos OK pero isValid() = false → cert vencida o no es FIEL.
        // Importar Credential para obtener detalles del certificado.
        try {
          const { Credential } = await import("@nodecfdi/credentials/node");
          const cred = Credential.create(certBinary, keyBinary, password);
          const cert = cred.certificate();
          if (!cert.satType().isFiel()) {
            return NextResponse.json({
              error: "El archivo .cer es un CSD (sello digital), no una e.firma (FIEL). Usa el certificado de tu e.firma personal del SAT.",
            }, { status: 422 });
          }
          const validTo = cert.validToDateTime();
          const fmtDate = validTo.setLocale("es-MX").toFormat("dd 'de' MMMM 'de' yyyy");
          return NextResponse.json({
            error: `La e.firma está vencida desde el ${fmtDate}. Para continuar, renuévala en el SAT o en un módulo autorizado (SAT Módulo de Atención).`,
          }, { status: 422 });
        } catch {
          return NextResponse.json({ error: "e.firma inválida o expirada. Verifica los archivos y la contraseña." }, { status: 422 });
        }
      }
      rfc = fiel.getRfc();
    } catch (e) {
      return NextResponse.json({ error: `Contraseña incorrecta o archivos dañados: ${(e as Error).message}` }, { status: 422 });
    }

    // Devolver datos al cliente — el cliente escribe en Firestore (tiene sesión autenticada)
    return NextResponse.json({ ok: true, rfc, certB64, keyB64, password });
  } catch (err) {
    console.error("[sat/configurar]", err);
    return NextResponse.json({ error: `Error al validar: ${(err as Error).message}` }, { status: 500 });
  }
}
