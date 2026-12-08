# Registro de cambios — Ferretería El Tengre

Este segundo README complementa README.md. Registrar aquí las siguientes modificaciones, su motivo y cómo se verificaron.

## Base original

Aplicación estática con productos ficticios, Kardex, ventas y comprobantes internos. Persistencia localStorage. Roles seleccionables de prueba: Vendedor / Caja, Especialista, Supervisor y Administrador. Los tres últimos compartían el permiso de aprobar el cierre diario. El envío SUNAT era una simulación.

## Ampliación de gestión local — diciembre de 2026

- Servidor Python y SQLite; sesiones con contraseña y control de revisiones para evitar sobrescrituras entre ventanas.
- Historial de versiones en SQLite y respaldo/restauración JSON. Los usuarios no se incluyen en el respaldo JSON.
- Proveedores y documentos de compra con varias líneas, costos, flete distribuido, recepciones parciales, abonos y saldos.
- Clientes, fiados, vencimientos y cobros posteriores.
- Apertura y cierre de turnos de caja, fondo inicial, ingresos, gastos/retiros y diferencias.
- Ventas con pagos mixtos: efectivo, Yape, Plin, tarjeta y transferencia. Registro manual de pagos.
- Devoluciones parciales/totales, actualización de existencias, reducción de deuda y reembolso.
- Cotizaciones, reservas, conversión a venta y entregas parciales.
- Catálogo con marca, medidas/material, código de barras, ubicación y dos precios por presentación.
- Reportes de margen bruto referencial y cuentas pendientes. Datos del negocio configurables.
- Pruebas automatizadas de negocio y servidor; revisión manual de proveedor, producto y compra en navegador.
- Cuentas de demostración visibles temporalmente en el inicio de sesión.

### Corrección solicitada: conservar cierre nocturno y roles

La primera ampliación había sustituido la pantalla del cierre diario por los turnos y reducido los roles a administración/consulta. Se corrige conservando ambos flujos y recuperando los roles originales con responsabilidades diferenciadas; no se elimina ninguno por su nombre.

### Cierre diario / nocturno

- Nuevo acceso independiente en el menú; Cuadre de Caja sigue mostrando los turnos.
- Consolidado diario de ventas brutas, devoluciones, ventas netas, movimientos de inventario, turnos cerrados, efectivo esperado/contado, diferencias y cobros por medio de pago.
- Especialista, Supervisor y Administrador pueden aprobar el cierre después de cerrar los turnos abiertos.
- Se guarda una instantánea del resumen, fecha, responsable y observaciones.
- Se bloquean operaciones del día en la interfaz y en el servidor; la fecha de negocio del servidor utiliza America/Lima.
- Supervisor o Administrador pueden reabrir con motivo. El cierre y resumen originales se conservan con la identificación de la reapertura.
- Al día siguiente se puede operar sin eliminar el cierre anterior. Se puede volver a cerrar después de una reapertura.
- No se envían documentos a SUNAT; el cierre operativo es independiente de la futura integración tributaria.

### Roles conservados

| Rol | Función |
|---|---|
| Vendedor / Caja | Ventas, clientes, cobros, cotizaciones, entregas y turnos de caja. No edita catálogo/costos, no devuelve ventas, no aprueba el cierre diario. |
| Especialista | Productos, inventario, proveedores, compras y recepción; revisión y aprobación del cierre diario. No realiza pagos al proveedor ni reaperturas. |
| Supervisor | Operación comercial, devoluciones, pagos a proveedores, revisión y reapertura del día. No crea usuarios ni modifica configuración del negocio. |
| Administrador | Administración completa, usuarios, configuración y reaperturas. |
| Solo consulta | Lectura; el servidor rechaza escrituras. |

Los permisos se revisan tanto en acciones nuevas de la interfaz como en el servidor por colecciones y cambios restringidos. No son un sistema de autorización por sucursal ni una auditoría inviolable. Algunas acciones visibles pueden responder con un mensaje de permiso insuficiente.

### Catálogo de prueba

Se agregan 12 productos usando códigos DEMO- y nombres terminados en [PRUEBA]: cemento, fierro, tornillos, cable, tubo PVC, pintura, clavos, lija, cinta aislante, brocha, llave francesa y disco de corte. Incluyen unidades, presentaciones, precios, costo, stock inicial y mínimo.

Cada stock inicial tiene un movimiento de apertura. La carga evita duplicar códigos DEMO- y conserva los productos existentes. No se agregan ventas, deudas ni compras ficticias a los registros actuales. Los valores son inventados: no representan existencias ni precios del negocio.

### Cuentas de prueba

Se mantienen admin_prueba y consulta_prueba. Se agregan caja_prueba, especialista_prueba y supervisor_prueba; sus credenciales están temporalmente visibles en el login para pruebas locales. No deben mantenerse expuestas al usar datos reales.

### Validación

- `node test_business.js`: compras, recepción parcial/exceso, caja, abonos, venta mixta/fiada, devolución, cierre por turno, cierre diario, bloqueo y reapertura autorizada.
- `python3 test_server.py`: autenticación, sesiones, revisión concurrente, consulta, protección de la base por URL; además permisos de cajero/especialista/supervisor y bloqueo del día cerrado.
- Comprobación de sintaxis de JavaScript y Python.

### Pendiente

SUNAT/OSE real, despliegue para varias computadoras, recuperación de contraseñas, permisos más detallados y validación exhaustiva del modelo de negocio en servidor. La aplicación sigue siendo local y la facturación impresa es interna.

## Publicación de la demo completa

Se agregan demo-data.json y setup_demo.py para reproducir los productos y las cinco cuentas de prueba desde GitHub. Se mantienen fuera de Git la base privada, las sesiones y los archivos de caché.

## 2026-12-08 · Navegación y formularios más claros

- Gestión del negocio reúne Clientes y fiados, Proveedores, Compras, Cotizaciones, Devoluciones, Entregas y Reportes en pestañas horizontales dentro del panel. Incluye navegación con flechas, Inicio/Fin y desplazamiento horizontal en pantallas pequeñas.
- Usuarios y permisos tiene acceso propio, lista de cuentas, explicación de roles y formulario con confirmación de contraseña y opción de mostrarla.
- Ventas distingue Al contado y Al fiado; muestra saldo pendiente y exige cliente registrado y fecha de pago para una deuda. Permite registrar un cliente desde la venta conservando sus productos.
- Clientes y proveedores validan documentos opcionales: DNI de 8 dígitos o RUC de 11. Celular peruano de 9 dígitos, empezando por 9, con prefijo opcional +51; se guarda normalizado. Se valida formato, no identidad ni existencia en RENIEC/SUNAT. El servidor también rechaza formatos incorrectos en contactos modificados.
- Se conservan los cinco roles y el cierre diario/nocturno.
- Verificado: pruebas JavaScript del negocio y tres pruebas Python; en navegador, alta de cliente desde venta, rechazo de +91, venta al fiado, formulario de usuarios y pestañas por teclado. Pruebas de navegador realizadas con base temporal, sin modificar los datos del negocio.

### Corrección de carga de la interfaz

Se versionan CSS y scripts y se desactiva su caché en el servidor local para evitar cargar el menú antiguo después de actualizar. Se verificó que la pestaña abierta conservaba el menú previo y que el servidor estaba detenido.
