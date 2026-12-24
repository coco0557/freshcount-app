// The order logic, kept apart from the screens so it can be tested. Mirrors OrderCompiler.java.

/** draft {itemName: qty} -> [{supplier, lines: [{name, qty}]}], each item under its first supplier. */
export function groupBySupplier(draft, catalog) {
  const groups = new Map()
  for (const { items } of catalog) {
    for (const { name, suppliers } of items) {
      const qty = draft[name] ?? 0
      if (qty <= 0) continue
      const supplier = suppliers[0] ?? 'No supplier'
      if (!groups.has(supplier)) groups.set(supplier, [])
      groups.get(supplier).push({ name, qty })
    }
  }
  return [...groups].map(([supplier, lines]) => ({ supplier, lines }))
}

export const countLines = (groups) => groups.reduce((n, g) => n + g.lines.length, 0)

/** Newest order date for each item. */
export function lastOrdered(orders) {
  const last = {}
  for (const o of orders) {
    for (const g of o.groups) for (const l of g.lines) last[l.name] = Math.max(last[l.name] ?? 0, o.at)
  }
  return last
}

const midnight = (t) => new Date(t).setHours(0, 0, 0, 0)

export function ago(then, now = Date.now()) {
  const days = Math.round((midnight(now) - midnight(then)) / 86400000)
  if (days <= 0) return 'today'
  if (days === 1) return 'yesterday'
  return days < 14 ? `${days} days ago` : `${Math.floor(days / 7)} weeks ago`
}

export const longDate = (t) =>
  new Date(t).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })

export function orderText(order) {
  const parts = order.groups.map((g) => [g.supplier.toUpperCase(), ...g.lines.map((l) => `${l.qty} x ${l.name}`)].join('\n'))
  return [`Hao Wei order, ${longDate(order.at)}`, ...parts].join('\n\n')
}

export function pdfName(order) {
  const d = new Date(order.at)
  const two = (n) => String(n).padStart(2, '0')
  return `freshcount-order-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}.pdf`
}
