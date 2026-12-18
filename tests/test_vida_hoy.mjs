import assert from 'node:assert/strict'
import fs from 'node:fs'
import {
  claveHabitosHoy,
  claveHabitosHoyLegacy,
  fechaHoyLocal,
  guardarHabitosHoy,
  leerHabitosHoy,
} from '../contacneed/src/lib/vida-hoy.ts'

function memoria() {
  const datos = new Map()
  return {
    datos,
    getItem(key) {
      return datos.has(key) ? datos.get(key) : null
    },
    setItem(key, value) {
      datos.set(key, String(value))
    },
    removeItem(key) {
      datos.delete(key)
    },
  }
}

const fecha = fechaHoyLocal(new Date(2026, 11, 18))
assert.equal(fecha, '2026-12-18')
assert.equal(claveHabitosHoyLegacy(fecha), 'cn-vida-hoy-2026-12-18')
assert.equal(claveHabitosHoy('user-a', fecha), 'cn-vida-hoy-user-a-2026-12-18')
assert.equal(claveHabitosHoy('  ', fecha), '')
assert.notEqual(claveHabitosHoy('user-a', fecha), claveHabitosHoy('user-b', fecha))

const caja = memoria()
caja.setItem(claveHabitosHoyLegacy(fecha), JSON.stringify({ agua: true, pausa: false }))
const ana = leerHabitosHoy(caja, 'user-a', fecha)
assert.deepEqual(ana, { agua: true, pausa: false })
assert.equal(caja.getItem(claveHabitosHoyLegacy(fecha)), null)
assert.equal(caja.getItem(claveHabitosHoy('user-a', fecha)), JSON.stringify({ agua: true, pausa: false }))

const beto = leerHabitosHoy(caja, 'user-b', fecha)
assert.deepEqual(beto, {})
assert.equal(caja.getItem(claveHabitosHoy('user-b', fecha)), null)

guardarHabitosHoy(caja, 'user-b', { movimiento: true }, fecha)
assert.deepEqual(leerHabitosHoy(caja, 'user-a', fecha), { agua: true, pausa: false })
assert.deepEqual(leerHabitosHoy(caja, 'user-b', fecha), { movimiento: true })

caja.setItem(claveHabitosHoy('user-a', fecha), JSON.stringify({ agua: false }))
caja.setItem(claveHabitosHoyLegacy(fecha), JSON.stringify({ agua: true }))
assert.deepEqual(leerHabitosHoy(caja, 'user-a', fecha), { agua: false })
assert.equal(caja.getItem(claveHabitosHoyLegacy(fecha)), JSON.stringify({ agua: true }))

const roto = memoria()
roto.setItem(claveHabitosHoyLegacy(fecha), '{"agua":true}')
roto.setItem = () => {
  throw new Error('lleno')
}
assert.deepEqual(leerHabitosHoy(roto, 'user-a', fecha), { agua: true })
assert.equal(roto.getItem(claveHabitosHoyLegacy(fecha)), '{"agua":true}')

assert.deepEqual(leerHabitosHoy(memoria(), '', fecha), {})

const sucio = memoria()
sucio.setItem(claveHabitosHoyLegacy(fecha), '{"agua":true,"html":"<script>","n":1,"ok":false}')
assert.deepEqual(leerHabitosHoy(sucio, 'user-a', fecha), { agua: true, ok: false })

const vista = fs.readFileSync('contacneed/src/routes/vida-diaria.tsx', 'utf8')
assert.match(vista, /leerHabitosHoy\(localStorage, user\.id\)/)
assert.match(vista, /guardarHabitosHoy\(localStorage, user\.id, next\)/)
assert.equal(vista.includes('cn-vida-hoy-${'), false)
assert.equal(vista.includes('function hoyKey'), false)

console.log('test_vida_hoy: ok')
