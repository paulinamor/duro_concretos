// Agrupa puntos que quedan a menos de `radioPx` píxeles en pantalla (agrupamiento voraz, estable por orden de entrada).
export interface PuntoPantalla {
  id: string;
  x: number;
  y: number;
}

export function agruparPorCercania(puntos: PuntoPantalla[], radioPx: number, nunca: Set<string> = new Set()): string[][] {
  const r2 = radioPx * radioPx;
  const asignado = new Set<string>();
  const grupos: string[][] = [];
  for (const p of puntos) {
    if (asignado.has(p.id)) continue;
    asignado.add(p.id);
    if (nunca.has(p.id)) { grupos.push([p.id]); continue; }
    const grupo = [p.id];
    for (const q of puntos) {
      if (asignado.has(q.id) || nunca.has(q.id)) continue;
      const dx = q.x - p.x, dy = q.y - p.y;
      if (dx * dx + dy * dy <= r2) { grupo.push(q.id); asignado.add(q.id); }
    }
    grupos.push(grupo);
  }
  return grupos;
}
