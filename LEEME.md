# Mi Tienda: app de ventas e inventario para tienda de ropa

App web instalable (PWA) para iPhone. Se instala desde Safari con su propio ícono, funciona sin internet y guarda todo en el teléfono.

## Qué hace

- **Inicio:** ventas del día y del mes, ganancia, prendas en tienda, alertas de prendas sin vender y nuevos ingresos.
- **Inventario:** búsqueda, filtros (nuevas, sin vender, en oferta, vendidas), foto, talla, costo, precio y oferta.
- **Ofertas:** descuento por % o precio exacto, por prenda o a muchas a la vez, con redondeo.
- **Vender:** escaneas la etiqueta con la cámara, escribes el código o buscas por nombre. Puedes cambiar el precio en el momento, elegir el medio de pago, anular ventas y registrar devoluciones.
- **Fardos:** calculadora del costo total (fardo + envío + otros gastos), costo por prenda (descontando las dañadas), ganancia según los precios que pongas (puedes separar "primera" y "segunda"), punto de equilibrio y precios sugeridos. Después muestra cuánto has recuperado en la realidad.
- **Códigos:** se generan solos (P00001, P00002…). También puedes escribir tus propios códigos o escanear el código de fábrica de la prenda.
- **Etiquetas:** con código de barras o solo con el código en texto grande, en 50×30, 40×25 o 60×40 mm, o en hoja A4/Carta. Se imprimen por AirPrint o se guardan como imagen para impresoras de etiquetas Bluetooth.
- **Respaldo:** exportar e importar una copia de seguridad.
- **Reportes:** por mes o por año, comparados con el período anterior. Incluyen:
  - ventas y ganancia día a día o mes a mes;
  - ventas por tipo de prenda, tallas y días de la semana;
  - medios de pago;
  - estado del inventario según los días que lleva cada prenda;
  - inversión recuperada de cada fardo;
  - las prendas que se vendieron más rápido.
- **Apariencia:** 5 colores de tema y modo claro, oscuro o automático (en ⚙️ Ajustes).

## Archivos

| Archivo | Para qué |
|---|---|
| `index.html`, `styles.css`, `app.js` | La app |
| `barcode.js` | Generador de códigos de barras (Code 128) |
| `charts.js`, `reports.js` | Gráficos y reportes |
| `sw.js`, `manifest.json`, `icons/` | Hacen que se pueda instalar y funcione sin internet |
| `vendor/zxing.min.js` | Lector de códigos con la cámara (librería ZXing, licencia MIT) |

## Cómo ponerla en el iPhone

El iPhone necesita abrir la app desde una dirección **https://**. Basta con subir esta carpeta una sola vez a un hosting gratuito:

**Opción A: Netlify (la más fácil)**
1. Entra a https://app.netlify.com/drop y crea una cuenta gratis.
2. Arrastra esta carpeta completa a la página.
3. Te dará una dirección como `https://nombre-raro.netlify.app` (puedes cambiar el nombre).

**Opción B: GitHub Pages**
Sube la carpeta a un repositorio y activa *Settings → Pages*.

**Después, en el iPhone:**
1. Abre esa dirección en **Safari**.
2. Toca **Compartir** (cuadrado con flecha) y luego **Agregar a pantalla de inicio**.
3. Abre "Mi Tienda" desde el ícono. La primera vez que escanees, acepta el permiso de cámara.

## Importante

- Los datos viven **solo en ese iPhone**: no se suben a internet. Usa **Más → Exportar copia** cada semana y guarda el archivo en iCloud/Archivos o envíatelo por WhatsApp.
- Si cambias algo de la app, sube de nuevo la carpeta y sube en uno el número de `mi-tienda-v2` en `sw.js` (por ejemplo, a `mi-tienda-v3`). Los teléfonos tomarán la versión nueva la próxima vez que se abra la app. Tus datos no se pierden.
- Si borras la app del iPhone, también se borran sus datos. Exporta una copia antes.
