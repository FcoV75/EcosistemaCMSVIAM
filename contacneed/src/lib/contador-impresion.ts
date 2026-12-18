import { escapeHtml } from './html-escape'

export type FilaImpresionCategoria = {
  tipo: string
  categoria: string
  count: string | number
  total: string
}

export type FilaImpresionMovimiento = {
  fecha: string
  tipo: string
  categoria: string
  concepto: string
  monto: string
}

/** HTML de impresión con todo el texto dinámico escapado. No inserta HTML crudo. */
export function htmlResumenContador(input: {
  tituloPeriodo: string
  ingresos: string
  egresos: string
  saldo: string
  saldoAnio: string
  categorias: FilaImpresionCategoria[]
  movimientos: FilaImpresionMovimiento[]
  nota: string
}) {
  const e = escapeHtml
  const categorias = input.categorias
    .map(
      (c) =>
        `<tr><td>${e(c.tipo)}</td><td>${e(c.categoria)}</td><td>${e(c.count)}</td><td style="text-align:right">${e(c.total)}</td></tr>`,
    )
    .join('')
  const movimientos = input.movimientos
    .map(
      (m) =>
        `<tr><td>${e(m.fecha)}</td><td>${e(m.tipo)}</td><td>${e(m.categoria)}</td><td>${e(m.concepto)}</td><td style="text-align:right">${e(m.monto)}</td></tr>`,
    )
    .join('')

  return `<!doctype html><html lang="es"><head><meta charset="utf-8"/><title>Resumen Contador ${e(input.tituloPeriodo)}</title>
      <style>body{font-family:system-ui,sans-serif;padding:24px;color:#111}h1{font-size:1.25rem}table{width:100%;border-collapse:collapse;margin-top:12px;font-size:12px}th,td{border:1px solid #ddd;padding:6px;text-align:left}.nums{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:16px 0}.card{border:1px solid #ddd;padding:10px;border-radius:8px}p.note{font-size:11px;color:#555;margin-top:24px}</style></head><body>
      <h1>Tu Contador Privado · ${e(input.tituloPeriodo)}</h1>
      <div class="nums">
        <div class="card"><strong>Ingresos</strong><div>${e(input.ingresos)}</div></div>
        <div class="card"><strong>Egresos</strong><div>${e(input.egresos)}</div></div>
        <div class="card"><strong>Saldo del mes</strong><div>${e(input.saldo)}</div></div>
      </div>
      <p><strong>Saldo acumulado del año:</strong> ${e(input.saldoAnio)}</p>
      <h2>Por categoría</h2>
      <table><thead><tr><th>Tipo</th><th>Categoría</th><th>#</th><th>Total</th></tr></thead><tbody>${categorias || '<tr><td colspan="4">Sin datos</td></tr>'}</tbody></table>
      <h2>Movimientos</h2>
      <table><thead><tr><th>Fecha</th><th>Tipo</th><th>Categoría</th><th>Concepto</th><th>Monto</th></tr></thead><tbody>${movimientos || '<tr><td colspan="5">Sin movimientos</td></tr>'}</tbody></table>
      <p class="note">${e(input.nota)}</p>
      <script>window.onload=function(){window.print()}</script></body></html>`
}
