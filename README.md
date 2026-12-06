# Ferretería El Tengre 🧰

Demo local para practicar el control de productos, inventario y ventas de una ferretería. La interfaz usa nombres de mostrador: **La Bodega**, **Sube y Baja**, **Caja del Tengre**, **Libreta de Bodega**, **Cuadre de Caja** y **Cajón de Copias**.

> **Solo es una demostración.** No usar para operaciones comerciales reales. No emite comprobantes tributarios ni se conecta con SUNAT. Incluye datos ficticios.

## Cómo abrir

Se necesita Python 3 para iniciar un servidor local. Desde esta carpeta ejecuta:

```bash
python3 -m http.server 8000
```

Abre <http://localhost:8000> en Firefox o Chrome. También puedes abrir `index.html` directamente, aunque el servidor local permite probar mejor el almacenamiento del navegador.

## Qué incluye

- Resumen de ventas del día y del mes con gráficas basadas en los registros guardados.
- Catálogo, presentaciones, unidades e importación de productos CSV.
- Registro de compras, entradas, ajustes y salidas en el Kardex.
- Ventas con búsqueda autocompletada por nombre o código, carrito, cliente, descuentos, pagos y vuelto.
- Comprobante interno imprimible en papel térmico de 80 mm o A4.
- Filtros, gráficas de ventas, exportación e impresión del Kardex.
- Revisión del cierre, bitácora, copia JSON y restauración local.

## Dónde guarda los datos

La demo guarda cambios en `localStorage` del navegador y perfil en uso. Los datos no se sincronizan entre personas, navegadores o computadoras. Usa **Cajón de Copias → Copia JSON completa** para guardar un respaldo.

## Límites

- Los productos iniciales son ficticios; agrega el catálogo correcto antes de una evaluación con datos del negocio.
- Los roles son perfiles de prueba, sin autenticación. No hay servidor ni base de datos central.
- La boleta es un formato interno de demostración, no un comprobante tributario.
- No se integra con SUNAT u OSE, no genera XML tributario ni recibe CDR. El botón de envío disponible solo registra una simulación local.
- No incluye compras completas, devoluciones ni notas de crédito.

## Estructura
aiai  u algo mas que se pueda jajas
pan
```text
el-tengre-y-sus-tornillos/
├── index.html
├── app.js
├── styles.css
└── README.md
```

## Publicación

La aplicación es estática y no requiere dependencias externas. Para publicarla con GitHub Pages, sube los archivos del proyecto a un repositorio y activa Pages desde la rama principal, usando la raíz como carpeta de publicación.
