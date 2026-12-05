'use strict';

/* =========================================================
   الشاشات: المخزون، العملاء، الموردون، التحصيلات، المستخدمون
   ========================================================= */

const invFilter = { q: '', cat: 'all', tab: 'all' };

/* ======================= inventory ======================= */
VIEWS.inventory = {
  cap: 'view_stock',
  render(params) {
    if (params && params[0] === 'low') invFilter.tab = 'low';
    const cats = Array.from(new Set(db.products.map(p => p.cat)));
    let rows = db.products.slice();
    if (invFilter.tab === 'low') rows = rows.filter(isLow);
    if (invFilter.cat !== 'all') rows = rows.filter(p => p.cat === invFilter.cat);
    const q = invFilter.q.trim().toLowerCase();
    if (q) rows = rows.filter(p => (p.name + ' ' + p.code + ' ' + p.cat).toLowerCase().includes(q));

    const lowCount = db.products.filter(isLow).length;
    const body = rows.length ? rows.map(p => `
      <tr>
        <td class="mono">${esc(p.code)}</td>
        <td>${esc(p.name)}</td>
        <td>${esc(p.cat)}</td>
        <td>${esc(p.unit)}</td>
        ${can('see_cost') ? `<td class="mono">${money(p.cost)}</td>` : ''}
        <td class="mono">${money(p.price)}</td>
        <td class="mono"><b>${num(p.qty)}</b></td>
        <td class="mono">${can('see_cost') ? money(p.qty * p.cost) : '—'}</td>
        <td>${stockBadge(p)}</td>
        <td class="no-print">${can('edit_stock') ? `<button class="btn btn-sm btn-ghost" onclick="stockMoveModal('${p.id}')">حركة</button>` : ''}</td>
      </tr>`).join('') : emptyRow(10, 'لا توجد أصناف مطابقة');

    const mv = db.movements.slice().sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 10);
    const mvRows = mv.length ? mv.map(m => {
      const p = product(m.productId);
      const isIn = m.type === 'in';
      return `<tr>
        <td class="mono">${dmy(m.date)}</td>
        <td>${esc(p.name)}</td>
        <td><span class="badge ${isIn ? 'b-green' : 'b-red'}">${isIn ? 'إدخال' : 'إخراج'}</span></td>
        <td class="mono">${isIn ? '+' : '-'}${num(m.qty)}</td>
        <td class="mono">${num(m.after)}</td>
        <td>${esc(m.ref || '')}</td>
        <td>${esc(m.reason || '')}</td>
        <td>${esc(userOf(m.user).name)}</td>
      </tr>`;
    }).join('') : emptyRow(8, 'لا توجد حركات مخزون');

    return `
    <div class="page-head">
      <div><h2>المخزون</h2><p>${num(db.products.length)} صنف — ${num(lowCount)} تحت الحد الأدنى</p></div>
      <div class="head-actions">
        ${can('edit_stock') ? '<button class="btn btn-ghost" onclick="stockMoveModal()">حركة مخزون</button>' : ''}
      </div>
    </div>

    <div class="cards">
      <div class="kpi"><div class="k-label">عدد الأصناف</div><div class="k-value">${num(db.products.length)}</div><div class="k-sub">${num(db.products.reduce((s, p) => s + p.qty, 0))} وحدة بالمخزن</div></div>
      ${can('see_cost') ? `<div class="kpi blue"><div class="k-label">قيمة المخزون بالتكلفة</div><div class="k-value">${money0(stockValue())}</div><div class="k-sub">قيمة البيع ${money0(stockRetailValue())}</div></div>` : ''}
      <div class="kpi orange"><div class="k-label">تحت الحد الأدنى</div><div class="k-value">${num(lowCount)}</div><div class="k-sub">تحتاج إعادة طلب</div></div>
      <div class="kpi red"><div class="k-label">أصناف نفدت</div><div class="k-value">${num(db.products.filter(p => p.qty <= 0).length)}</div><div class="k-sub">كمية صفر</div></div>
    </div>

    <div class="panel">
      <div class="tabs">
        <button class="${invFilter.tab === 'all' ? 'on' : ''}" onclick="invFilter.tab='all';render()">كل الأصناف</button>
        <button class="${invFilter.tab === 'low' ? 'on' : ''}" onclick="invFilter.tab='low';render()">تحت الحد الأدنى (${num(lowCount)})</button>
      </div>
      <div class="toolbar">
        <input type="search" placeholder="ابحث بالاسم أو الكود" value="${esc(invFilter.q)}" oninput="invFilter.q=this.value;render()">
        <select onchange="invFilter.cat=this.value;render()">
          <option value="all">كل الفئات</option>
          ${cats.map(c => `<option value="${esc(c)}" ${invFilter.cat === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
        </select>
        <div class="spacer"></div>
        <span class="perm-hint">${can('edit_stock') ? 'يمكنك تعديل الكميات' : 'عرض فقط — لا يمكن تعديل الكميات بدورك'}</span>
      </div>
      <div class="tbl-scroll"><table class="tbl">
        <thead><tr><th>الكود</th><th>الصنف</th><th>الفئة</th><th>الوحدة</th>
          ${can('see_cost') ? '<th>التكلفة</th>' : ''}<th>سعر البيع</th><th>الكمية</th><th>قيمة المخزون</th><th>الحالة</th><th class="no-print"></th></tr></thead>
        <tbody>${body}</tbody>
      </table></div>
    </div>

    <div class="panel">
      <div class="panel-head"><h3>آخر حركات المخزون</h3><span class="muted">أحدث ${num(mv.length)} حركة</span></div>
      <div class="tbl-scroll"><table class="tbl">
        <thead><tr><th>التاريخ</th><th>الصنف</th><th>النوع</th><th>الكمية</th><th>الرصيد بعد</th><th>المرجع</th><th>السبب</th><th>سجّلها</th></tr></thead>
        <tbody>${mvRows}</tbody>
      </table></div>
    </div>`;
  }
};

/* ======================= customers ======================= */
VIEWS.customers = {
  cap: 'view_customers',
  render() {
    const rows = db.customers.map(c => {
      const invs = db.invoices.filter(i => i.customerId === c.id && i.status !== 'cancelled');
      const total = round2(invs.reduce((s, i) => s + invoiceTotals(i).total, 0));
      const last = invs.slice().sort((a, b) => String(b.date).localeCompare(String(a.date)))[0];
      return { c, n: invs.length, total, bal: customerBalance(c.id), last };
    }).sort((a, b) => b.bal - a.bal);

    const body = rows.length ? rows.map(r => `
      <tr>
        <td>${esc(r.c.name)}<span class="sub">${esc(r.c.area || '')}</span></td>
        <td class="mono">${esc(r.c.phone || '—')}</td>
        <td class="mono">${num(r.n)}</td>
        <td class="mono">${money(r.total)}</td>
        <td class="mono">${r.bal > 0.01 ? '<b style="color:var(--red)">' + money(r.bal) + '</b>' : '<span class="badge b-green">لا مستحقات</span>'}</td>
        <td class="mono">${r.last ? dmy(r.last.date) : '—'}</td>
        <td class="no-print">
          <button class="btn btn-sm btn-ghost" onclick="customerStatement('${r.c.id}')">كشف حساب</button>
          ${can('create_sales') ? `<button class="btn btn-sm btn-ghost" onclick="newInvoiceFor('${r.c.id}')">فاتورة</button>` : ''}
          ${can('create_receipt') && r.bal > 0.01 ? `<button class="btn btn-sm btn-ghost" onclick="receiptModal('${r.c.id}')">تحصيل</button>` : ''}
        </td>
      </tr>`).join('') : emptyRow(7, 'لا يوجد عملاء');

    const totalAr = round2(db.customers.reduce((s, c) => s + customerBalance(c.id), 0));
    return `
    <div class="page-head">
      <div><h2>العملاء</h2><p>${num(db.customers.length)} عميل — إجمالي المستحقات ${money0(totalAr)}</p></div>
      <div class="head-actions">${can('edit_customers') ? '<button class="btn btn-ghost" onclick="newCustomerModal()">+ عميل جديد</button>' : ''}</div>
    </div>
    <div class="panel">
      <div class="tbl-scroll"><table class="tbl">
        <thead><tr><th>العميل</th><th>الهاتف</th><th>عدد الفواتير</th><th>إجمالي المشتريات</th><th>المستحق</th><th>آخر فاتورة</th><th class="no-print"></th></tr></thead>
        <tbody>${body}</tbody>
        <tfoot><tr><td colspan="4">إجمالي المستحقات</td><td class="mono">${money(totalAr)}</td><td colspan="2"></td></tr></tfoot>
      </table></div>
    </div>`;
  }
};

function newInvoiceFor(customerId) {
  if (!requireCap('create_sales')) return;
  newInvoiceModal();
  builder.partyId = customerId;
  modalBody(builderHtml());
}

function customerStatement(cid) {
  const c = customer(cid);
  const items = [];
  db.invoices.filter(i => i.customerId === cid && i.status !== 'cancelled').forEach(i => items.push({
    date: i.date, at: i.at, label: 'فاتورة ' + i.no, debit: invoiceTotals(i).total, credit: 0
  }));
  db.receipts.filter(r => r.customerId === cid).forEach(r => items.push({
    date: r.date, at: r.at, label: 'إيصال ' + r.no + ' (' + METHOD_NAME[r.method] + ')', debit: 0, credit: r.amount
  }));
  items.sort((a, b) => String(a.date + a.at).localeCompare(String(b.date + b.at)));
  let run = 0;
  const rows = items.map(it => {
    run += it.debit - it.credit;
    return `<tr>
      <td class="mono">${dmy(it.date)}</td>
      <td>${esc(it.label)}</td>
      <td class="mono">${it.debit ? money(it.debit) : '—'}</td>
      <td class="mono">${it.credit ? money(it.credit) : '—'}</td>
      <td class="mono"><b>${money(run)}</b></td>
    </tr>`;
  }).join('') || emptyRow(5, 'لا توجد حركات على هذا العميل');

  openModal('كشف حساب — ' + esc(c.name), `
    <div class="note">الرصيد الحالي: <b>${money(customerBalance(cid))}</b> — ${esc(c.phone || '')} ${c.area ? '— ' + esc(c.area) : ''}</div>
    <div class="stmt"><table class="tbl">
      <thead><tr><th>التاريخ</th><th>الحركة</th><th>مدين</th><th>دائن</th><th>الرصيد</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>`,
    `<button class="btn btn-ghost" onclick="closeModal()">إغلاق</button>`, { wide: true });
}

/* ======================= suppliers ======================= */
VIEWS.suppliers = {
  cap: 'view_suppliers',
  render() {
    const rows = db.suppliers.map(s => {
      const purs = db.purchases.filter(p => p.supplierId === s.id);
      const total = round2(purs.reduce((a, p) => a + purchaseTotals(p).total, 0));
      return { s, n: purs.length, total, bal: supplierBalance(s.id) };
    }).sort((a, b) => b.bal - a.bal);

    const body = rows.length ? rows.map(r => `
      <tr>
        <td>${esc(r.s.name)}<span class="sub">${esc(r.s.terms || '')}</span></td>
        <td class="mono">${esc(r.s.phone || '—')}</td>
        <td class="mono">${num(r.n)}</td>
        <td class="mono">${money(r.total)}</td>
        <td class="mono">${r.bal > 0.01 ? '<b style="color:var(--red)">' + money(r.bal) + '</b>' : '<span class="badge b-green">مسدد</span>'}</td>
        <td class="no-print">
          <button class="btn btn-sm btn-ghost" onclick="supplierStatement('${r.s.id}')">كشف حساب</button>
          ${can('create_payment') && r.bal > 0.01 ? `<button class="btn btn-sm btn-ghost" onclick="supplierPaymentModal('${r.s.id}')">صرف دفعة</button>` : ''}
        </td>
      </tr>`).join('') : emptyRow(6, 'لا يوجد موردون');

    const totalAp = round2(db.suppliers.reduce((s, x) => s + supplierBalance(x.id), 0));
    return `
    <div class="page-head">
      <div><h2>الموردون</h2><p>${num(db.suppliers.length)} مورد — إجمالي المستحق ${money0(totalAp)}</p></div>
      <div class="head-actions">${can('view_suppliers') ? '<button class="btn btn-ghost" onclick="newSupplierModal()">+ مورد جديد</button>' : ''}</div>
    </div>
    <div class="panel">
      <div class="tbl-scroll"><table class="tbl">
        <thead><tr><th>المورد</th><th>الهاتف</th><th>فواتير المشتريات</th><th>إجمالي التوريدات</th><th>المستحق له</th><th class="no-print"></th></tr></thead>
        <tbody>${body}</tbody>
        <tfoot><tr><td colspan="4">إجمالي المستحق للموردين</td><td class="mono">${money(totalAp)}</td><td></td></tr></tfoot>
      </table></div>
    </div>`;
  }
};

function supplierStatement(sid) {
  const s = supplier(sid);
  const items = [];
  db.purchases.filter(p => p.supplierId === sid).forEach(p => items.push({
    date: p.date, at: p.at, label: 'فاتورة مشتريات ' + p.no, debit: 0, credit: purchaseTotals(p).total
  }));
  db.supplierPayments.filter(r => r.supplierId === sid).forEach(r => items.push({
    date: r.date, at: r.at, label: 'دفعة ' + r.no + ' (' + METHOD_NAME[r.method] + ')', debit: r.amount, credit: 0
  }));
  items.sort((a, b) => String(a.date + a.at).localeCompare(String(b.date + b.at)));
  let run = 0;
  const rows = items.map(it => {
    run += it.credit - it.debit;
    return `<tr>
      <td class="mono">${dmy(it.date)}</td>
      <td>${esc(it.label)}</td>
      <td class="mono">${it.credit ? money(it.credit) : '—'}</td>
      <td class="mono">${it.debit ? money(it.debit) : '—'}</td>
      <td class="mono"><b>${money(run)}</b></td>
    </tr>`;
  }).join('') || emptyRow(5, 'لا توجد حركات على هذا المورد');

  openModal('كشف حساب مورد — ' + esc(s.name), `
    <div class="note">المستحق للمورد: <b>${money(supplierBalance(sid))}</b> — شروط السداد: ${esc(s.terms || '—')}</div>
    <div class="stmt"><table class="tbl">
      <thead><tr><th>التاريخ</th><th>الحركة</th><th>دائن (توريد)</th><th>مدين (سداد)</th><th>الرصيد</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>`,
    `<button class="btn btn-ghost" onclick="closeModal()">إغلاق</button>`, { wide: true });
}

/* ======================= receipts & payments ======================= */
function createReceiptRecord(customerId, amount, method, date, allocations, note) {
  db.counters.receipt += 1;
  const rec = {
    id: uid('r'), no: 'REC-' + pad(db.counters.receipt, 4), date, customerId,
    amount: round2(amount), method, allocations, note: note || '',
    user: me().id, at: new Date().toISOString()
  };
  db.receipts.push(rec);
  logOp('تحصيل دفعة', rec.no + ' — ' + customer(customerId).name + ' — ' + money(rec.amount) + ' (' + METHOD_NAME[method] + ')');
  return rec;
}
function createPaymentRecord(supplierId, amount, method, date, allocations, note) {
  db.counters.payment += 1;
  const pay = {
    id: uid('sp'), no: 'PAY-' + pad(db.counters.payment, 4), date, supplierId,
    amount: round2(amount), method, allocations, note: note || '',
    user: me().id, at: new Date().toISOString()
  };
  db.supplierPayments.push(pay);
  logOp('صرف دفعة لمورد', pay.no + ' — ' + supplier(supplierId).name + ' — ' + money(pay.amount));
  return pay;
}

function receiptModal(customerId, invoiceId) {
  if (!requireCap('create_receipt')) return;
  const custs = db.customers.map(c => `<option value="${c.id}" ${c.id === customerId ? 'selected' : ''}>${esc(c.name)} — مستحق ${money(customerBalance(c.id))}</option>`).join('');
  openModal('تحصيل دفعة من عميل', `
    <div class="form-row-3">
      <div class="field"><label>العميل</label><select id="rc-cust" onchange="refreshReceiptInvoices(this.value)">${custs}</select></div>
      <div class="field"><label>التاريخ</label><input id="rc-date" type="date" value="${today()}"></div>
      <div class="field"><label>طريقة الدفع</label>
        <select id="rc-method">
          <option value="cash">نقدي</option><option value="bank">تحويل بنكي</option>
          <option value="wallet">محفظة إلكترونية</option><option value="cheque">شيك</option>
        </select>
      </div>
    </div>
    <div id="rc-invoices">${receiptInvoicesHtml(customerId || (db.customers[0] || {}).id, invoiceId)}</div>
    <div class="field"><label>ملاحظة</label><input id="rc-note" placeholder="اختياري"></div>
    <div class="calc"><span>إجمالي التحصيل</span><b id="rc-total">0 ج.م</b></div>
    <div id="modal-err" class="form-error"></div>`,
    `<button class="btn" onclick="saveReceipt()">تسجيل التحصيل</button>
     <button class="btn btn-ghost" onclick="closeModal()">إلغاء</button>`, { wide: true });
  setTimeout(updateReceiptTotal, 50);
}

function receiptInvoicesHtml(customerId, invoiceId) {
  const open = db.invoices.filter(i => i.customerId === customerId && invoiceState(i) !== 'paid' && invoiceState(i) !== 'cancelled');
  if (!open.length) return '<div class="note ok">لا توجد فواتير مستحقة على هذا العميل — الحساب مسدد بالكامل.</div>';
  const rows = open.sort((a, b) => String(a.date).localeCompare(String(b.date))).map(i => {
    const rem = invoiceRemaining(i);
    const val = invoiceId && i.id === invoiceId ? rem : (invoiceId ? 0 : rem);
    return `<tr>
      <td class="mono">${i.no}<span class="sub">${dmy(i.date)}</span></td>
      <td class="mono">${money(invoiceTotals(i).total)}</td>
      <td class="mono">${money(rem)}</td>
      <td><input type="number" min="0" max="${rem}" step="1" value="${val}" data-inv="${i.id}" data-max="${rem}"
        oninput="updateReceiptTotal()" style="width:110px;padding:6px 8px;border:1px solid var(--line);border-radius:6px"></td>
    </tr>`;
  }).join('');
  return `<table class="tbl" style="margin-bottom:8px">
    <thead><tr><th>الفاتورة</th><th>الإجمالي</th><th>المتبقي</th><th>المبلغ المحصل</th></tr></thead>
    <tbody>${rows}</tbody></table>`;
}

function refreshReceiptInvoices(customerId) {
  const el = document.getElementById('rc-invoices');
  if (el) el.innerHTML = receiptInvoicesHtml(customerId);
  updateReceiptTotal();
}

function updateReceiptTotal() {
  let total = 0;
  document.querySelectorAll('#rc-invoices input[data-inv]').forEach(inp => {
    const max = Number(inp.dataset.max || 0);
    let v = Number(inp.value || 0);
    if (v < 0) v = 0;
    if (v > max) { v = max; inp.value = max; }
    total += v;
  });
  const el = document.getElementById('rc-total');
  if (el) el.textContent = money(total);
}

function saveReceipt() {
  const customerId = document.getElementById('rc-cust').value;
  const date = document.getElementById('rc-date').value || today();
  const method = document.getElementById('rc-method').value;
  const note = (document.getElementById('rc-note').value || '').trim();
  const allocations = [];
  document.querySelectorAll('#rc-invoices input[data-inv]').forEach(inp => {
    const v = round2(Number(inp.value || 0));
    if (v > 0) allocations.push({ invoiceId: inp.dataset.inv, amount: v });
  });
  const total = round2(allocations.reduce((s, a) => s + a.amount, 0));
  if (!(total > 0)) { modalError('أدخل مبلغاً أكبر من صفر على فاتورة واحدة على الأقل'); return; }
  createReceiptRecord(customerId, total, method, date, allocations, note);
  save(); closeModal(); render();
}

function supplierPaymentModal(supplierId, purchaseId) {
  if (!requireCap('create_payment')) return;
  const sups = db.suppliers.map(s => `<option value="${s.id}" ${s.id === supplierId ? 'selected' : ''}>${esc(s.name)} — مستحق ${money(supplierBalance(s.id))}</option>`).join('');
  openModal('صرف دفعة لمورد', `
    <div class="form-row-3">
      <div class="field"><label>المورد</label><select id="sp-sup" onchange="refreshPaymentPurchases(this.value)">${sups}</select></div>
      <div class="field"><label>التاريخ</label><input id="sp-date" type="date" value="${today()}"></div>
      <div class="field"><label>طريقة الدفع</label>
        <select id="sp-method"><option value="bank">تحويل بنكي</option><option value="cash">نقدي</option><option value="cheque">شيك</option></select>
      </div>
    </div>
    <div id="sp-purchases">${paymentPurchasesHtml(supplierId || (db.suppliers[0] || {}).id, purchaseId)}</div>
    <div class="field"><label>ملاحظة</label><input id="sp-note" placeholder="اختياري"></div>
    <div class="calc"><span>إجمالي الصرف</span><b id="sp-total">0 ج.م</b></div>
    <div id="modal-err" class="form-error"></div>`,
    `<button class="btn" onclick="savePayment()">تسجيل الصرف</button>
     <button class="btn btn-ghost" onclick="closeModal()">إلغاء</button>`, { wide: true });
  setTimeout(updatePaymentTotal, 50);
}

function paymentPurchasesHtml(supplierId, purchaseId) {
  const open = db.purchases.filter(p => p.supplierId === supplierId && purchaseRemaining(p) > 0.01);
  if (!open.length) return '<div class="note ok">لا توجد فواتير مستحقة على هذا المورد.</div>';
  const rows = open.sort((a, b) => String(a.date).localeCompare(String(b.date))).map(p => {
    const rem = purchaseRemaining(p);
    const val = purchaseId && p.id === purchaseId ? rem : (purchaseId ? 0 : rem);
    return `<tr>
      <td class="mono">${p.no}<span class="sub">${dmy(p.date)}</span></td>
      <td class="mono">${money(purchaseTotals(p).total)}</td>
      <td class="mono">${money(rem)}</td>
      <td><input type="number" min="0" max="${rem}" step="1" value="${val}" data-pur="${p.id}" data-max="${rem}"
        oninput="updatePaymentTotal()" style="width:110px;padding:6px 8px;border:1px solid var(--line);border-radius:6px"></td>
    </tr>`;
  }).join('');
  return `<table class="tbl" style="margin-bottom:8px">
    <thead><tr><th>فاتورة المشتريات</th><th>الإجمالي</th><th>المتبقي</th><th>المبلغ المسدد</th></tr></thead>
    <tbody>${rows}</tbody></table>`;
}
function refreshPaymentPurchases(supplierId) {
  const el = document.getElementById('sp-purchases');
  if (el) el.innerHTML = paymentPurchasesHtml(supplierId);
  updatePaymentTotal();
}
function updatePaymentTotal() {
  let total = 0;
  document.querySelectorAll('#sp-purchases input[data-pur]').forEach(inp => {
    const max = Number(inp.dataset.max || 0);
    let v = Number(inp.value || 0);
    if (v < 0) v = 0;
    if (v > max) { v = max; inp.value = max; }
    total += v;
  });
  const el = document.getElementById('sp-total');
  if (el) el.textContent = money(total);
}
function savePayment() {
  const supplierId = document.getElementById('sp-sup').value;
  const date = document.getElementById('sp-date').value || today();
  const method = document.getElementById('sp-method').value;
  const note = (document.getElementById('sp-note').value || '').trim();
  const allocations = [];
  document.querySelectorAll('#sp-purchases input[data-pur]').forEach(inp => {
    const v = round2(Number(inp.value || 0));
    if (v > 0) allocations.push({ purchaseId: inp.dataset.pur, amount: v });
  });
  const total = round2(allocations.reduce((s, a) => s + a.amount, 0));
  if (!(total > 0)) { modalError('أدخل مبلغاً أكبر من صفر على فاتورة واحدة على الأقل'); return; }
  createPaymentRecord(supplierId, total, method, date, allocations, note);
  save(); closeModal(); render();
}

VIEWS.payments = {
  cap: 'view_payments',
  render() {
    const mStart = monthStart(0);
    const recs = db.receipts.slice().sort((a, b) => String(b.date + b.no).localeCompare(String(a.date + a.no)));
    const pays = db.supplierPayments.slice().sort((a, b) => String(b.date + b.no).localeCompare(String(a.date + a.no)));
    const monthIn = round2(recs.filter(r => r.date >= mStart).reduce((s, r) => s + r.amount, 0));
    const monthOut = round2(pays.filter(p => p.date >= mStart).reduce((s, p) => s + p.amount, 0));

    const recRows = recs.length ? recs.map(r => `
      <tr>
        <td class="mono">${r.no}</td>
        <td class="mono">${dmy(r.date)}</td>
        <td>${esc(customer(r.customerId).name)}</td>
        <td>${esc(METHOD_NAME[r.method])}</td>
        <td class="mono">${money(r.amount)}</td>
        <td class="mono">${(r.allocations || []).map(a => (invoiceById(a.invoiceId) || {}).no || '').filter(Boolean).join('، ')}</td>
        <td>${esc(userOf(r.user).name)}</td>
      </tr>`).join('') : emptyRow(7, 'لا توجد إيصالات تحصيل');

    const payRows = pays.length ? pays.map(p => `
      <tr>
        <td class="mono">${p.no}</td>
        <td class="mono">${dmy(p.date)}</td>
        <td>${esc(supplier(p.supplierId).name)}</td>
        <td>${esc(METHOD_NAME[p.method])}</td>
        <td class="mono">${money(p.amount)}</td>
        <td>${esc(userOf(p.user).name)}</td>
      </tr>`).join('') : emptyRow(6, 'لا توجد مدفوعات للموردين');

    return `
    <div class="page-head">
      <div><h2>التحصيلات والمدفوعات</h2><p>إيصالات العملاء ومدفوعات الموردين — ${dmy(today())}</p></div>
      <div class="head-actions">
        ${can('create_receipt') ? '<button class="btn btn-accent" onclick="receiptModal()">+ تحصيل من عميل</button>' : ''}
        ${can('create_payment') ? '<button class="btn btn-ghost" onclick="supplierPaymentModal()">+ صرف لمورد</button>' : ''}
      </div>
    </div>

    <div class="cards">
      <div class="kpi green"><div class="k-label">تحصيلات الشهر</div><div class="k-value">${money0(monthIn)}</div><div class="k-sub">${num(recs.filter(r => r.date >= mStart).length)} إيصال</div></div>
      <div class="kpi orange"><div class="k-label">مدفوعات الموردين (الشهر)</div><div class="k-value">${money0(monthOut)}</div><div class="k-sub">${num(pays.filter(p => p.date >= mStart).length)} دفعة</div></div>
      <div class="kpi red"><div class="k-label">مستحقات العملاء</div><div class="k-value">${money0(db.invoices.reduce((s, i) => s + invoiceRemaining(i), 0))}</div><div class="k-sub">إجمالي غير المحصل</div></div>
      <div class="kpi"><div class="k-label">مستحقات الموردين</div><div class="k-value">${money0(db.purchases.reduce((s, p) => s + purchaseRemaining(p), 0))}</div><div class="k-sub">إجمالي غير المسدد</div></div>
    </div>

    <div class="panel">
      <div class="panel-head"><h3>إيصالات تحصيل العملاء</h3><span class="muted">${num(recs.length)} إيصال</span></div>
      <div class="tbl-scroll"><table class="tbl">
        <thead><tr><th>الإيصال</th><th>التاريخ</th><th>العميل</th><th>طريقة الدفع</th><th>المبلغ</th><th>الفواتير</th><th>سجّله</th></tr></thead>
        <tbody>${recRows}</tbody>
      </table></div>
    </div>

    <div class="panel">
      <div class="panel-head"><h3>مدفوعات الموردين</h3><span class="muted">${num(pays.length)} دفعة</span></div>
      <div class="tbl-scroll"><table class="tbl">
        <thead><tr><th>الدفعة</th><th>التاريخ</th><th>المورد</th><th>طريقة الدفع</th><th>المبلغ</th><th>سجّلها</th></tr></thead>
        <tbody>${payRows}</tbody>
      </table></div>
    </div>`;
  }
};

/* ======================= users & log ======================= */
VIEWS.users = {
  cap: 'manage_users',
  render() {
    const userRows = db.users.map(u => {
      const ops = db.log.filter(l => l.userId === u.id).length;
      return `<tr>
        <td>${esc(u.name)}</td>
        <td>${roleBadge(u.role)}</td>
        <td class="mono">${esc(u.phone || '—')}</td>
        <td class="mono">${num(ops)}</td>
        <td>${u.id === (me() || {}).id ? '<span class="badge b-blue">الحساب الحالي</span>' : ''}</td>
      </tr>`;
    }).join('');

    const capRows = CAP_LABEL.map(([cap, label]) => `
      <tr>
        <td>${label}</td>
        ${['manager', 'cashier', 'accountant'].map(r => PERMS[r][cap]
          ? '<td class="yes">✓</td>' : '<td class="no">—</td>').join('')}
      </tr>`).join('');

    const logs = db.log.slice(0, 40);
    const logRows = logs.length ? logs.map(l => `
      <div class="log-row">
        <span class="when">${stamp(l.ts)}</span>
        <div><b>${esc(l.action)}</b><span class="sub">${esc(l.details || '')}</span></div>
        <span class="who">${esc(userOf(l.userId).name)} — ${esc(ROLE_NAME[l.role] || '')}</span>
      </div>`).join('') : '<div class="empty">لا توجد عمليات مسجلة</div>';

    return `
    <div class="page-head">
      <div><h2>المستخدمون والصلاحيات</h2><p>${num(db.users.length)} مستخدم — سجل العمليات يحتفظ بآخر ${num(db.log.length)} عملية</p></div>
      <div class="head-actions">
        <button class="btn btn-ghost" onclick="newUserModal()">+ مستخدم</button>
        <button class="btn btn-danger" onclick="resetDemo()">إعادة تعيين البيانات</button>
      </div>
    </div>

    <div class="panel">
      <div class="panel-head"><h3>المستخدمون</h3><span class="muted">كل المستخدمين يستخدمون كلمة المرور التجريبية demo1234</span></div>
      <div class="tbl-scroll"><table class="tbl">
        <thead><tr><th>الاسم</th><th>الدور</th><th>الهاتف</th><th>عدد العمليات</th><th></th></tr></thead>
        <tbody>${userRows}</tbody>
      </table></div>
    </div>

    <div class="panel">
      <div class="panel-head"><h3>مصفوفة الصلاحيات</h3><span class="muted">ما يظهر لكل دور داخل النظام</span></div>
      <div class="tbl-scroll"><table class="matrix">
        <thead><tr><th>الصلاحية</th><th>مدير</th><th>كاشير</th><th>محاسب</th></tr></thead>
        <tbody>${capRows}</tbody>
      </table></div>
    </div>

    <div class="panel">
      <div class="panel-head"><h3>سجل العمليات</h3><span class="muted">أحدث ${num(logs.length)} عملية</span></div>
      <div class="panel-body">${logRows}</div>
    </div>`;
  }
};
