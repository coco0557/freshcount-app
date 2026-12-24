import { CATALOG } from './catalog.js'
import { ago, countLines, filterCatalog, groupBySupplier, lastOrdered, longDate, orderText, pdfName, supplierFor } from './order.js'
import { orderPdf } from './pdf.js'

const app = document.getElementById('app')
const ITEMS = new Map(CATALOG.flatMap((c) => c.items.map((i) => [i.name, i])))
const SUPPLIERS = [...new Set([...ITEMS.values()].flatMap((i) => i.suppliers))]
const icon = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`
const BACK = icon('M15 5l-7 7 7 7'), NEXT = icon('M9 5l7 7-7 7'), MINUS = icon('M5 12h14'), PLUS = icon('M12 5v14M5 12h14')
const MENU = icon('M4 6h16M4 12h16M4 18h16'), CLOSE = icon('M6 6l12 12M18 6L6 18')
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
const many = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

// ---------- What's saved on this phone ----------
const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback } catch { return fallback } }
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true }
  catch { toast("This phone couldn't save that"); return false }
}
let draft = read('freshcount-draft', {})      // {itemName: qty}, the order being marked
let picks = read('freshcount-picks', {})      // {itemName: supplier}, for items that have two
let orders = read('freshcount-orders', [])    // finished orders, newest first
let supplier = ''                             // the filters; '' shows everything
let category = CATALOG[0].name
let query = ''

const draftGroups = () => groupBySupplier(draft, CATALOG, picks)
// One supplier's list is short enough to show whole; the full catalogue goes a category at a time.
function showSupplier(name) {
  supplier = name
  category = name ? '' : CATALOG[0].name
}
function clearDraft() {
  draft = {}
  picks = {}
  showSupplier('')
  write('freshcount-draft', draft)
  write('freshcount-picks', picks)
}

function toast(message) {
  const el = document.getElementById('toast')
  el.textContent = message
  el.classList.add('show')
  clearTimeout(toast.timer)
  toast.timer = setTimeout(() => el.classList.remove('show'), 2500)
}

// ---------- Pieces ----------
const topBar = (title, extra = '', below = '') =>
  `<header><div class="bar"><a class="back" href="#/" aria-label="Home">${BACK}</a><h1>${title}</h1>${extra}</div>${below}</header>`

function row(name, note, extra = '') {
  const qty = draft[name] ?? 0
  return `<div class="row ${qty ? 'on' : ''}" data-item="${esc(name)}">
    <div class="what"><div class="name">${esc(name)}</div><small>${esc(note)}</small></div>
    <div class="step">
      <button class="minus" data-step="-1" aria-label="One less ${esc(name)}" ${qty ? '' : 'disabled'}>${MINUS}</button>
      <output>${qty}</output>
      <button class="plus" data-step="1" aria-label="One more ${esc(name)}">${PLUS}</button>
    </div>${extra}</div>`
}

// ---------- Screens ----------
let installPrompt
function installCard() {
  if (matchMedia('(display-mode: standalone)').matches || navigator.standalone) return ''
  if (installPrompt) return `<div class="install"><p>Put FreshCount on your Home Screen so it works without signal.</p><button class="btn" data-do="install">Install FreshCount</button></div>`
  const iphone = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  if (iphone) return `<div class="install"><p><b>Do this first:</b> in Safari, tap Share, then <b>Add to Home Screen</b> (it may be under View More). On newer iPhones, Share is in the menu beside the web address. Then open FreshCount from its new icon, because orders started here won't show up there.</p></div>`
  return ''
}

function home() {
  const lines = countLines(draftGroups())
  app.innerHTML = `<header><div class="bar"><h1><b>Fresh</b>Count</h1><span class="side">Hao Wei</span></div></header>
  <main>${installCard()}
    <a class="cta" href="#/restock"><div><strong>${lines ? 'Carry on with order' : 'Start an order'}</strong>
      <span>${lines ? `${many(lines, 'item')} marked so far` : "Walk the kitchen and mark what's low"}</span></div>${NEXT}</a>
    <h2>Past orders</h2>
    ${orders.length ? `<div class="rows">${orders.map((o) => `<a class="past" href="#/order/${o.at}"><div>${longDate(o.at)}
      <small>${many(countLines(o.groups), 'item')}, ${many(o.groups.length, 'supplier')}</small></div>${NEXT}</a>`).join('')}</div>`
      : '<p class="empty">Finished orders will show here.</p>'}
  </main>`
}

function restock() {
  app.innerHTML = topBar('', `<button class="menu" data-do="open-categories" aria-haspopup="dialog" aria-label="Categories">${MENU}<span>Categories</span></button>`, `
    <div class="search"><input id="q" type="text" inputmode="search" enterkeyhint="search" placeholder="Search all items" aria-label="Search all items" autocomplete="off" autocorrect="off" spellcheck="false" value="${esc(query)}"><button data-do="clear-search" aria-label="Clear search" hidden>×</button></div>
    <nav class="tabs suppliers" aria-label="Suppliers"></nav>`) +
    `<main id="list"></main><footer><div><p id="total"></p><a class="btn" id="go" href="#/review">Review order</a></div></footer>
    <dialog id="categories" tabindex="-1" autofocus aria-labelledby="categories-title"></dialog>`
  drawList()
  drawTotal()
}

function drawFilters() {
  const tab = (kind, value, label, on, marked) =>
    `<button class="tab" data-${kind}="${esc(value)}" aria-pressed="${on}">${esc(label)}${marked ? `<i>${marked}</i>` : ''}</button>`
  const marked = Object.fromEntries(draftGroups().map((g) => [g.supplier, g.lines.length]))
  const suppliers = document.querySelector('.suppliers'), x = suppliers.scrollLeft
  suppliers.innerHTML = ['', ...SUPPLIERS].map((s) => tab('supplier', s, s || 'All suppliers', s === supplier, marked[s])).join('')
  suppliers.scrollLeft = x
  document.querySelector('header h1').textContent = query ? 'Search results' : category || 'All categories'
}

/** The sidebar: the chosen supplier's categories, with how many items each has and how many are marked. */
function drawCategories() {
  const list = filterCatalog(CATALOG, { supplier })
  const line = (value, label, items) => {
    const marked = items.filter((it) => draft[it.name]).length
    const on = value === (query ? '' : category)
    return `<button data-category="${esc(value)}" ${on ? 'aria-current="true"' : ''}><span>${esc(label)}<small>${many(items.length, 'item')}</small></span>${marked ? `<i>${marked} marked</i>` : ''}</button>`
  }
  document.getElementById('categories').innerHTML = `<div class="side-top"><h2 id="categories-title">Categories${supplier ? `<small>${esc(supplier)}</small>` : ''}</h2>
      <button data-do="close-categories" aria-label="Close categories">${CLOSE}</button></div>
    <div class="side-list">${line('', 'All categories', list.flatMap((c) => c.items))}${list.map((c) => line(c.name, c.name, c.items)).join('')}</div>`
}

/** At the end of a category, one tap goes on to the next, so he can walk the kitchen in order. */
function nextButton() {
  if (query || !category) return ''
  const names = filterCatalog(CATALOG, { supplier }).map((c) => c.name)
  const next = names[names.indexOf(category) + 1]
  return next ? `<button class="btn ghost next" data-category="${esc(next)}"><span><small>Next category</small>${esc(next)}</span>${NEXT}</button>` : ''
}

/** Slides the suppliers so the chosen one is in the middle. */
function centreSupplier() {
  const nav = document.querySelector('.suppliers'), on = nav.querySelector('[aria-pressed=true]')
  nav.scrollLeft += on.getBoundingClientRect().left - (nav.clientWidth - on.offsetWidth) / 2 - nav.getBoundingClientRect().left
}

function note(it) {
  const last = lastOrdered(orders)[it.name]
  const from = draft[it.name] && it.suppliers.length > 1 ? `From ${supplierFor(it, picks)}` : it.suppliers.join(' or ')
  return from + (last ? ` · ordered ${ago(last)}` : '')
}

function drawList() {
  drawFilters()
  document.querySelector('[data-do=clear-search]').hidden = !query
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const shown = filterCatalog(CATALOG, { supplier, category: words.length ? '' : category, words })
  document.getElementById('list').innerHTML = shown.length
    ? shown.map((c) => `${!query && category ? '' : `<h2>${esc(c.name)}</h2>`}<div class="rows">${c.items.map((it) => row(it.name, note(it))).join('')}</div>`).join('') + nextButton()
    : `<p class="empty">Nothing matches “${esc(query)}”${supplier ? ` from ${esc(supplier)}` : ''}.</p>${supplier ? '<button class="btn ghost" data-do="show-all">Show all suppliers</button>' : ''}`
}

function drawTotal() {
  const groups = draftGroups()
  const lines = countLines(groups)
  const total = document.getElementById('total')
  if (total) total.innerHTML = lines ? `${many(lines, 'item')}<small>${many(groups.length, 'supplier')}</small>` : 'Nothing marked yet'
  const go = document.getElementById('go')
  if (go) go.hidden = !lines
  const finish = document.querySelector('[data-do=finish]')
  if (finish) finish.disabled = !lines
}

function moveButton(name) {
  const it = ITEMS.get(name)
  if (it.suppliers.length < 2) return ''
  const other = it.suppliers[(it.suppliers.indexOf(supplierFor(it, picks)) + 1) % it.suppliers.length]
  return `<button class="move" data-do="move">Move to ${esc(other)}</button>`
}

function review() {
  const groups = draftGroups()
  if (!groups.length) return location.replace('#/restock')
  app.innerHTML = topBar('Check the order', '<button class="quiet" data-do="clear">Clear</button>') + `<main>
    ${groups.map((g) => `<h2>${esc(g.supplier)} <span>${many(g.lines.length, 'item')}</span></h2>
      <div class="rows">${g.lines.map((l) => row(l.name, '', moveButton(l.name))).join('')}</div>`).join('')}
  </main><footer><div><a class="btn ghost" href="#/restock">Add more</a><button class="btn grow" data-do="finish">Finish order</button></div></footer>`
}

function past(at) {
  const order = orders.find((o) => o.at === at)
  if (!order) return location.replace('#/')
  app.innerHTML = topBar(longDate(order.at), '<button class="quiet" data-do="delete">Delete</button>') + `<main>
    ${order.groups.map((g) => `<section class="panel"><h2>${esc(g.supplier)}</h2>${g.lines.map((l) => `<p><b>×${l.qty}</b>${esc(l.name)}</p>`).join('')}</section>`).join('')}
  </main><footer><div><button class="btn ghost grow" data-do="text">Send as text</button><button class="btn grow" data-do="pdf">Send PDF</button></div></footer>`
}

function show() {
  const [, screen, id] = location.hash.split('/')
  if (screen !== 'restock') query = ''
  if (screen === 'restock') restock()
  else if (screen === 'review') review()
  else if (screen === 'order') past(Number(id))
  else home()
  scrollTo(0, 0)
}

// ---------- Actions ----------
function step(button) {
  const el = button.closest('[data-item]')
  const name = el.dataset.item
  const qty = Math.max(0, (draft[name] ?? 0) + Number(button.dataset.step))
  // Marked while looking at one supplier's list, so that's who it should come from.
  if (qty && !draft[name] && ITEMS.get(name).suppliers.includes(supplier)) picks[name] = supplier
  if (qty) draft[name] = qty
  else { delete draft[name]; delete picks[name] }
  write('freshcount-draft', draft)
  write('freshcount-picks', picks)
  el.classList.toggle('on', qty > 0)
  el.querySelector('output').textContent = qty
  el.querySelector('.minus').disabled = !qty
  if (document.querySelector('.suppliers')) {
    el.querySelector('small').textContent = note(ITEMS.get(name))
    drawFilters()
  }
  drawTotal()
}

function finish() {
  const order = { at: Date.now(), groups: draftGroups() }
  if (!order.groups.length || !write('freshcount-orders', [order, ...orders])) return
  orders = [order, ...orders]
  clearDraft()
  location.replace(`#/order/${order.at}`)
  toast('Order saved. Now send it.')
}

function download(file) {
  const url = URL.createObjectURL(file)
  Object.assign(document.createElement('a'), { href: url, download: file.name }).click()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}

async function share(data, fallback) {
  if (!navigator.canShare?.(data)) return fallback()
  try { await navigator.share(data) } catch (e) { if (e.name !== 'AbortError') await fallback() }
}

const actions = {
  finish,
  clear() {
    if (!confirm('Clear everything marked on this order?')) return
    clearDraft()
    location.hash = '#/'
  },
  'clear-search'() { query = ''; document.getElementById('q').value = ''; drawList() },
  'open-categories'() {
    drawCategories()
    const dialog = document.getElementById('categories')
    dialog.showModal()
    dialog.querySelector('[aria-current]')?.scrollIntoView({ block: 'center' })
  },
  'close-categories'() { document.getElementById('categories').close() },
  'show-all'() { showSupplier(''); restock(); scrollTo(0, 0) },
  move(button) {
    const { name, suppliers } = ITEMS.get(button.closest('[data-item]').dataset.item)
    picks[name] = suppliers[(suppliers.indexOf(supplierFor(ITEMS.get(name), picks)) + 1) % suppliers.length]
    write('freshcount-picks', picks)
    review()
    toast(`${name}: now from ${picks[name]}`)
  },
  delete() {
    if (!confirm('Delete this order from this phone?')) return
    const left = orders.filter((o) => o !== currentOrder())
    if (!write('freshcount-orders', left)) return
    orders = left
    location.hash = '#/'
  },
  pdf() {
    const order = currentOrder()
    const file = new File([orderPdf(order)], pdfName(order), { type: 'application/pdf' })
    return share({ files: [file] }, () => download(file))
  },
  text() {
    const text = orderText(currentOrder())
    return share({ text }, () => navigator.clipboard.writeText(text)
      .then(() => toast('Copied. Paste it into a message.'), () => toast("Couldn't copy. Try Send PDF.")))
  },
  async install() {
    await installPrompt.prompt()
    installPrompt = undefined
    show()
  },
}
const currentOrder = () => orders.find((o) => o.at === Number(location.hash.split('/')[2]))

app.addEventListener('click', (e) => {
  if (e.target.id === 'categories') return e.target.close()   // tapped outside the sidebar
  const button = e.target.closest('button')
  if (!button) return
  if (button.dataset.step) step(button)
  else if (button.dataset.supplier !== undefined) {
    showSupplier(button.dataset.supplier)
    drawList()
    centreSupplier()
    scrollTo(0, 0)
  } else if (button.dataset.category !== undefined) {
    category = button.dataset.category
    query = document.getElementById('q').value = ''
    document.getElementById('categories').close()
    drawList()
    scrollTo(0, 0)
  } else if (button.dataset.do) actions[button.dataset.do](button)
})
app.addEventListener('input', (e) => {
  if (e.target.id !== 'q') return
  query = e.target.value.trim()
  drawList()
  scrollTo(0, 0)
})
app.addEventListener('keydown', (e) => { if (e.target.id === 'q' && e.key === 'Enter') e.target.blur() })
addEventListener('hashchange', show)
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; if (!location.hash || location.hash === '#/') show() })

show()
navigator.storage?.persist?.()
navigator.serviceWorker?.register('./sw.js')
