// A very small PDF writer: A4 pages of text and lines, using the Helvetica built into every PDF reader.
import { longDate } from './order.js'

const W = 595, H = 842, LEFT = 40, RIGHT = 555, BOTTOM = 50
const WIN_ANSI = { '—': 0x97, '–': 0x96, '’': 0x92, '‘': 0x91, '“': 0x93, '”': 0x94, '•': 0x95, '…': 0x85, '€': 0x80 }

const encode = (text) => [...String(text)].map((ch) => {
  const code = WIN_ANSI[ch] ?? ch.codePointAt(0)
  const out = code < 256 ? String.fromCharCode(code) : '?'
  return '\\()'.includes(out) ? '\\' + out : out
}).join('')

export function orderPdf(order) {
  const pages = [[]]
  let y = H - 56
  const text = (s, x, size, { bold = false, rgb = '0.1 0.1 0.1' } = {}) =>
    pages.at(-1).push(`BT /${bold ? 'F2' : 'F1'} ${size} Tf ${rgb} rg ${x} ${y} Td (${encode(s)}) Tj ET`)
  const newPage = () => { pages.push([]); y = H - 56 }

  text('FreshCount — Restock Order', LEFT, 20, { bold: true, rgb: '0.357 0.173 1' })
  y -= 20
  text(`Hao Wei · ${longDate(order.at)}`, LEFT, 10, { rgb: '0.4 0.4 0.4' })
  y -= 34

  for (const { supplier, lines } of order.groups) {
    const heading = (label) => {
      text(label, LEFT, 13, { bold: true })
      y -= 8
      pages.at(-1).push(`0.8 0.8 0.8 RG 0.75 w ${LEFT} ${y} m ${RIGHT} ${y} l S`)
      y -= 18
    }
    if (y < BOTTOM + 50) newPage()
    heading(supplier)
    for (const { name, qty } of lines) {
      if (y < BOTTOM) { newPage(); heading(`${supplier} (continued)`) }
      text(`x${qty}`, LEFT, 11, { bold: true })
      text(name, LEFT + 45, 11)
      y -= 19
    }
    y -= 16
  }

  // Objects 1-4 are fixed; each page then takes two: the page and its content.
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${5 + i * 2} 0 R`).join(' ')}] >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
  ]
  pages.forEach((ops, i) => {
    const stream = ops.join('\n')
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`,
      `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    )
  })

  let file = '%PDF-1.4\n'
  const offsets = objects.map((body, i) => {
    const offset = file.length
    file += `${i + 1} 0 obj\n${body}\nendobj\n`
    return offset
  })
  const xref = file.length
  file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  file += offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')
  file += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return Uint8Array.from(file, (c) => c.charCodeAt(0))
}
