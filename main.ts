/**
 * SENSOR DE PUERTA - MICRO:BIT EMISORA  [v5 - DISPLAY SEGUNDO A SEGUNDO]
 * I.E.D. Bilingüe María Cano - Barranquilla
 * ----------------------------------------------------------------
 * PROBLEMA CORREGIDO en v5:
 *   basic.showNumber() para números ≥10 hace scroll (~1.5-2s por número).
 *   Con ícono + scroll + sonidos, el ciclo del forever duraba ~5s,
 *   por lo que el intervalo de 1s disparaba 4-5 veces → el display
 *   saltaba de 5 en 5 (10 → 15 → 20 → 25).
 *
 * SOLUCIÓN — dígito a dígito:
 *   Los dígitos 0-9 se muestran INSTANTÁNEAMENTE (sin scroll) en
 *   la matriz 5×5. Mostramos decenas y unidades por separado:
 *     tiempoAbierto = 15  →  showNumber(1)  +  showNumber(5)
 *     tiempoAbierto = 23  →  showNumber(2)  +  showNumber(3)
 *   Ciclo del display: ~150 + 300 + 300 = ~950ms ≈ 1 segundo.
 *   Resultado: el display actualiza SEGUNDO A SEGUNDO (10, 11, 12…)
 *
 * TRES FIBRAS INDEPENDIENTES:
 *   1. loops.everyInterval(1000) → solo incrementa y envía radio (rápido)
 *   2. basic.forever() DISPLAY   → muestra dígitos (ciclo ≈ 1s)
 *   3. basic.forever() SONIDO    → reproduce alarma sin bloquear display
 *
 * MESH REPETIDOR (v4):
 *   Cada emisor repite señales ajenas con TTL decrementado.
 *   Formato: "PUERTA,estado,contador,tiempo,TTL"
 */

// ── CONFIGURACIÓN ─────────────────────────────────────────────
const NUMERO_PUERTA = 1     // Cambiar para cada salón (1-9)
const SEGUNDOS_ALERTA = 10  // Umbral de alerta en segundos
const RADIO_GROUP = 42      // Igual en todos los Micro:bits
const TTL_INICIAL = 3       // Saltos máximos para el mesh (3 ≈ 60 m en cadena)

// ── VARIABLES ─────────────────────────────────────────────────
let puertaAbierta = false
let tiempoAbierto = 0
let contadorAperturas = 0
let ultimoMsgRepetido = ""   // Anti-duplicado para el repetidor mesh

// ── INICIO ────────────────────────────────────────────────────
radio.setGroup(RADIO_GROUP)
radio.setTransmitPower(7)
basic.showString("P" + NUMERO_PUERTA)
basic.pause(1000)
basic.showIcon(IconNames.Yes)
basic.pause(600)
basic.clearScreen()

// ── BOTÓN A → Puerta abierta ──────────────────────────────────
input.onButtonPressed(Button.A, function () {
    if (!puertaAbierta) {
        puertaAbierta = true
        contadorAperturas += 1
        basic.showLeds(`
            # # # # .
            # . . . .
            # . . . .
            # . . . .
            # # # # .
            `)
    }
})

// ── BOTÓN B → Puerta cerrada ──────────────────────────────────
input.onButtonPressed(Button.B, function () {
    puertaAbierta = false
    music.stopAllSounds()

    datalogger.log(
        datalogger.createCV("puerta",     NUMERO_PUERTA),
        datalogger.createCV("estado",     0),
        datalogger.createCV("contador",   contadorAperturas),
        datalogger.createCV("tiempo_seg", tiempoAbierto)
    )

    // Cierre enviado 3 veces para tolerar pérdida de paquetes RF
    let mc = "" + NUMERO_PUERTA + ",0," + contadorAperturas + "," + tiempoAbierto + "," + TTL_INICIAL
    radio.sendString(mc)
    basic.pause(80)
    radio.sendString(mc)
    basic.pause(80)
    radio.sendString(mc)

    tiempoAbierto = 0

    basic.showLeds(`
        . # # # #
        . # . . #
        . # . # #
        . # . . #
        . # # # #
        `)
    basic.pause(800)
    basic.showIcon(IconNames.Yes)
    basic.pause(500)
    basic.clearScreen()
})

// ── FIBRA 1: TEMPORIZADOR (solo incremento + radio, sin display) ──
// Callback liviano: dispara cada ~1000 ms reales.
// NO tiene display ni sonido → el intervalo es preciso.
loops.everyInterval(1000, function () {
    if (puertaAbierta) {
        tiempoAbierto += 1

        // Enviar con TTL para el sistema mesh repetidor
        radio.sendString(
            "" + NUMERO_PUERTA + ",1," + contadorAperturas + "," + tiempoAbierto + "," + TTL_INICIAL
        )

        if (tiempoAbierto >= SEGUNDOS_ALERTA) {
            datalogger.log(
                datalogger.createCV("puerta",     NUMERO_PUERTA),
                datalogger.createCV("estado",     1),
                datalogger.createCV("contador",   contadorAperturas),
                datalogger.createCV("tiempo_seg", tiempoAbierto)
            )
        }
    }
})

// ── FIBRA 2: DISPLAY (ciclo ≈ 1 segundo) ─────────────────────
// Los dígitos 0-9 son INSTANTÁNEOS en la matriz 5×5 (sin scroll).
// Mostramos decenas y unidades por separado → ciclo total ≈ 950ms.
// Así el display actualiza SEGUNDO A SEGUNDO en lugar de saltar de 5 en 5.
//
// Lo que ve el usuario para "13 segundos":
//   [😢 150ms] → [1 → 300ms] → [3 → 300ms] → repite
//   Leer: primer dígito = decenas, segundo dígito = unidades → "13"
basic.forever(function () {
    if (puertaAbierta) {

        if (tiempoAbierto >= SEGUNDOS_ALERTA) {
            // ── Modo alerta: ícono + decenas + unidades ────────
            basic.showIcon(IconNames.Sad)   // Instantáneo
            basic.pause(150)

            if (puertaAbierta) {
                // Decena: Math.floor(13/10) = 1  → muestra "1" (instantáneo)
                basic.showNumber(Math.floor(tiempoAbierto / 10))
                basic.pause(300)
            }

            if (puertaAbierta) {
                // Unidad: 13 % 10 = 3  → muestra "3" (instantáneo)
                basic.showNumber(tiempoAbierto % 10)
                basic.pause(300)
            }
            // Ciclo total: ~150 + 100 + 300 + 100 + 300 = ~950ms ✓

        } else if (tiempoAbierto > 0) {
            // ── Antes del umbral: 1-9, un dígito, instantáneo ──
            basic.showNumber(tiempoAbierto)
            basic.pause(600)

        } else {
            // ── Recién abierta, esperando primer tick ──────────
            basic.showLeds(`
                # # # # .
                # . . . .
                # . . . .
                # . . . .
                # # # # .
                `)
            basic.pause(200)
        }

    } else {
        basic.pause(50)  // Ceder el hilo sin tocar la pantalla
    }
})

// ── FIBRA 3: SONIDO (independiente del display) ───────────────
// Fibra separada para que el sonido no bloquee la actualización
// del display. El patrón de alarma suena ~una vez por segundo.
basic.forever(function () {
    if (puertaAbierta && tiempoAbierto >= SEGUNDOS_ALERTA) {
        music.playTone(880, 100)    // La5
        basic.pause(20)
        music.playTone(1047, 100)   // Do6
        basic.pause(20)
        music.playTone(1319, 100)   // Mi6
        basic.pause(600)            // Pausa antes de repetir (~820ms ciclo total)
    } else {
        music.stopAllSounds()
        basic.pause(100)
    }
})

// ── MESH REPETIDOR ────────────────────────────────────────────
// Reenvía señales de otros emisores con TTL decrementado.
// Reglas anti-broadcast-storm:
//   1. No reenviar mensajes propios (mismo NUMERO_PUERTA)
//   2. No reenviar si TTL = 0
//   3. No reenviar el mismo mensaje dos veces seguidas
//   4. Escalonar el reenvío (NUMERO_PUERTA × 15ms) para evitar colisiones
radio.onReceivedString(function (msgExt) {
    let p = msgExt.split(",")

    if (p.length >= 5) {
        let puertaExt = parseInt(p[0])
        let ttlExt    = parseInt(p[4])

        if (puertaExt != NUMERO_PUERTA && ttlExt > 0 && msgExt != ultimoMsgRepetido) {
            ultimoMsgRepetido = msgExt
            basic.pause(NUMERO_PUERTA * 15)
            radio.sendString(
                p[0] + "," + p[1] + "," + p[2] + "," + p[3] + "," + (ttlExt - 1)
            )
        }
    }
})
