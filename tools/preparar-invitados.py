"""
Prepara las invitaciones personalizadas a partir de la lista de invitados (Excel).

Uso:
    python tools/preparar-invitados.py "C:/ruta/Invitados.xlsx"

Lee la primera hoja (columnas "Invitado" y "Pases"; "Teléfono" opcional). Los invitados con
0 pases o sin número se omiten (no se invitan). Genera en
la carpeta privado/ (que NO se sube a GitHub):

  - invitados.csv                       Lista maestra con el código personal de cada invitado.
                                        Si vuelves a ejecutar el script, los códigos existentes
                                        se conservan (se buscan por nombre).
  - Invitados-para-Google-Sheets.xlsx   Para importar como hoja "Invitados" en Google Sheets.
  - envio.html                          Hoja de envío: un botón de WhatsApp por invitado.

Solo usa la biblioteca estándar de Python (no requiere instalar nada).
"""

import csv
import html
import json
import os
import re
import secrets
import sys
import unicodedata
import xml.etree.ElementTree as ET
import zipfile
from xml.sax.saxutils import escape

SITE_URL = "https://azizzt.github.io/bodas-de-plata/"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, "privado")
CSV_PATH = os.path.join(OUT_DIR, "invitados.csv")
# Alfabeto sin caracteres confusos (sin 0/O, 1/I/L)
ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
PARTICLES = {"de", "del", "la", "las", "los", "y", "e", "da", "van", "von"}

NS = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
M = "{%s}" % NS["m"]


# --------------------------------------------------------------------------- lectura
def read_xlsx(path):
    """Devuelve las filas (listas de texto) de la primera hoja de un .xlsx."""
    z = zipfile.ZipFile(path)
    shared = []
    if "xl/sharedStrings.xml" in z.namelist():
        for si in ET.fromstring(z.read("xl/sharedStrings.xml")).findall("m:si", NS):
            shared.append("".join(t.text or "" for t in si.iter(M + "t")))

    # Primera hoja según el orden del libro
    wb = ET.fromstring(z.read("xl/workbook.xml"))
    rels = ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))
    first = wb.find("m:sheets", NS)[0]
    rid = first.get("{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id")
    target = next(r.get("Target") for r in rels if r.get("Id") == rid)
    sheet_path = "xl/" + target.lstrip("/").replace("xl/", "", 1)

    rows = []
    for r in ET.fromstring(z.read(sheet_path)).iter(M + "row"):
        row = {}
        for c in r.findall("m:c", NS):
            col = re.match(r"[A-Z]+", c.get("r")).group(0)
            idx = 0
            for ch in col:
                idx = idx * 26 + (ord(ch) - 64)
            v = c.find("m:v", NS)
            t = c.get("t")
            if t == "s" and v is not None:
                val = shared[int(v.text)]
            elif t == "inlineStr":
                val = "".join(x.text or "" for x in c.iter(M + "t"))
            else:
                val = v.text if v is not None else ""
            row[idx - 1] = val
        if row:
            width = max(row) + 1
            rows.append([row.get(i, "") for i in range(width)])
    return rows


def norm(text):
    text = unicodedata.normalize("NFD", str(text or "")).encode("ascii", "ignore").decode()
    return re.sub(r"\s+", " ", text).strip().lower()


def clean_name(name):
    """Quita espacios sobrantes y pone mayúscula inicial a palabras escritas en minúscula."""
    words = re.sub(r"\s+", " ", str(name or "")).strip().split(" ")
    out = []
    for i, w in enumerate(words):
        if w and w[0].islower() and not (i > 0 and w.lower() in PARTICLES):
            w = w[0].upper() + w[1:]
        out.append(w)
    return " ".join(out)


def clean_phone(value):
    digits = re.sub(r"\D", "", str(value or ""))
    if len(digits) == 10:
        digits = "52" + digits  # México
    return digits


def to_int(value):
    try:
        return int(float(str(value).strip()))
    except (TypeError, ValueError):
        return 0


def safe_filename(text):
    return re.sub(r'[<>:"/\\|?*]', "", text).strip()


# --------------------------------------------------------------------------- escritura
def write_xlsx(path, sheet_name, rows):
    """Escribe un .xlsx mínimo (texto y números) sin dependencias externas."""
    def col_letter(i):
        s = ""
        i += 1
        while i:
            i, r = divmod(i - 1, 26)
            s = chr(65 + r) + s
        return s

    xml_rows = []
    for r_i, row in enumerate(rows, start=1):
        cells = []
        for c_i, val in enumerate(row):
            ref = f"{col_letter(c_i)}{r_i}"
            style = ' s="1"' if r_i == 1 else ""
            if isinstance(val, int):
                cells.append(f'<c r="{ref}"{style}><v>{val}</v></c>')
            elif val not in ("", None):
                cells.append(f'<c r="{ref}" t="inlineStr"{style}><is><t xml:space="preserve">{escape(str(val))}</t></is></c>')
        xml_rows.append(f'<row r="{r_i}">{"".join(cells)}</row>')

    widths = [10, 34, 8, 16, 52, 14, 22, 40, 20]
    cols = "".join(f'<col min="{i+1}" max="{i+1}" width="{w}" customWidth="1"/>' for i, w in enumerate(widths))
    sheet = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
        '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
        f'<cols>{cols}</cols><sheetData>{"".join(xml_rows)}</sheetData></worksheet>'
    )
    files = {
        "[Content_Types].xml": (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
            '<Default Extension="xml" ContentType="application/xml"/>'
            '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
            '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
            '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
            "</Types>"
        ),
        "_rels/.rels": (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
            "</Relationships>"
        ),
        "xl/workbook.xml": (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
            'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
            f'<sheets><sheet name="{escape(sheet_name)}" sheetId="1" r:id="rId1"/></sheets></workbook>'
        ),
        "xl/_rels/workbook.xml.rels": (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>'
            '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
            "</Relationships>"
        ),
        "xl/styles.xml": (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
            '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font>'
            '<font><b/><sz val="11"/><color rgb="FFFAF6EE"/><name val="Calibri"/></font></fonts>'
            '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'
            '<fill><patternFill patternType="solid"><fgColor rgb="FF0B1A33"/></patternFill></fill></fills>'
            '<borders count="1"><border/></borders>'
            '<cellStyleXfs count="1"><xf/></cellStyleXfs>'
            '<cellXfs count="2"><xf/><xf fontId="1" fillId="2" applyFont="1" applyFill="1"/></cellXfs>'
            "</styleSheet>"
        ),
        "xl/worksheets/sheet1.xml": sheet,
    }
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        for name, data in files.items():
            z.writestr(name, data)


def write_envio(path, guests):
    data = [
        {
            "n": g["Numero"], "nombre": g["Invitado"], "pases": g["Pases"], "tel": g["Telefono"],
            "url": g["Enlace"], "pdf": ("sobres/" + g["Archivo PDF"]) if g["Archivo PDF"] else "",
        }
        for g in guests
    ]
    template_path = os.path.join(ROOT, "tools", "envio-plantilla.html")
    with open(template_path, encoding="utf-8") as f:
        tpl = f.read()
    payload = json.dumps(data, ensure_ascii=False).replace("</", "<\\/")
    with open(path, "w", encoding="utf-8") as f:
        f.write(tpl.replace("/*__INVITADOS__*/[]", payload))


# --------------------------------------------------------------------------- principal
def main():
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(1)
    rows = read_xlsx(sys.argv[1])
    header = [norm(h) for h in rows[0]]

    def find(*keys, default=None):
        for i, h in enumerate(header):
            if any(k in h for k in keys):
                return i
        return default

    c_name = find("invitado", "nombre", default=1)
    c_pass = find("pase", default=2)
    c_tel = find("tel", "whats", "celular")

    existing = {}
    if os.path.exists(CSV_PATH):
        with open(CSV_PATH, encoding="utf-8-sig", newline="") as f:
            for r in csv.DictReader(f):
                existing[norm(r["Invitado"])] = r["Codigo"]

    used = set(existing.values())
    guests = []
    omitidos = []
    for row in rows[1:]:
        name = clean_name(row[c_name] if c_name < len(row) else "")
        if not name:
            continue
        passes = to_int(row[c_pass]) if c_pass is not None and c_pass < len(row) else 0
        if passes < 1:
            omitidos.append(name)          # 0 pases o vacío = no se invita
            continue
        code = existing.get(norm(name))
        while not code:
            cand = "".join(secrets.choice(ALPHABET) for _ in range(6))
            if cand not in used and re.search(r"[A-Z]", cand):
                code = cand
        used.add(code)
        num = len(guests) + 1
        phone = clean_phone(row[c_tel]) if c_tel is not None and c_tel < len(row) else ""
        guests.append({
            "Numero": num,
            "Codigo": code,
            "Invitado": name,
            "Pases": passes,
            "Telefono": phone,
            "Enlace": f"{SITE_URL}?i={code}",
            "Archivo PDF": f"{num:02d} - {safe_filename(name)}.pdf",
        })

    os.makedirs(OUT_DIR, exist_ok=True)
    with open(CSV_PATH, "w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(guests[0].keys()))
        w.writeheader()
        w.writerows(guests)

    sheet_rows = [["Código", "Invitado", "Pases", "Teléfono", "Enlace", "Respuesta",
                   "Asistentes confirmados", "Mensaje", "Fecha de respuesta"]]
    for g in guests:
        sheet_rows.append([g["Codigo"], g["Invitado"], g["Pases"], g["Telefono"], g["Enlace"]])
    write_xlsx(os.path.join(OUT_DIR, "Invitados-para-Google-Sheets.xlsx"), "Invitados", sheet_rows)
    write_envio(os.path.join(OUT_DIR, "envio.html"), guests)

    print(f"Invitados: {len(guests)} | Pases asignados: {sum(g['Pases'] for g in guests)}")
    print(f"Archivos en: {OUT_DIR}")
    if omitidos:
        print("Omitidos por tener 0 pases o vacío (no se invitan): " + "; ".join(omitidos))


if __name__ == "__main__":
    main()
