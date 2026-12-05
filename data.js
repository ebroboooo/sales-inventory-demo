'use strict';

/* =========================================================
   بيانات تجريبية لنظام إدارة المبيعات والمخزون
   كل الأرقام والأسماء وهمية وتُولَّد داخل المتصفح فقط.
   ========================================================= */

const LS_KEY = 'sales-inventory-demo-v1';
const DEMO_PASSWORD = 'demo1234';
const DAY = 86400000;
const TAX_DEFAULT = 0.14;

const ROLE_NAME = { manager: 'مدير', cashier: 'كاشير', accountant: 'محاسب' };
const ROLE_COLOR = { manager: 'b-purple', cashier: 'b-blue', accountant: 'b-orange' };
const METHOD_NAME = { cash: 'نقدي', bank: 'تحويل بنكي', wallet: 'محفظة إلكترونية', cheque: 'شيك' };

const COMPANY = {
  name: 'مؤسسة النخبة للتجارة',
  activity: 'توريدات كهربائية وأجهزة منزلية — جملة وتجزئة',
  address: '14 شارع شهاب، المهندسين، الجيزة',
  phone: '0100 123 4567',
  taxId: '542178903'
};

/* ---------- helpers ---------- */
function isoDate(d) { return d.toISOString().slice(0, 10); }
function today(offset) {
  const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + (offset || 0));
  return isoDate(d);
}
function dmy(s) { if (!s) return '—'; const p = String(s).slice(0, 10).split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
function money(n) { return Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' ج.م'; }
function money0(n) { return Number(Math.round(n || 0)).toLocaleString('en-US') + ' ج.م'; }
function num(n) { return Number(n || 0).toLocaleString('en-US'); }
function pad(n, l) { return String(n).padStart(l, '0'); }
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function round2(n) { return Math.round((Number(n) + Number.EPSILON) * 100) / 100; }
function uid(prefix) { return prefix + '-' + Math.random().toString(36).slice(2, 9); }
function monthStart(offset) {
  const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(1); d.setMonth(d.getMonth() + (offset || 0));
  return isoDate(d);
}
function stamp(iso) {
  // ISO datetime -> "dd/mm/yyyy hh:mm"
  const d = new Date(iso);
  if (isNaN(d)) return '—';
  return dmy(isoDate(d)) + ' ' + pad(d.getHours(), 2) + ':' + pad(d.getMinutes(), 2);
}

/* ---------- model maths (shared by seed + views) ---------- */
function invoiceTotals(inv) {
  const sub = round2((inv.lines || []).reduce((s, l) => s + l.qty * l.price, 0));
  const disc = round2(Math.min(inv.discount || 0, sub));
  const net = round2(sub - disc);
  const tax = round2(net * (inv.taxRate || 0));
  const total = round2(net + tax);
  const cost = round2((inv.lines || []).reduce((s, l) => s + l.qty * (l.cost || 0), 0));
  return { sub, disc, net, tax, total, cost, profit: round2(net - cost) };
}
function invoicePaid(inv) {
  let paid = 0;
  (db.receipts || []).forEach(r => (r.allocations || []).forEach(a => { if (a.invoiceId === inv.id) paid += a.amount; }));
  return round2(paid);
}
function invoiceRemaining(inv) {
  if (inv.status === 'cancelled') return 0;
  return round2(invoiceTotals(inv).total - invoicePaid(inv));
}
function invoiceState(inv) {
  if (inv.status === 'cancelled') return 'cancelled';
  const t = invoiceTotals(inv).total, p = invoicePaid(inv);
  if (p <= 0.01) return 'unpaid';
  if (p + 0.01 < t) return 'partial';
  return 'paid';
}
function purchaseTotals(p) {
  const sub = round2((p.lines || []).reduce((s, l) => s + l.qty * l.cost, 0));
  const disc = round2(Math.min(p.discount || 0, sub));
  const total = round2(sub - disc);
  return { sub, disc, total };
}
function purchasePaid(p) {
  let paid = 0;
  (db.supplierPayments || []).forEach(r => (r.allocations || []).forEach(a => { if (a.purchaseId === p.id) paid += a.amount; }));
  return round2(paid);
}
function purchaseRemaining(p) { return round2(purchaseTotals(p).total - purchasePaid(p)); }
function customerBalance(cid) {
  return round2((db.invoices || []).filter(i => i.customerId === cid)
    .reduce((s, i) => s + invoiceRemaining(i), 0));
}
function supplierBalance(sid) {
  return round2((db.purchases || []).filter(p => p.supplierId === sid)
    .reduce((s, p) => s + purchaseRemaining(p), 0));
}
function stockValue() {
  return round2((db.products || []).reduce((s, p) => s + p.qty * p.cost, 0));
}
function stockRetailValue() {
  return round2((db.products || []).reduce((s, p) => s + p.qty * p.price, 0));
}
function isLow(p) { return p.qty <= p.min; }

function product(id) { return (db.products || []).find(p => p.id === id) || { name: '—', code: '', unit: '', price: 0, cost: 0, qty: 0, min: 0 }; }
function customer(id) { return (db.customers || []).find(c => c.id === id) || { name: '—', phone: '', area: '' }; }
function supplier(id) { return (db.suppliers || []).find(s => s.id === id) || { name: '—', phone: '', terms: '' }; }
function userOf(id) { return (db.users || []).find(u => u.id === id) || { name: 'مستخدم', role: 'manager' }; }
function invoiceById(id) { return (db.invoices || []).find(i => i.id === id); }

/* ---------- seed ---------- */
function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function seedData() {
  const rnd = mulberry32(20261206);
  const pick = arr => arr[Math.floor(rnd() * arr.length)];
  const rint = (a, b) => a + Math.floor(rnd() * (b - a + 1));

  const users = [
    { id: 'u1', name: 'محمود عبد الرحمن', role: 'manager', phone: '01001234567' },
    { id: 'u2', name: 'سارة فؤاد', role: 'cashier', phone: '01112233445' },
    { id: 'u3', name: 'أحمد كمال', role: 'accountant', phone: '01223344556' }
  ];

  const products = [
    ['EL-1001', 'لمبة ليد 9 وات', 'إضاءة', 'قطعة', 28, 45, 420, 100],
    ['EL-1002', 'لمبة ليد 18 وات', 'إضاءة', 'قطعة', 45, 70, 260, 80],
    ['EL-1003', 'كشاف ليد 50 وات', 'إضاءة', 'قطعة', 210, 320, 60, 20],
    ['EL-1004', 'شريط ليد 5 متر', 'إضاءة', 'لفة', 85, 130, 75, 25],
    ['EL-1005', 'لمبة فلورسنت 36 وات', 'إضاءة', 'قطعة', 30, 48, 140, 50],
    ['CB-2001', 'كابل 2 مم (لفة 100 م)', 'كابلات', 'لفة', 720, 950, 34, 10],
    ['CB-2002', 'كابل 4 مم (لفة 100 م)', 'كابلات', 'لفة', 1150, 1490, 22, 8],
    ['CB-2003', 'سلك 1.5 مم (لفة 100 م)', 'كابلات', 'لفة', 430, 590, 40, 15],
    ['CB-2004', 'سلك أرضي 2.5 مم', 'كابلات', 'لفة', 380, 520, 12, 10],
    ['SW-3001', 'مفتاح إنارة مزدوج', 'مفاتيح ومآخذ', 'قطعة', 22, 38, 320, 80],
    ['SW-3002', 'بريزة شوكو', 'مفاتيح ومآخذ', 'قطعة', 18, 32, 380, 100],
    ['SW-3003', 'مفتاح تك', 'مفاتيح ومآخذ', 'قطعة', 15, 26, 200, 60],
    ['SW-3004', 'مأخذ USB حائط', 'مفاتيح ومآخذ', 'قطعة', 90, 140, 55, 20],
    ['SW-3005', 'مشترك كهرباء 4 مخرج', 'مفاتيح ومآخذ', 'قطعة', 55, 85, 160, 50],
    ['SW-3006', 'مشترك 6 مخرج بمفتاح', 'مفاتيح ومآخذ', 'قطعة', 78, 115, 34, 25],
    ['BR-4001', 'قاطع كهرباء 32 أمبير', 'قواطع ولوحات', 'قطعة', 95, 140, 88, 25],
    ['BR-4002', 'قاطع تفاضلي 40 أمبير', 'قواطع ولوحات', 'قطعة', 320, 450, 9, 6],
    ['BR-4003', 'لوحة توزيع 12 خط', 'قواطع ولوحات', 'قطعة', 480, 690, 14, 5],
    ['AP-5001', 'مروحة سقف 56 بوصة', 'أجهزة منزلية', 'قطعة', 1250, 1690, 18, 6],
    ['AP-5002', 'سخان كهرباء 50 لتر', 'أجهزة منزلية', 'قطعة', 2400, 3150, 8, 3],
    ['AP-5003', 'كشاف طوارئ', 'أجهزة منزلية', 'قطعة', 150, 230, 22, 8],
    ['AC-6001', 'شاحن موبايل سريع 25 وات', 'إكسسوارات', 'قطعة', 120, 190, 110, 30],
    ['AC-6002', 'كابل شحن Type-C', 'إكسسوارات', 'قطعة', 35, 65, 220, 60],
    ['AC-6003', 'وصلة HDMI 2 متر', 'إكسسوارات', 'قطعة', 60, 95, 58, 20],
    ['AC-6004', 'محول 12 فولت 2 أمبير', 'إكسسوارات', 'قطعة', 65, 105, 30, 12],
    ['TL-7001', 'عدة مفكات 12 قطعة', 'عدد يدوية', 'طقم', 140, 210, 26, 10]
  ].map((r, i) => ({
    id: 'p' + (i + 1), code: r[0], name: r[1], cat: r[2], unit: r[3],
    cost: r[4], price: r[5], opening: r[6], min: r[7], qty: r[6]
  }));

  const customers = [
    ['شركة النور للمقاولات', '01005556677', 'الدقي'],
    ['مؤسسة الأمل للديكور', '01114445566', 'المهندسين'],
    ['ورشة الحاج سيد', '01223334455', 'بولاق الدكرور'],
    ['معرض الهدى للأجهزة', '01008889900', 'فيصل'],
    ['مقاولات الدلتا', '01119990011', 'شبرا'],
    ['فندق النيل بلازا', '01002223344', 'جاردن سيتي'],
    ['مكتبة الصفا', '01112228899', 'العجوزة'],
    ['شركة الرائد للمقاولات', '01227778899', 'المعادي'],
    ['سوبر ماركت المدينة', '01001112233', 'إمبابة'],
    ['مصنع السلام للبلاستيك', '01234567890', 'المنطقة الصناعية']
  ].map((r, i) => ({ id: 'c' + (i + 1), name: r[0], phone: r[1], area: r[2] }));

  const suppliers = [
    ['شركة الشرق للتوريدات الكهربائية', '01003334455', '٣٠ يوم'],
    ['مصنع الليد الحديث', '01115556677', '٣٠ يوم'],
    ['مؤسسة الكابلات المصرية', '01226667788', '٤٥ يوم'],
    ['شركة النيل للأجهزة المنزلية', '01007778899', '٦٠ يوم'],
    ['مخازن الجملة — العتبة', '01118889900', 'نقدي']
  ].map((r, i) => ({ id: 's' + (i + 1), name: r[0], phone: r[1], terms: r[2] }));

  const db = {
    version: 1,
    users, products, customers, suppliers,
    invoices: [], purchases: [], receipts: [], supplierPayments: [], movements: [], log: [],
    counters: { invoice: 0, purchase: 0, receipt: 0, payment: 0 },
    session: null
  };

  function move(prod, type, qty, date, ref, reason, userId, at) {
    if (type === 'in') prod.qty += qty; else prod.qty -= qty;
    db.movements.push({
      id: uid('mv'), date, productId: prod.id, type, qty, ref, reason,
      user: userId, after: prod.qty, at: at || date + 'T10:00:00'
    });
  }

  const mgr = 'u1', cash = 'u2', acc = 'u3';

  /* opening balances, 60 days back */
  products.forEach(p => {
    db.movements.push({
      id: uid('mv'), date: today(-60), productId: p.id, type: 'in', qty: p.opening,
      ref: 'رصيد افتتاحي', reason: 'رصيد افتتاحي للمخزن', user: mgr, after: p.opening,
      at: today(-60) + 'T09:00:00'
    });
  });

  /* ---------- purchases ---------- */
  const purchaseDays = [-57, -49, -42, -35, -28, -22, -16, -11, -6, -2];
  purchaseDays.forEach((d, idx) => {
    const date = today(d);
    const sup = pick(suppliers);
    const nLines = rint(2, 4);
    const used = new Set();
    const lines = [];
    for (let i = 0; i < nLines; i++) {
      const p = pick(products);
      if (used.has(p.id)) continue;
      used.add(p.id);
      const qty = p.cost > 500 ? rint(4, 12) : rint(20, 60);
      lines.push({ productId: p.id, name: p.name, qty, cost: p.cost });
    }
    if (!lines.length) return;
    db.counters.purchase += 1;
    const pur = {
      id: 'pu' + (idx + 1), no: 'PUR-' + pad(db.counters.purchase, 4), date,
      supplierId: sup.id, lines, discount: 0,
      note: 'توريد بضاعة', user: idx % 3 === 0 ? acc : mgr, at: date + 'T11:20:00'
    };
    db.purchases.push(pur);
    lines.forEach(l => move(products.find(x => x.id === l.productId), 'in', l.qty, date, pur.no, 'توريد من مورد', pur.user, pur.at));
  });

  /* ---------- sales invoices ---------- */
  const weights = [3, 3, 1, 2, 2, 1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 1, 1, 1, 1, 1, 1, 2, 2, 2, 1, 1];
  function weightedProduct() {
    let total = weights.reduce((a, b) => a + b, 0);
    let r = rnd() * total;
    for (let i = 0; i < products.length; i++) { r -= weights[i]; if (r <= 0) return products[i]; }
    return products[0];
  }
  const custWeights = [4, 3, 2, 2, 2, 1, 1, 2, 2, 1];
  function weightedCustomer() {
    const total = custWeights.reduce((a, b) => a + b, 0);
    let r = rnd() * total;
    for (let i = 0; i < customers.length; i++) { r -= custWeights[i]; if (r <= 0) return customers[i]; }
    return customers[0];
  }

  const invoiceDays = [];
  for (let d = -59; d <= 0; d++) {
    const n = d === 0 ? rint(1, 2) : (rnd() < 0.55 ? 1 : (rnd() < 0.8 ? 2 : 0));
    for (let k = 0; k < n; k++) invoiceDays.push(d);
  }
  invoiceDays.sort((a, b) => a - b).forEach((d, idx) => {
    const date = today(d);
    const cust = weightedCustomer();
    const nLines = rint(1, 4);
    const used = new Set();
    const lines = [];
    for (let i = 0; i < nLines; i++) {
      const p = weightedProduct();
      if (used.has(p.id)) continue;
      used.add(p.id);
      const maxQty = Math.min(p.cost > 1000 ? 2 : 12, Math.max(1, p.qty));
      if (p.qty < 1) continue;
      const qty = rint(1, maxQty);
      if (qty > p.qty) continue;
      lines.push({ productId: p.id, name: p.name, qty, price: p.price, cost: p.cost, unit: p.unit });
    }
    if (!lines.length) return;
    db.counters.invoice += 1;
    const disc = rnd() < 0.25 ? round2(lines.reduce((s, l) => s + l.qty * l.price, 0) * (rint(1, 5) / 100)) : 0;
    const inv = {
      id: 'inv' + (idx + 1),
      no: 'INV-' + pad(db.counters.invoice, 4),
      date, customerId: cust.id, lines, discount: disc, taxRate: TAX_DEFAULT,
      note: rnd() < 0.25 ? 'توريد موقع' : '',
      status: 'posted',
      user: rnd() < 0.7 ? cash : mgr,
      at: date + 'T' + pad(rint(9, 18), 2) + ':' + pad(rint(0, 59), 2) + ':00'
    };
    db.invoices.push(inv);
    lines.forEach(l => move(products.find(x => x.id === l.productId), 'out', l.qty, date, inv.no, 'بيع', inv.user, inv.at));
  });

  /* ---------- receipts ---------- */
  const methodPool = ['cash', 'cash', 'cash', 'bank', 'bank', 'wallet'];
  db.invoices.forEach(inv => {
    const total = invoiceTotals(inv).total;
    const age = Math.round((new Date(today()) - new Date(inv.date)) / DAY);
    let r = rnd();
    let payFull = age > 30 ? r < 0.9 : (age > 10 ? r < 0.6 : r < 0.35);
    if (!payFull && age > 45) payFull = rnd() < 0.7;
    if (!payFull && rnd() < 0.35) {
      const part = round2(total * (rint(30, 70) / 100));
      addReceipt(inv, part, inv.date);
    } else if (payFull) {
      addReceipt(inv, total, inv.date);
      if (rnd() < 0.25) addReceipt(inv, 0, inv.date, true);
    }
    function addReceipt(invoice, amount, dateStr, skip) {
      if (skip) return;
      if (amount <= 0) return;
      db.counters.receipt += 1;
      const date = dateStr;
      db.receipts.push({
        id: 'r' + db.counters.receipt,
        no: 'REC-' + pad(db.counters.receipt, 4),
        date, customerId: invoice.customerId, amount,
        method: pick(methodPool),
        allocations: [{ invoiceId: invoice.id, amount }],
        note: '', user: rnd() < 0.6 ? cash : acc,
        at: date + 'T' + pad(rint(10, 19), 2) + ':' + pad(rint(0, 59), 2) + ':00'
      });
    }
  });

  /* ---------- supplier payments ---------- */
  db.purchases.forEach(pu => {
    const total = purchaseTotals(pu).total;
    const age = Math.round((new Date(today()) - new Date(pu.date)) / DAY);
    if (age > 20 || rnd() < 0.4) {
      db.counters.payment += 1;
      db.supplierPayments.push({
        id: 'sp' + db.counters.payment,
        no: 'PAY-' + pad(db.counters.payment, 4),
        date: today(Math.min(0, -Math.max(1, 30 - age))),
        supplierId: pu.supplierId, amount: total, method: 'bank',
        allocations: [{ purchaseId: pu.id, amount: total }],
        note: '', user: acc, at: today(-Math.max(1, 30 - age)) + 'T12:30:00'
      });
    }
  });

  /* ---------- top-up delivery so nothing sits at zero ---------- */
  products.forEach(p => {
    if (p.qty < p.min) {
      const target = Math.round(p.min * 2.5);
      const add = target - p.qty;
      if (add > 0) move(p, 'in', add, today(-2), 'PUR-RESTOCK', 'توريد إضافي لتغطية الطلب', mgr, today(-2) + 'T08:40:00');
    }
  });

  /* ---------- a few stock adjustments to keep the low-stock view honest ---------- */
  const adj = [
    [products[8], 'تسوية جرد — تلف جزء من اللفة'],
    [products[16], 'صرف عينات لعميل'],
    [products[14], 'تسوية جرد دورية']
  ];
  adj.forEach(([p, reason], i) => {
    const date = today(-(i + 1));
    const target = Math.max(0, Math.floor(p.min * 0.6));
    const qtyOut = p.qty - target;
    if (qtyOut > 0) move(p, 'out', qtyOut, date, 'ADJ-' + pad(i + 1, 3), reason, mgr, date + 'T17:15:00');
  });

  /* ---------- operation log ---------- */
  const recent = [];
  const cName = id => (customers.find(c => c.id === id) || { name: '—' }).name;
  const sName = id => (suppliers.find(s => s.id === id) || { name: '—' }).name;
  db.invoices.slice(-5).forEach(i => recent.push({
    ts: i.at, userId: i.user, action: 'إنشاء فاتورة بيع',
    details: 'فاتورة ' + i.no + ' — ' + cName(i.customerId) + ' — ' + money(invoiceTotals(i).total)
  }));
  db.receipts.slice(-3).forEach(r => recent.push({
    ts: r.at, userId: r.user, action: 'تحصيل دفعة',
    details: 'إيصال ' + r.no + ' — ' + cName(r.customerId) + ' — ' + money(r.amount)
  }));
  db.purchases.slice(-2).forEach(p => recent.push({
    ts: p.at, userId: p.user, action: 'تسجيل فاتورة مشتريات',
    details: p.no + ' — ' + sName(p.supplierId) + ' — ' + money(purchaseTotals(p).total)
  }));
  recent.push({ ts: today(-1) + 'T09:12:00', userId: mgr, action: 'دخول للنظام', details: 'تسجيل دخول — مدير' });
  recent.sort((a, b) => String(b.ts).localeCompare(String(a.ts)));
  recent.forEach(r => db.log.push({
    id: uid('lg'), ts: r.ts, userId: r.userId, role: (users.find(u => u.id === r.userId) || { role: 'manager' }).role,
    action: r.action, details: r.details
  }));

  return db;
}
