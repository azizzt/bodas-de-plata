# Invitación digital · Bodas de Plata de Eloísa y José Luis

Invitación web Mobile-First + sobre en PDF + registro de asistencia (RSVP) en Google Sheets.
**Costo: $0 MXN.** Sin servidores ni bases de datos de pago.

```
Invitacion/
├── index.html              ← Página de la invitación
├── css/styles.css          ← Estilos (paleta, tipografía, animaciones)
├── js/config.js            ← ⚙️ ÚNICO archivo que necesitas editar (URL del script, fecha, WhatsApp)
├── js/main.js              ← Cuenta regresiva, animaciones, formulario RSVP
├── assets/
│   ├── og-image.jpg        ← Imagen de vista previa al compartir por WhatsApp (1200×630)
│   └── favicon.svg
├── apps-script/Code.gs     ← Backend gratuito (Google Apps Script)
├── tools/preparar-invitados.py ← Asigna códigos y crea privado/ a partir del Excel
├── privado/                ← 🔒 Lista, códigos, sobres individuales y hoja de envío (NO se sube)
├── sobre/
│   ├── sobre.html          ← Plantilla del sobre (108×192 mm, vertical para celular)
│   ├── generar-pdf.ps1     ← Exporta el sobre general a PDF
│   ├── generar-sobres.ps1  ← Genera un sobre personalizado por invitado
│   └── Sobre-Bodas-de-Plata.pdf  ← PDF de muestra (enlace provisional)
└── tools/og-image.html     ← Plantilla de la imagen de vista previa
```

## Cómo funciona

```
Invitado (WhatsApp) ──► Sobre PDF ──"Abrir invitación"──► Página web (GitHub Pages / Netlify)
                                                              │  POST del formulario
                                                              ▼
                                               Google Apps Script (Web App) ──► Google Sheets
```

Para 10–20 usuarios simultáneos y ~300 visitas al mes, todas las capas gratuitas sobran:
GitHub Pages/Netlify sirven archivos estáticos sin límite práctico para este tráfico, y
Apps Script permite miles de ejecuciones diarias (cada confirmación es una sola).

---

## Paso 1 · Backend: Google Sheets + Apps Script (≈10 min)

1. Entra a <https://sheets.new> con tu cuenta de Google. Nombra la hoja, por ejemplo
   **"RSVP Bodas de Plata"**.
2. Menú **Extensiones → Apps Script**.
3. Borra el contenido de `Código.gs` y pega **todo** el archivo `apps-script/Code.gs`. Guarda (💾).
4. En la barra superior elige la función **`setup`** y pulsa **▶ Ejecutar**.
   - Google pedirá permisos: **Revisar permisos → tu cuenta → Configuración avanzada →
     Ir a (nombre del proyecto) → Permitir**. Es tu propio script; el aviso es normal.
   - Se crean las hojas **Confirmaciones** (con encabezados) y **Resumen** (totales automáticos).
5. Pulsa **Implementar → Nueva implementación**.
   - ⚙️ Tipo: **Aplicación web**
   - Descripción: `RSVP v1`
   - Ejecutar como: **Yo**
   - Quién tiene acceso: **Cualquier usuario** (o "Cualquier persona"; es necesario para que los invitados
     puedan enviar sin iniciar sesión. Solo podrán *agregar* registros, no ver la hoja).
6. Pulsa **Implementar** y copia la **URL de la aplicación web** (termina en `/exec`).
7. Ábrela en el navegador: debe mostrar `{"ok":true,"service":"RSVP Bodas de Plata","status":"activo"}`.
8. Pega la URL en `js/config.js`:

   ```js
   SCRIPT_URL: "https://script.google.com/macros/s/AKfycb.../exec",
   ```

> **Si cambias el código del script después:** Implementar → **Administrar implementaciones** →
> ✏️ Editar → Versión: **Nueva versión** → Implementar. Así la URL **no cambia**.
> (Si haces "Nueva implementación" obtendrás otra URL y tendrías que actualizar `config.js`.)

**Qué se guarda en cada fila:** Fecha/Hora de registro · Nombre de la familia · Número de asistentes ·
Mensaje para los novios · (ID y Dispositivo en columnas ocultas, para evitar duplicados).

**Protecciones incluidas:** validación de datos (1–10 asistentes), bloqueo para envíos simultáneos,
descarte de envíos duplicados, campo trampa anti-bots y protección contra inyección de fórmulas.

---

## Paso 2 · Publicar la página gratis

### Opción A — GitHub Pages (recomendada)

1. Crea una cuenta en <https://github.com> y un repositorio **público** llamado, por ejemplo,
   `bodas-de-plata`.
2. **Add file → Upload files** y arrastra el contenido de esta carpeta
   (`index.html`, `css/`, `js/`, `assets/`; `sobre/`, `tools/` y `apps-script/` son opcionales). Commit.
3. **Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `main` / `(root)` → Save.**
4. En 1–2 minutos tu invitación estará en: `https://TU-USUARIO.github.io/bodas-de-plata/`

### Opción B — Netlify Drop (sin cuenta de GitHub, 1 minuto)

1. Entra a <https://app.netlify.com/drop> y arrastra la carpeta completa del proyecto.
2. Crea una cuenta gratuita para que el sitio no expire y, en **Site configuration → Change site name**,
   ponle un nombre bonito: `https://bodas-plata-eloisa-joseluis.netlify.app`.

### Opción C — Vercel

<https://vercel.com/new> → importa el repositorio de GitHub → Framework: **Other** → Deploy.

---

## Paso 3 · Vista previa bonita en WhatsApp

WhatsApp necesita URLs **absolutas**. En `index.html` reemplaza las 2 apariciones de `https://TU-SITIO/`
por tu dirección real:

```html
<meta property="og:url"   content="https://TU-USUARIO.github.io/bodas-de-plata/" />
<meta property="og:image" content="https://TU-USUARIO.github.io/bodas-de-plata/assets/og-image.jpg" />
```

> WhatsApp guarda en caché la vista previa. Haz este cambio **antes** de compartir el enlace por primera vez.

---

## Paso 4 · Generar el sobre PDF con tu enlace definitivo

**Automático** (Windows, con Chrome o Edge instalado), desde la carpeta del proyecto:

```powershell
powershell -ExecutionPolicy Bypass -File sobre\generar-pdf.ps1 -Url "https://TU-USUARIO.github.io/bodas-de-plata/"
```

Se crea `sobre/Sobre-Bodas-de-Plata.pdf`; el sobre y el botón **"Abrir invitación"** son enlaces clicables.

**Manual:** abre `sobre/sobre.html?url=https://tu-sitio/` en Chrome → `Ctrl + P` → Guardar como PDF →
Márgenes: **Ninguno** → activa **Gráficos de fondo** → desactiva **Encabezados y pies de página**.

Envía el PDF por WhatsApp. Recomendación: en el mismo mensaje pega también el enlace en texto,
porque algunos visores de PDF en Android no abren enlaces directamente.

---

## Paso 5 · Invitaciones personalizadas (un sobre y un enlace por invitado)

Cada invitado recibe **su propio sobre PDF** con su nombre y número de pases. El botón abre **su
enlace personal** (`…/bodas-de-plata/?i=CODIGO`), donde:

- La portada dice *"Con cariño para …"* y aparece su **pase personal** con los lugares reservados.
- El formulario ya trae su nombre; elige **"Sí, ahí estaremos"** o **"No podremos asistir"** y el número
  de personas, que **no puede superar sus pases** (también lo valida el servidor).
- Si vuelve a abrir el enlace, ve su respuesta y puede **modificarla** (se actualiza su misma fila).
- El **enlace general** (sin código, `…/bodas-de-plata/`) sigue funcionando **igual que la invitación
  original** y de forma independiente: cualquiera escribe el nombre de su familia y el número de personas
  (máximo 10, `MAX_GUESTS`). Se guarda en la pestaña **Invitación general**. Úsalo con el sobre general
  (`sobre/Sobre-Bodas-de-Plata.pdf`) para quien no esté en la lista.

> 🔒 La lista de invitados vive en la carpeta `privado/` y en tu Google Sheet. **No se sube a GitHub**
> (el repositorio es público). La página solo consulta los datos del código que se abrió.

### 5.1 Preparar la lista (en tu computadora)

```powershell
python tools\preparar-invitados.py "C:\Users\luis2\Downloads\Invitados.xlsx"
```

El Excel necesita las columnas **Invitado** y **Pases** (opcional: **Teléfono**). Se crea `privado/` con:

| Archivo | Para qué |
|---|---|
| `invitados.csv` | Lista maestra con el **código personal** de cada invitado. Si corres el script otra vez (por ejemplo, agregaste invitados), **los códigos existentes se conservan**. |
| `Invitados-para-Google-Sheets.xlsx` | Para importar en Google Sheets (paso 5.2). |
| `envio.html` | **Hoja de envío**: ábrela con doble clic. Un botón de WhatsApp por invitado con el mensaje y su enlace ya escritos, botón para abrir su PDF y casilla de "Enviado". |

Los renglones con **0 pases** o sin número **se omiten** (se consideran no invitados): no reciben código,
sobre ni fila en la hoja. Si en la hoja de Google le pones 0 pases a alguien, su enlace muestra
"Tu invitación está en preparación".

### 5.2 Cargar la lista en Google Sheets y actualizar el script

1. Abre tu hoja de cálculo de RSVP → **Archivo → Importar → Subir** →
   `privado/Invitados-para-Google-Sheets.xlsx` → **Insertar hojas nuevas** → Importar datos.
   Se crea la pestaña **Invitados**.
2. **Extensiones → Apps Script** → reemplaza todo el código por el nuevo `apps-script/Code.gs` → Guardar.
3. Elige la función **`setup`** → ▶ **Ejecutar**. (Formatea la hoja, colorea las respuestas y rehace el **Resumen**.)
4. **Implementar → Administrar implementaciones → ✏️ Editar → Versión: Nueva versión → Implementar.**
   La URL `/exec` **no cambia**, así que no hay que tocar `js/config.js`.
5. Prueba: abre `TU_URL/exec?i=` + un código de `invitados.csv`. Debe responder con el nombre y los pases.

**Hoja "Invitados"** (las 4 últimas columnas las llena el sistema):

| Código | Invitado | Pases | Teléfono | Enlace | Respuesta | Asistentes confirmados | Mensaje | Fecha de respuesta |
|---|---|---|---|---|---|---|---|---|

Puedes **cambiar nombres o pases directamente en la hoja**: la invitación web lo refleja al instante
(solo regenera el PDF de esa persona si cambió su nombre o sus pases). Para **agregar** invitados,
agrégalos al Excel original, repite 5.1 y 5.3, y copia sus filas nuevas a la hoja **Invitados**.

La hoja **Confirmaciones** queda como historial de cada envío personal (incluye cambios de respuesta).
La hoja **Invitación general** guarda los registros del enlace general (se crea sola con `setup`).

### 5.3 Generar los sobres PDF

```powershell
powershell -ExecutionPolicy Bypass -File sobre\generar-sobres.ps1
```

Crea `privado/sobres/NN - Nombre.pdf` (≈90 KB cada uno, ~1 segundo por sobre). Para regenerar solo uno:

```powershell
powershell -ExecutionPolicy Bypass -File sobre\generar-sobres.ps1 -Solo "Pérez"
```

### 5.4 Enviar

Abre `privado/envio.html`, pulsa **WhatsApp** en cada invitado (se abre el chat con el mensaje y su
enlace), adjunta su PDF (**Abrir PDF** te muestra cuál) y marca **Enviado**. Puedes editar el texto del
mensaje desde la misma página.

## Paso 6 · Probar antes de enviar

1. Abre en tu celular el enlace personal de un invitado de confianza, responde, y verifica que su fila
   en **Invitados** muestre la respuesta y que **Resumen** se actualice.
2. Prueba "Modificar mi respuesta" y luego borra los datos de prueba de las columnas Respuesta,
   Asistentes confirmados, Mensaje y Fecha de respuesta (y la fila de **Confirmaciones**).

> Mientras `SCRIPT_URL` esté vacío, la página funciona en **modo demo** con un invitado de ejemplo.

## Consultar las confirmaciones

- Pestaña **Invitados**: quién respondió y cuántos van (verde = asistirá, rojo = no asistirá).
- Pestaña **Invitación general**: registros del enlace general (familia, personas, mensaje).
- Pestaña **Resumen**: invitaciones, pases asignados, respondieron, sin respuesta y **personas confirmadas**
  (personales), los registros de la invitación general y el **total de personas confirmadas**.
- Tip: con la app de **Google Sheets** en tu celular puedes activar notificaciones de cambios.

---

## Identidad visual

| Rol | Hex | Uso |
|---|---|---|
| Azul marino profundo | `#0B1A33` | Fondo principal |
| Azul marino medio | `#1B3560` | Degradados, tarjetas |
| Blanco marfil | `#FAF6EE` | Fondos claros, texto sobre azul |
| Marfil tostado | `#F1E9D8` | Detalles, botones del selector |
| Dorado champán | `#D4B57A` | Acentos y botones sobre azul (contraste 8.8:1) |
| Champán claro | `#EAD9B0` | Nombres y brillos |
| Dorado profundo | `#8C6A33` | Texto dorado sobre marfil (contraste 4.6:1, AA) |
| Plata | `#C5CAD3` | Anillo y confeti de plata |

**Tipografías (Google Fonts):** *Great Vibes* (caligráfica, nombres) · *Cormorant Garamond*
(serif, títulos y frases) · *Montserrat* (sans-serif, detalles, direcciones y formulario).

## Personalización rápida

| Qué | Dónde |
|---|---|
| URL del script, fecha, WhatsApp | `js/config.js` |
| Fecha límite para confirmar ("antes del 15 de diciembre") | `index.html`, sección RSVP |
| Hora de la recepción ("Al concluir la misa") | `index.html`, sección Itinerario |
| Nombres y pases de cada invitado | Hoja **Invitados** en Google Sheets (y regenerar su sobre) |
| Texto del mensaje de WhatsApp | En `privado/envio.html` ("Editar el mensaje de WhatsApp") |
| Colores | variables `:root` al inicio de `css/styles.css` |

Para ver la página en tu computadora sin publicarla: `python -m http.server 8080` dentro de la carpeta
y abre <http://localhost:8080>.
