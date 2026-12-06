# Ferretería El Tengre

Gestión local de inventario, ventas, compras y caja. Python 3 y SQLite, sin dependencias externas. Los documentos impresos son **comprobantes internos**, no comprobantes tributarios.

## Arranque

```bash
cd ~/Música/proyectos/el-tengre-y-sus-tornillos
python3 server.py
```

Abre http://127.0.0.1:8000. En el primer acceso crea tu usuario y una contraseña de al menos 12 caracteres. No hay contraseña predeterminada. Si el puerto está ocupado: `python3 server.py --port 8001`.

No uses `python3 -m http.server` ni abras index.html directamente: ahora se necesita el servidor de la aplicación. No funciona como sitio estático en GitHub Pages.

## Primer uso

1. En Cajón de Copias configura nombre, dirección, RUC y teléfono del negocio.
2. Registra productos reales en La Bodega, o importa el CSV de la plantilla.
3. Registra proveedores y sus datos de contacto.
4. En Compras registra el documento, varias líneas, cantidades en unidad base, costos finales y flete. Esto crea una deuda pero aún no aumenta existencias.
5. Usa Recibir para ingresar mercadería de forma parcial o completa. Conserva referencia de cada recepción.
6. Usa Abonar para registrar pagos al proveedor. El saldo no puede ser negativo. Los pagos de efectivo requieren caja abierta.
7. Abre caja con el fondo inicial. Registra ventas con efectivo y/o Yape, Plin, tarjeta o transferencia. Para fiar, selecciona un cliente guardado y vencimiento.
8. Al cerrar cuenta el efectivo; se guarda el esperado, el contado y la diferencia. Puedes abrir otro turno.

## Funciones

- Catálogo con SKU, marca, medida/material, código de barras, ubicación y stock mínimo.
- Unidades base y dos presentaciones con equivalencias y precios independientes (precio 0 en presentación utiliza el precio base por factor).
- Kardex y costo promedio ponderado. La unidad base no se puede cambiar después de tener movimientos.
- Proveedores, compras con múltiples líneas, costos y gastos distribuidos por valor, recepciones parciales y cuentas por pagar.
- Clientes, fiados con vencimiento y abonos.
- Caja por turnos, fondo, ingresos, gastos/retiros, movimientos automáticos de efectivo, cierre y diferencias.
- Ventas con pagos mixtos y vuelto. El pago digital no entra al cajón de efectivo.
- Devoluciones parciales o totales con motivo. Primero reducen deuda pendiente; el excedente se reembolsa. Conservan venta e historial. Una devolución completa representa la reversión interna de la venta; no genera una nota de crédito tributaria.
- Cotizaciones imprimibles desde el carrito, reservas y conversión a venta. Las reservas se liberan al cancelar o vender; el vencimiento se muestra pero no las libera automáticamente.
- Entregas parciales y pendientes: el stock se descuenta al vender, la entrega es seguimiento logístico.
- Reportes de ventas netas, margen bruto referencial, cuentas por cobrar/pagar e inventario. Los gráficos originales de ventas muestran importes brutos.
- Datos del negocio configurables para el comprobante interno.
- Cuentas con contraseña, sesiones de 8 horas, roles de administración completa y consulta. Se conservan además Vendedor / Caja, Especialista y Supervisor, con restricciones por módulo verificadas en el servidor. Consulta README_CAMBIOS.md para la matriz de permisos.

## Datos, migración y respaldos

Los datos se guardan en `data/tengre.sqlite3`, fuera del navegador. Las escrituras son transaccionales; una revisión impide sobrescribir cambios de otra ventana. Si aparece un conflicto, recarga y vuelve a introducir la operación con los datos actualizados.

La instalación nueva comienza vacía. La base de pruebas NO se incluye. Para migrar la demo anterior, descarga su JSON desde el navegador/perfil donde se usaba y restáuralo en Cajón de Copias. No se borra su localStorage. La restauración reemplaza todos los registros del negocio y debe usarse con una copia revisada; los usuarios y contraseñas no forman parte del JSON.

Descarga regularmente una copia JSON y guárdala fuera del equipo. El servidor conserva las últimas 100 versiones previas dentro de SQLite, pero esto no sustituye un respaldo externo ni proporciona recuperación ante pérdida del disco. Para copiar la base completa, detén el servidor y copia la carpeta `data` (incluye usuarios). No publiques esa carpeta.

## Alcance actual

- Diseñado para uso local en un equipo; escucha exclusivamente en 127.0.0.1. No exponer a Internet sin otro diseño de despliegue y seguridad.
- Una caja abierta a la vez; varios usuarios pueden iniciar sesión en el mismo equipo, pero las modificaciones concurrentes pueden requerir recargar. No es un sistema de múltiples sucursales o cajas simultáneas.
- No hay integración SUNAT/OSE, firma, XML, CDR ni notas tributarias. Requiere definir e integrar un proveedor de emisión y credenciales reales.
- Los costos de compra se ingresan como costos finales. No desglosa impuestos recuperables ni realiza contabilidad fiscal.
- No hay integración bancaria ni verificación automática de Yape/Plin; el operador confirma los cobros.
- No incluye devolución al proveedor, órdenes de compra previas, series/lotes, listas mayoristas por cliente ni recuperación de contraseña desde la interfaz.
- El servidor autentica y controla revisiones; las reglas de negocio están principalmente en el cliente. Está pensado para responsables de confianza, no para acceso de terceros no confiables.

## Verificación

```bash
node --check app.js
node --check business.js
node test_business.js
python3 test_server.py
```

Las pruebas de negocio cubren compra, recepción parcial y exceso, abonos, ventas mixtas con crédito, devoluciones parciales/completas y cierre. Las pruebas HTTP verifican autenticación, conflicto de revisión, historial, rol de consulta y bloqueo de acceso a la base de datos por URL.

## Cierre diario / nocturno y cambios

El cierre por turno sigue disponible en Cuadre de Caja. El módulo Cierre diario / nocturno consolida los turnos, ventas, devoluciones y cobros. Requiere cerrar los turnos abiertos y bloquea operaciones del día. Supervisor y Administrador pueden reabrir con motivo; el cierre original se conserva.

Consulta [README_CAMBIOS.md](README_CAMBIOS.md) para el registro de cambios, los roles y el catálogo de prueba.

## Instalar la demo completa de GitHub

En una instalación nueva:

```bash
git clone --branch verision2 git@github.com:mmcklein/el-tengre-y-sus-tornillos.git
cd el-tengre-y-sus-tornillos
python3 setup_demo.py
python3 server.py
```

`demo-data.json` incluye los registros de ejemplo. `setup_demo.py` crea las cinco cuentas públicas visibles en el login y carga esos datos sin sobrescribir una instalación con registros. La base SQLite y las sesiones locales no se publican: se genera una base nueva. La aplicación requiere Python; no es únicamente HTML estático.
