# Guion de presentación · Fast Up (≈ 10 minutos)

Historia: en la planta de Envases del Maule hay un compresor detenido hace 9 días esperando un repuesto. Durante la presentación, un operador detecta ruido en el ventilador **V-006**, lo reporta desde el código QR y el equipo de mantenimiento cierra el ciclo completo en vivo: aviso → orden → equipo de técnicos → repuesto aprobado y entregado → prueba → orden finalizada.

Este guion se ensaya automáticamente en `test/presentation.test.js`: si un cambio rompe algún paso, `npm test` falla.

Los códigos que aparecen en el guion (AV-0105, OT-0257, SR-0006) y los montos del paso 6 corresponden a datos recién reiniciados. Si ensayan sin reiniciar, los códigos avanzan: reinicien antes de presentar.

## Preparación (el día de la presentación)

1. **Datos frescos en la mañana** (las fechas de la demo se calculan desde ese momento; así C-003 muestra 9 días):

   ```powershell
   npm run demo -- --reset
   ```

   Con túnel: `npm run demo -- --reset --origin https://….trycloudflare.com`. Los datos anteriores no se borran: quedan en `data-previous-<fecha>`. Detalles de red local y túnel en [DEMO.md](DEMO.md).
2. **Etiquetas QR** impresas con la dirección de hoy (`npm run qr -- <dirección>`) y pegadas en las 5 máquinas. Escanear cada una antes de empezar.
3. **Sesiones abiertas** (una cuenta por navegador: Chrome, Edge o perfiles distintos; dos ventanas del mismo navegador comparten la sesión). Contraseña de todas: `FastUp-Demo-2026!`

| Quién | Dispositivo | Cuenta | Pantalla inicial |
| --- | --- | --- | --- |
| Integrante A | Notebook al proyector, navegador 1 | supervisor@fastup.local | Estado de planta |
| Integrante A | Notebook, navegador 2 | warehouse@fastup.local (Bodega) | Inventario |
| Integrante B | Teléfono 1 | operator@fastup.local (sin iniciar: entra desde el QR) | Cámara |
| Integrante C | Teléfono 2 | technician@fastup.local (Carlos Rojas) | Órdenes |

Sin túnel (solo red local), los teléfonos abren las páginas QR pero **no pueden iniciar sesión**: haz los pasos 3 y 5 del operador y del técnico en otro navegador del notebook (plan B de cada paso).

## Paso 1 · Estado de planta (1 min) · Integrante A

**Pantalla:** supervisor → *Estado de planta*.

**Decir:** "Esta es la vista que pidió jefatura: cada máquina en verde, ámbar o rojo, y abajo el ranking de las que llevan más tiempo detenidas. El compresor C-003 lleva 9 días parado esperando el sello mecánico REP-002." (RF08, historial y detenciones)

**Se ve:** contadores 3 detenidas · 4 en atención · 33 operativas; C-003 primero en el ranking con ≈ 9 d y OT-0247 *En espera de repuesto*. V-006 en verde.

**Plan B:** si no carga, *Inicio* → tarjeta *Equipos detenidos*.

## Paso 2 · Escanear el QR de C-003 (1 min) · Integrante B

**Acción:** escanear la etiqueta de C-003 con el teléfono 1.

**Decir:** "Cualquier persona en planta escanea la máquina y ve su estado sin iniciar sesión. No muestra nombres ni costos."

**Se ve:** *Equipo detenido*, "Detenida hace 9 d …", motivo *Fuga en sello*, OT-0247 con *En espera de repuesto*, *Alta*, *Vencida*.

**Plan B:** abrir `<dirección>/m/C-003` en el notebook.

## Paso 3 · El operador reporta una falla en V-006 (1,5 min) · Integrante B

**Acción:** escanear V-006 → **Reportar una falla** → iniciar sesión con *Operador* → el formulario ya trae *V-006 · Ventilador*. Condición *Operando con anomalía*; descripción "Ruido metálico y vibración en el ventilador de extracción" → **Enviar aviso**.

**Decir:** "El aviso queda registrado con usuario y hora; si no hubiera señal se guarda cifrado en el teléfono y se envía al reconectar." (RF03)

**Se ve:** *Registro guardado* y el aviso nuevo (AV-0105) *Por revisar*. En el proyector (Integrante A vuelve a abrir *Estado de planta*): V-006 pasa a **ámbar** por "1 aviso por revisar" y *En atención* sube a 5.

**Plan B:** sin túnel, hacerlo en otro navegador del notebook: `/?report=fan` → *Operador*.

## Paso 4 · Supervisor: aviso → orden → equipo (2 min) · Integrante A

**Acción:**
1. *Avisos de falla* → aviso de V-006 → **Revisar** → *Aceptar y crear orden*; título "Ruido metálico en ventilador V-006"; prioridad automática → **Guardar**.
2. *Órdenes de trabajo* → OT-0257 (V-006, *Registrada*) → **Asignar** → bajar en la lista (se ordena por menor carga; Carlos y Ana están al final) → marcar primero *Carlos Rojas* (queda como *Responsable*) y luego *Ana Soto* → motivo "Rodamiento: Carlos lidera, Ana apoya" → **Asignar**.

**Decir:** "El supervisor ve la carga y disponibilidad de cada técnico, arma el equipo y define un responsable principal; queda historial de cada reasignación." (RF03, RF04)

**Se ve:** orden *Asignada*; *Responsables: Carlos Rojas (responsable principal), Ana Soto*; V-006 vuelve a **verde** en Estado de planta. El teléfono de Carlos recibe *Trabajo asignado*.

**Plan B:** si la asignación falla, mostrar OT-0249 → *Historial* (reasignación ya registrada).

## Paso 5 · Técnico en terreno + repuesto aprobado (2,5 min) · Integrantes C y A

**Acción (teléfono 2, Carlos):**
1. *Órdenes* → OT-0257 → **Iniciar** → (*Nuevo estado: En proceso*) **Guardar**.
2. Abrir OT-0257 otra vez → **Registrar intervención**: diagnóstico "Rodamiento lado polea con juego", actividad "Desmontaje de polea y medición de juego", código de falla *MEC-RODAMIENTO*, horas 0,75, inicio hace 1 h y término hace 15 min → **Guardar**.
3. Abrir OT-0257 → pestaña **Repuestos** → **Solicitar repuesto** → *REP-001 · Rodamiento 6205*, cantidad 1, "Rodamiento lado polea" → **Enviar solicitud**.

**Acción (notebook, supervisor):** *Solicitudes de repuesto* (el menú muestra pendientes) → la nueva solicitud → **Aprobar** (el diálogo dice que reservará 1 un para la orden) → **Aprobar**.

**Decir:** "El técnico pide el repuesto desde la orden; el supervisor aprueba y el stock queda reservado para esa orden. Si no hubiera stock, se aprueba como *por comprar* y bodega recibe el aviso, como pasó con el compresor." (RF05, RF06)

**Se ve:** SR-0006 *Aprobada*; Carlos recibe *Solicitud aprobada*; en el navegador de Bodega, *Alertas* → *Preparar repuesto · SR-0006 · OT-0257*; en *Inventario*, REP-001 muestra 1 reservado.

**Plan B:** aprobar SR-0005 (B-014, ya pendiente en los datos de demo).

## Paso 6 · Entrega, prueba y cierre (2 min) · Integrantes A y C

**Acción:**
1. Bodega: *Inventario* → REP-001 → **Movimiento** → *Entrega a orden*, orden OT-0257, cantidad 1, referencia "Entrega para OT-0257 (SR-0006)" → **Guardar**. El stock baja de 12 a 11 y la reserva queda en 0.
2. Carlos: abrir OT-0257 → **Cambiar estado** → *En prueba* → **Guardar**; abrir otra vez → **Registrar prueba** → marcar *Prueba satisfactoria*, "Sin ruido ni vibración a velocidad nominal" → **Guardar**; abrir otra vez → **Cambiar estado** → *Finalizada* → **Guardar**.
3. Supervisor: *Solicitudes de repuesto* → *Todas* (SR-0006 aparece *Entregada*) → *Reportes* → *Activo: V-006* → **Aplicar**: *Finalizadas: 1 · A tiempo: 1*, 0,75 h de trabajo, mano de obra $13.500 y repuestos $18.500.

**Decir:** "La orden no se puede cerrar sin diagnóstico, actividad y una prueba satisfactoria. El repuesto entregado descuenta stock con su costo histórico y todo queda en los reportes." (RF06, RF10, RF11)

**Opcional (30 s):** activar modo avión en el teléfono del técnico, registrar algo, mostrar *Sincronización* con el pendiente, desactivar modo avión y ver que se envía una sola vez.

**Plan B:** si el cierre se bloquea, leer el mensaje en pantalla: indica qué falta (normalmente la prueba).

## Si algo sale mal

- **Página QR no abre en el teléfono:** confirmar misma red Wi-Fi (o usar el hotspot del teléfono); abrir la URL impresa en la etiqueta a mano.
- **"Sesión vencida" o datos raros:** cerrar sesión y volver a entrar; los cambios pendientes quedan guardados.
- **Se hizo un paso dos veces:** seguir adelante; el historial lo muestra y no rompe la demo.
- **Reiniciar todo:** detener el servidor (Ctrl+C) y `npm run demo -- --reset` (≈ 30 s).
