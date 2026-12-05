'use strict';

/* =========================================================
   الشاشات: لوحة التحكم، المبيعات، فاتورة، المشتريات
   ========================================================= */

const VIEWS = {};

/* ======================= dashboard ======================= */
VIEWS.dashboard = {
  cap: 'view_sales',
  render() {
    const mStart = monthStart(0);
    const posted = db.invoices.filter(i => i.status !== 'cancelled');
    const monthInv = posted.filter(i => i.date >= mStart);
    const monthSales = round2(monthInv.reduce((s, i) => s + invoiceTotals(i).total, 0));
    const monthProfit = round2(monthInv.reduce((s, i) => s + invoiceTotals(i).profit, 0));
    const monthReceipts = round2(db.receipts.filter(r => r.date >= mStart).reduce((s, r) => s + r.amount, 0));
    const ar = round2(posted.reduce((s, i) => s + invoiceRemaining(i), 0));
    const ap = round2(db.purchases.reduce((s, p) => s + purchaseRemaining(p), 0));
    const lowList = db.products.filter(isLow).sort((a, b) => (a.qty / Math.max(1, a.min)) - (b.qty / Math.max(1, b.min)));
    const openInv = posted.filter(i => invoiceRemaining(i) > 0.01);
    const overdue = openInv.filter(i => i.date < today(-30));
    const avgInv = monthInv.length ? monthSales / monthInv.length : 0;

    /* last 14 days bars */
    const days = [];
    for (let d = -13; d <= 0; d++) {
      const key = today(d);
      const v = posted.filter(i => i.date === key).reduce((s, i) => s + invoiceTotals(i).total, 0);
      days.push({ key, v });
    }
    const maxDay = Math.max(1, ...days.map(d => d.v));
    const bars = days.map((d, i) => {
      const h = Math.round(d.v / maxDay * 100);
      const dd = d.key.slice(8, 10) + '/' + d.key.slice(5, 7);
      return `<div class="bar ${i === days.length - 1 ? 'today' : ''}" title="${dd}: ${money0(d.v)}">
        <span class="b-val">${d.v ? Math.round(d.v / 1000) + 'k' : ''}</span>
        <div class="b-fill" style="height:${h}%"></div>
        <span class="b-lab">${dd}</span>
      </div>`;
    }).join('');

    /* top items, last 30 days */
    const from = today(-30);
    const agg = {};
    posted.filter(i => i.date >= from).forEach(i => i.lines.forEach(l => {
      const k = l.productId;
      agg[k] = agg[k] || { qty: 0, rev: 0, name: l.name };
      agg[k].qty += l.qty; agg[k].rev += l.qty * l.price;
    }));
    const top = Object.entries(agg).sort((a, b) => b[1].rev - a[1].rev).slice(0, 5);
    const topMax = top.length ? top[0][1].rev : 1;
    const topHtml = top.length ? top.map(([pid, v], idx) => `
      <div class="rank-row">
        <span class="idx">${idx + 1}</span>
        <div>
          <div>${esc(v.name)} <span class="sub">${num(v.qty)} وحدة</span></div>
          <div class="r-bar"><span style="width:${Math.round(v.rev / topMax * 100)}%"></span></div>
        </div>
        <b>${money0(v.rev)}</b>
      </div>`).join('') : '<div class="empty">لا توجد مبيعات في آخر ٣٠ يوم</div>';

    /* payment split last 30 days */
    const rs = db.receipts.filter(r => r.date >= from);
    const byMethod = { cash: 0, bank: 0, wallet: 0, cheque: 0 };
    rs.forEach(r => { byMethod[r.method] = (byMethod[r.method] || 0) + r.amount; });
    const totalMethod = Object.values(byMethod).reduce((a, b) => a + b, 0) || 1;
    const colors = { cash: '#1d7a52', bank: '#25648f', wallet: '#a86a15', cheque: '#5b3f8f' };
    const stack = Object.entries(byMethod).filter(([, v]) => v > 0).map(([k, v]) =>
      `<span style="width:${(v / totalMethod * 100).toFixed(1)}%;background:${colors[k]}" title="${METHOD_NAME[k]}: ${money0(v)}"></span>`).join('');
    const legend = Object.entries(byMethod).filter(([, v]) => v > 0).map(([k, v]) =>
      `<span><i style="background:${colors[k]}"></i>${METHOD_NAME[k]} — ${money0(v)}</span>`).join('') || '<span>لا توجد تحصيلات</span>';

    const lowRows = lowList.slice(0, 6).map(p => `
      <div class="alert-row">
        <div><b>${esc(p.name)}</b><span class="sub">${esc(p.code)} — الحد الأدنى ${num(p.min)} ${esc(p.unit)}</span></div>
        <span class="badge ${p.qty <= 0 ? 'b-red' : 'b-orange'}">${num(p.qty)} ${esc(p.unit)}</span>
      </div>`).join('') || '<div class="empty">كل الأصناف فوق الحد الأدنى</div>';

    const recentRows = posted.slice().sort((a, b) => String(b.date + b.no).localeCompare(String(a.date + a.no))).slice(0, 6).map(i => `
      <tr>
        <td><a href="#/invoice/${i.id}">${i.no}</a></td>
        <td>${esc(customer(i.customerId).name)}</td>
        <td class="mono">${dmy(i.date)}</td>
        <td class="mono">${money(invoiceTotals(i).total)}</td>
        <td>${stateBadge(i)}</td>
      </tr>`).join('') || emptyRow(5, 'لا توجد فواتير');

    return `
    <div class="page-head">
      <div><h2>لوحة التحكم</h2><p>أرقام الشهر الحالي من واقع الفواتير والتحصيلات المسجلة — ${dmy(today())}</p></div>
      <div class="head-actions">
        ${can('create_sales') ? '<button class="btn btn-accent" onclick="newInvoiceModal()">+ فاتورة بيع</button>' : ''}
        <a class="btn btn-ghost" href="#/sales">كل الفواتير</a>
      </div>
    </div>

    <div class="cards">
      <div class="kpi blue"><div class="k-label">مبيعات الشهر</div><div class="k-value">${money0(monthSales)}</div><div class="k-sub">${num(monthInv.length)} فاتورة — متوسط ${money0(avgInv)}</div></div>
      <div class="kpi green"><div class="k-label">تحصيلات الشهر</div><div class="k-value">${money0(monthReceipts)}</div><div class="k-sub">${num(db.receipts.filter(r => r.date >= mStart).length)} إيصال</div></div>
      <div class="kpi red"><div class="k-label">مستحقات لدى العملاء</div><div class="k-value">${money0(ar)}</div><div class="k-sub">${num(openInv.length)} فاتورة غير مسددة</div></div>
      <div class="kpi orange"><div class="k-label">مستحقات للموردين</div><div class="k-value">${money0(ap)}</div><div class="k-sub">${num(db.purchases.filter(p => purchaseRemaining(p) > 0.01).length)} فاتورة مشتريات</div></div>
      <div class="kpi"><div class="k-label">قيمة المخزون (بالتكلفة)</div><div class="k-value">${money0(stockValue())}</div><div class="k-sub">قيمة البيع ${money0(stockRetailValue())}</div></div>
      ${can('see_cost') ? `<div class="kpi purple"><div class="k-label">أرباح تقديرية (الشهر)</div><div class="k-value">${money0(monthProfit)}</div><div class="k-sub">هامش ${monthSales ? (monthProfit / monthSales * 100).toFixed(1) : '0'}%</div></div>` : ''}
      <div class="kpi"><div class="k-label">أصناف تحت الحد الأدنى</div><div class="k-value">${num(lowList.length)}</div><div class="k-sub">من إجمالي ${num(db.products.length)} صنف</div></div>
    </div>

    <div class="grid-2">
      <div class="panel">
        <div class="panel-head"><h3>مبيعات آخر ١٤ يوم</h3><span class="muted">أعلى يوم: ${money0(maxDay)}</span></div>
        <div class="panel-body"><div class="bars">${bars}</div></div>
      </div>
      <div class="panel">
        <div class="panel-head"><h3>أكثر الأصناف مبيعاً</h3><span class="muted">آخر ٣٠ يوم</span></div>
        <div class="panel-body"><div class="rank">${topHtml}</div></div>
      </div>
    </div>

    <div class="grid-2 even">
      <div class="panel">
        <div class="panel-head"><h3>تنبيهات المخزون</h3><a class="muted" href="#/inventory/low">عرض الكل</a></div>
        <div class="panel-body">${lowRows}</div>
      </div>
      <div class="panel">
        <div class="panel-head"><h3>التحصيل حسب طريقة الدفع</h3><span class="muted">آخر ٣٠ يوم</span></div>
        <div class="panel-body">
          <div class="stackbar">${stack}</div>
          <div class="legend">${legend}</div>
          <div style="margin-top:16px;padding-top:14px;border-top:1px solid var(--line-2);font-size:13.5px">
            <div class="alert-row"><span>فواتير متأخرة أكثر من ٣٠ يوم</span><b>${num(overdue.length)} — ${money0(overdue.reduce((s, i) => s + invoiceRemaining(i), 0))}</b></div>
            <div class="alert-row"><span>إجمالي المبيعات المسجلة</span><b>${money0(posted.reduce((s, i) => s + invoiceTotals(i).total, 0))}</b></div>
            <div class="alert-row"><span>إجمالي التحصيلات المسجلة</span><b>${money0(db.receipts.reduce((s, r) => s + r.amount, 0))}</b></div>
          </div>
        </div>
      </div>
    </div>

    <div class="panel">
      <div class="panel-head"><h3>أحدث فواتير البيع</h3><a class="muted" href="#/sales">كل الفواتير</a></div>
      <div class="tbl-scroll"><table class="tbl">
        <thead><tr><th>رقم الفاتورة</th><th>العميل</th><th>التاريخ</th><th>الإجمالي</th><th>الحالة</th></tr></thead>
        <tbody>${recentRows}</tbody>
      </table></div>
    </div>`;
  }
};

/* ======================= sales list ======================= */
let salesFilter = { q: '', state: 'all' };

VIEWS.sales = {
  cap: 'view_sales',
  render() {
    const rows = db.invoices.slice().sort((a, b) => String(b.date + b.no).localeCompare(String(a.date + a.no)))
      .filter(i => {
        const q = salesFilter.q.trim();
        if (q) {
          const hay = (i.no + ' ' + customer(i.customerId).name + ' ' + (i.note || '')).toLowerCase();
          if (!hay.includes(q.toLowerCase())) return false;
        }
        if (salesFilter.state !== 'all' && invoiceState(i) !== salesFilter.state) return false;
        return true;
      });
    const total = round2(rows.reduce((s, i) => s + (i.status === 'cancelled' ? 0 : invoiceTotals(i).total), 0));
    const due = round2(rows.reduce((s, i) => s + invoiceRemaining(i), 0));
    const body = rows.length ? rows.map(i => {
      const t = invoiceTotals(i);
      return `<tr>
        <td><a href="#/invoice/${i.id}">${i.no}</a><span class="sub">${esc(userOf(i.user).name)}</span></td>
        <td>${esc(customer(i.customerId).name)}</td>
        <td class="mono">${dmy(i.date)}</td>
        <td class="mono">${money(t.total)}</td>
        <td class="mono">${invoicePaid(i) > 0.01 ? money(invoicePaid(i)) : '—'}</td>
        <td class="mono">${invoiceRemaining(i) > 0.01 ? '<b style="color:var(--red)">' + money(invoiceRemaining(i)) + '</b>' : '—'}</td>
        <td>${stateBadge(i)}</td>
        <td class="mono no-print">${invoiceState(i) !== 'paid' && invoiceState(i) !== 'cancelled' && can('create_receipt') ? `<button class="btn btn-sm btn-ghost" onclick="receiptModal('${i.customerId}','${i.id}')">تحصيل</button>` : ''}</td>
      </tr>`;
    }).join('') : emptyRow(8, 'لا توجد فواتير مطابقة');

    return `
    <div class="page-head">
      <div><h2>فواتير البيع</h2><p>${num(rows.length)} فاتورة — إجمالي ${money0(total)} — مستحق ${money0(due)}</p></div>
      <div class="head-actions">${can('create_sales') ? '<button class="btn btn-accent" onclick="newInvoiceModal()">+ فاتورة بيع جديدة</button>' : ''}</div>
    </div>
    <div class="panel">
      <div class="toolbar">
        <input type="search" placeholder="ابحث برقم الفاتورة أو العميل" value="${esc(salesFilter.q)}"
          oninput="salesFilter.q=this.value;render()">
        <select onchange="salesFilter.state=this.value;render()">
          <option value="all" ${salesFilter.state === 'all' ? 'selected' : ''}>كل الحالات</option>
          <option value="paid" ${salesFilter.state === 'paid' ? 'selected' : ''}>مسددة</option>
          <option value="partial" ${salesFilter.state === 'partial' ? 'selected' : ''}>سداد جزئي</option>
          <option value="unpaid" ${salesFilter.state === 'unpaid' ? 'selected' : ''}>غير مسددة</option>
          <option value="cancelled" ${salesFilter.state === 'cancelled' ? 'selected' : ''}>ملغاة</option>
        </select>
        <div class="spacer"></div>
        <span class="perm-hint">${can('see_cost') ? 'التكلفة والأرباح ظاهرة لدورك' : 'التكلفة مخفية عن دورك'}</span>
      </div>
      <div class="tbl-scroll"><table class="tbl">
        <thead><tr><th>الفاتورة</th><th>العميل</th><th>التاريخ</th><th>الإجمالي</th><th>المدفوع</th><th>المتبقي</th><th>الحالة</th><th class="no-print"></th></tr></thead>
        <tbody>${body}</tbody>
        <tfoot><tr><td colspan="3">الإجمالي</td><td class="mono">${money(total)}</td><td class="mono">${money(round2(rows.reduce((s, i) => s + invoicePaid(i), 0)))}</td><td class="mono">${money(due)}</td><td colspan="2"></td></tr></tfoot>
      </table></div>
    </div>`;
  }
};

/* ======================= invoice document ======================= */
VIEWS.invoice = {
  cap: 'view_sales',
  render(params) {
    const inv = invoiceById(params[0]);
    if (!inv) return '<div class="panel"><div class="panel-body"><p class="empty">الفاتورة غير موجودة</p></div></div>';
    const t = invoiceTotals(inv);
    const paid = invoicePaid(inv), rem = invoiceRemaining(inv);
    const st = invoiceState(inv);
    const receipts = db.receipts.filter(r => (r.allocations || []).some(a => a.invoiceId === inv.id));
    const stamp = st === 'paid' ? '<span class="stamp">مسددة بالكامل</span>'
      : st === 'cancelled' ? '<span class="stamp void">ملغاة</span>'
        : '<span class="stamp due">متبقي ' + money(rem) + '</span>';

    const rows = inv.lines.map((l, idx) => `
      <tr>
        <td class="mono">${idx + 1}</td>
        <td>${esc(l.name)}<span class="sub">${esc((product(l.productId).code) || '')}</span></td>
        <td class="mono">${num(l.qty)} ${esc(l.unit || product(l.productId).unit || '')}</td>
        <td class="mono">${money(l.price)}</td>
        <td class="mono">${money(l.qty * l.price)}</td>
      </tr>`).join('');

    const payRows = receipts.length ? receipts.map(r => `
      <tr><td><a href="#/payments">${r.no}</a></td><td class="mono">${dmy(r.date)}</td><td>${esc(METHOD_NAME[r.method])}</td>
      <td class="mono">${money((r.allocations || []).filter(a => a.invoiceId === inv.id).reduce((s, a) => s + a.amount, 0))}</td>
      <td>${esc(userOf(r.user).name)}</td></tr>`).join('') : emptyRow(5, 'لا توجد دفعات مسجلة على هذه الفاتورة');

    return `
    <div class="page-head no-print">
      <div><h2>فاتورة بيع ${inv.no}</h2><p>${esc(customer(inv.customerId).name)} — ${dmy(inv.date)} — أنشأها ${esc(userOf(inv.user).name)}</p></div>
      <div class="head-actions">
        ${st !== 'paid' && st !== 'cancelled' && can('create_receipt') ? `<button class="btn btn-accent" onclick="receiptModal('${inv.customerId}','${inv.id}')">تحصيل دفعة</button>` : ''}
        <button class="btn btn-ghost" onclick="printDoc()">طباعة</button>
        ${st !== 'cancelled' && can('cancel_invoice') ? `<button class="btn btn-danger" onclick="cancelInvoice('${inv.id}')">إلغاء الفاتورة</button>` : ''}
        <a class="btn btn-ghost" href="#/sales">رجوع</a>
      </div>
    </div>

    <div class="doc">
      <div class="doc-head">
        <div class="co">
          <b>${esc(COMPANY.name)}</b>
          <span>${esc(COMPANY.activity)}</span>
          <span>${esc(COMPANY.address)}</span>
          <span>هاتف ${esc(COMPANY.phone)} — سجل تجاري ${esc(COMPANY.taxId)}</span>
        </div>
        <div class="doc-title">
          <h3>فاتورة بيع</h3>
          <div class="no">${inv.no}</div>
          ${stamp}
        </div>
      </div>

      <div class="doc-meta">
        <div><span>العميل</span><b>${esc(customer(inv.customerId).name)}</b><span style="margin-top:2px">${esc(customer(inv.customerId).phone || '')} ${customer(inv.customerId).area ? '— ' + esc(customer(inv.customerId).area) : ''}</span></div>
        <div><span>التاريخ</span><b>${dmy(inv.date)}</b><span style="margin-top:2px">${inv.note ? esc(inv.note) : 'بيع أصناف'}</span></div>
      </div>

      <table class="tbl">
        <thead><tr><th>#</th><th>الصنف</th><th>الكمية</th><th>السعر</th><th>الإجمالي</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>

      <div class="totals">
        <div><span>الإجمالي قبل الخصم</span><span class="mono">${money(t.sub)}</span></div>
        ${t.disc ? `<div><span>الخصم</span><span class="mono">- ${money(t.disc)}</span></div>` : ''}
        <div><span>الصافي</span><span class="mono">${money(t.net)}</span></div>
        <div><span>ضريبة القيمة المضافة (${Math.round((inv.taxRate || 0) * 100)}%)</span><span class="mono">${money(t.tax)}</span></div>
        <div class="total"><span>الإجمالي</span><span class="mono">${money(t.total)}</span></div>
        <div class="paid"><span>المسدد</span><span class="mono">${money(paid)}</span></div>
        <div><span>المتبقي</span><span class="mono">${money(rem)}</span></div>
      </div>

      <div class="sign">
        <div>توقيع المستلم</div>
        <div>توقيع البائع — ${esc(userOf(inv.user).name)}</div>
      </div>
      <div class="doc-foot">
        <span>فاتورة تجريبية — بيانات وهمية لا تُستخدم لأي غرض محاسبي حقيقي</span>
        <span>${esc(COMPANY.name)}</span>
      </div>
    </div>

    <div class="panel no-print" style="margin-top:18px">
      <div class="panel-head"><h3>الدفعات المسجلة على الفاتورة</h3><span class="muted">${num(receipts.length)} دفعة</span></div>
      <div class="tbl-scroll"><table class="tbl">
        <thead><tr><th>الإيصال</th><th>التاريخ</th><th>طريقة الدفع</th><th>المبلغ</th><th>سجّلها</th></tr></thead>
        <tbody>${payRows}</tbody>
      </table></div>
    </div>`;
  }
};

/* ======================= new invoice (builder) ======================= */
let builder = null;

function newInvoiceModal() {
  if (!requireCap('create_sales')) return;
  builder = {
    kind: 'sale',
    partyId: (db.customers[0] || {}).id,
    date: today(),
    lines: [],
    discount: 0,
    taxRate: TAX_DEFAULT,
    note: '',
    payNow: false,
    method: 'cash'
  };
  addBuilderLine();
  openModal('فاتورة بيع جديدة', builderHtml(), builderFooter(), { wide: true });
}

function builderHtml() {
  const isSale = builder.kind === 'sale';
  const parties = isSale ? db.customers : db.suppliers;
  const partyOpts = parties.map(c => `<option value="${c.id}" ${c.id === builder.partyId ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
  return `
    <div class="form-row-3">
      <div class="field"><label>${isSale ? 'العميل' : 'المورد'}</label>
        <select id="b-party" onchange="builder.partyId=this.value">${partyOpts}</select>
      </div>
      <div class="field"><label>التاريخ</label><input id="b-date" type="date" value="${builder.date}" onchange="builder.date=this.value"></div>
      <div class="field"><label>ملاحظة</label><input id="b-note" placeholder="اختياري" value="${esc(builder.note)}" oninput="builder.note=this.value"></div>
    </div>

    <div class="line-head">
      <span>الصنف</span><span>الكمية</span><span>${isSale ? 'سعر البيع' : 'سعر الشراء'}</span><span>الإجمالي</span><span></span>
    </div>
    <div class="lines" id="b-lines">${builderLinesHtml()}</div>
    <div style="margin-top:10px"><button class="btn btn-ghost btn-sm" onclick="addBuilderLine()">+ إضافة صنف</button></div>

    <div class="calc">
      <div class="form-row" style="flex:1;min-width:280px">
        <div class="field" style="margin:0">
          <label>خصم (ج.م)</label>
          <input id="b-disc" type="number" min="0" step="1" value="${builder.discount}" oninput="builder.discount=Number(this.value)||0;updateBuilderTotals()">
        </div>
        <div class="field" style="margin:0">
          <label>ضريبة القيمة المضافة</label>
          <select id="b-tax" onchange="builder.taxRate=Number(this.value);updateBuilderTotals()">
            <option value="0" ${builder.taxRate === 0 ? 'selected' : ''}>بدون</option>
            <option value="0.05" ${builder.taxRate === 0.05 ? 'selected' : ''}>٥٪</option>
            <option value="0.14" ${builder.taxRate === 0.14 ? 'selected' : ''}>١٤٪</option>
          </select>
        </div>
      </div>
      <div id="b-totals" style="min-width:240px">${builderTotalsHtml()}</div>
    </div>

    <div style="margin-top:14px;display:flex;gap:14px;align-items:center;flex-wrap:wrap">
      <label style="display:flex;gap:8px;align-items:center;font-size:13.5px">
        <input type="checkbox" id="b-paynow" ${builder.payNow ? 'checked' : ''} onchange="builder.payNow=this.checked">
        ${isSale ? 'تحصيل كامل المبلغ الآن' : 'سداد كامل المبلغ الآن'}
      </label>
      <select id="b-method" onchange="builder.method=this.value" style="padding:8px 10px;border:1px solid var(--line);border-radius:8px">
        <option value="cash" ${builder.method === 'cash' ? 'selected' : ''}>نقدي</option>
        <option value="bank" ${builder.method === 'bank' ? 'selected' : ''}>تحويل بنكي</option>
        <option value="wallet" ${builder.method === 'wallet' ? 'selected' : ''}>محفظة إلكترونية</option>
      </select>
    </div>
    <div id="modal-err" class="form-error"></div>`;
}

function builderLinesHtml() {
  const isSale = builder.kind === 'sale';
  if (!builder.lines.length) return '<div class="empty" style="padding:14px">أضف صنفاً واحداً على الأقل</div>';
  return builder.lines.map((l, i) => {
    const p = product(l.productId);
    const opts = db.products.map(x => {
      const avail = isSale ? ` — متاح ${num(x.qty)}` : '';
      return `<option value="${x.id}" ${x.id === l.productId ? 'selected' : ''}>${esc(x.code)} — ${esc(x.name)}${avail}</option>`;
    }).join('');
    return `<div class="line">
      <select onchange="setLineProduct(${i},this.value)">${opts}</select>
      <input type="number" min="1" step="1" value="${l.qty}" oninput="builder.lines[${i}].qty=Number(this.value)||0;updateBuilderTotals()">
      <input type="number" min="0" step="0.5" value="${l.price}" oninput="builder.lines[${i}].price=Number(this.value)||0;updateBuilderTotals()">
      <span class="lt">${money(l.qty * l.price)}</span>
      <button class="del" onclick="removeBuilderLine(${i})" title="حذف">×</button>
    </div>`;
  }).join('');
}

function builderTotalsHtml() {
  const isSale = builder.kind === 'sale';
  const sub = builder.lines.reduce((s, l) => s + l.qty * l.price, 0);
  const disc = Math.min(builder.discount || 0, sub);
  const net = sub - disc;
  const tax = net * (builder.taxRate || 0);
  const total = net + tax;
  return `
    <div class="totals" style="width:100%">
      <div><span>الإجمالي</span><span class="mono">${money(sub)}</span></div>
      ${disc ? `<div><span>الخصم</span><span class="mono">- ${money(disc)}</span></div>` : ''}
      ${builder.taxRate ? `<div><span>الضريبة</span><span class="mono">${money(tax)}</span></div>` : ''}
      <div class="total"><span>المطلوب</span><span class="mono">${money(total)}</span></div>
      ${isSale && can('see_cost') ? `<div><span>هامش تقديري</span><span class="mono" style="color:var(--green)">${money(net - builder.lines.reduce((s, l) => s + l.qty * (product(l.productId).cost || 0), 0))}</span></div>` : ''}
    </div>`;
}

function builderFooter() {
  return `<button class="btn" onclick="saveBuilder()">حفظ الفاتورة</button>
    <button class="btn btn-ghost" onclick="closeModal()">إلغاء</button>`;
}

function addBuilderLine() {
  const p = db.products[0];
  builder.lines.push({ productId: p.id, qty: 1, price: builder.kind === 'sale' ? p.price : p.cost });
  refreshBuilderLines();
}
function removeBuilderLine(i) {
  builder.lines.splice(i, 1);
  refreshBuilderLines();
}
function setLineProduct(i, pid) {
  const p = product(pid);
  builder.lines[i].productId = pid;
  builder.lines[i].price = builder.kind === 'sale' ? p.price : p.cost;
  refreshBuilderLines();
}
function refreshBuilderLines() {
  const el = document.getElementById('b-lines');
  if (el) el.innerHTML = builderLinesHtml();
  updateBuilderTotals();
}
function updateBuilderTotals() {
  const el = document.getElementById('b-totals');
  if (el) el.innerHTML = builderTotalsHtml();
}

function saveBuilder() {
  const isSale = builder.kind === 'sale';
  const lines = builder.lines.filter(l => l.qty > 0);
  if (!lines.length) { modalError('أضف صنفاً واحداً على الأقل بكمية أكبر من صفر'); return; }
  const pid = document.getElementById('b-party').value;
  const date = document.getElementById('b-date').value || today();

  if (isSale) {
    const need = {};
    lines.forEach(l => { need[l.productId] = (need[l.productId] || 0) + l.qty; });
    for (const k in need) {
      if (need[k] > product(k).qty) {
        modalError('الكمية المطلوبة من «' + product(k).name + '» أكبر من المتاح (' + num(product(k).qty) + ')');
        return;
      }
    }
    if (builder.discount > 0 && !can('discount')) { modalError('لا تملك صلاحية منح خصم'); return; }
    db.counters.invoice += 1;
    const inv = {
      id: uid('inv'), no: 'INV-' + pad(db.counters.invoice, 4), date, customerId: pid,
      lines: lines.map(l => ({
        productId: l.productId, name: product(l.productId).name, unit: product(l.productId).unit,
        qty: l.qty, price: l.price, cost: product(l.productId).cost
      })),
      discount: builder.discount || 0, taxRate: builder.taxRate || 0,
      note: (document.getElementById('b-note').value || '').trim(),
      status: 'posted', user: me().id, at: new Date().toISOString()
    };
    db.invoices.push(inv);
    inv.lines.forEach(l => {
      const p = product(l.productId);
      p.qty -= l.qty;
      db.movements.unshift({
        id: uid('mv'), date, productId: p.id, type: 'out', qty: l.qty, ref: inv.no,
        reason: 'بيع', user: me().id, after: p.qty, at: inv.at
      });
    });
    logOp('إنشاء فاتورة بيع', inv.no + ' — ' + customer(pid).name + ' — ' + money(invoiceTotals(inv).total));
    if (builder.payNow) {
      createReceiptRecord(pid, invoiceTotals(inv).total, builder.method, date, [{ invoiceId: inv.id, amount: invoiceTotals(inv).total }], 'سداد مع الفاتورة');
    }
    save(); closeModal(); location.hash = '#/invoice/' + inv.id; render();
    return;
  }

  /* purchase */
  db.counters.purchase += 1;
  const pur = {
    id: uid('pu'), no: 'PUR-' + pad(db.counters.purchase, 4), date, supplierId: pid,
    lines: lines.map(l => ({ productId: l.productId, name: product(l.productId).name, qty: l.qty, cost: l.price })),
    discount: builder.discount || 0,
    note: (document.getElementById('b-note').value || '').trim(),
    user: me().id, at: new Date().toISOString()
  };
  db.purchases.push(pur);
  pur.lines.forEach(l => {
    const p = product(l.productId);
    p.qty += l.qty;
    db.movements.unshift({
      id: uid('mv'), date, productId: p.id, type: 'in', qty: l.qty, ref: pur.no,
      reason: 'توريد من مورد', user: me().id, after: p.qty, at: pur.at
    });
  });
  logOp('تسجيل فاتورة مشتريات', pur.no + ' — ' + supplier(pid).name + ' — ' + money(purchaseTotals(pur).total));
  if (builder.payNow) {
    createPaymentRecord(pid, purchaseTotals(pur).total, builder.method, date, [{ purchaseId: pur.id, amount: purchaseTotals(pur).total }], 'سداد مع الفاتورة');
  }
  save(); closeModal(); render();
}

/* ======================= purchases ======================= */
VIEWS.purchases = {
  cap: 'view_purchase',
  render() {
    const rows = db.purchases.slice().sort((a, b) => String(b.date + b.no).localeCompare(String(a.date + a.no)));
    const total = round2(rows.reduce((s, p) => s + purchaseTotals(p).total, 0));
    const due = round2(rows.reduce((s, p) => s + purchaseRemaining(p), 0));
    const body = rows.length ? rows.map(p => `
      <tr>
        <td>${p.no}<span class="sub">${esc(userOf(p.user).name)}</span></td>
        <td>${esc(supplier(p.supplierId).name)}</td>
        <td class="mono">${dmy(p.date)}</td>
        <td class="mono">${money(purchaseTotals(p).total)}</td>
        <td class="mono">${money(purchasePaid(p))}</td>
        <td class="mono">${purchaseRemaining(p) > 0.01 ? '<b style="color:var(--red)">' + money(purchaseRemaining(p)) + '</b>' : '—'}</td>
        <td>${purchaseRemaining(p) > 0.01 ? '<span class="badge b-orange">مستحق</span>' : '<span class="badge b-green">مسددة</span>'}</td>
        <td class="no-print">${purchaseRemaining(p) > 0.01 && can('create_payment') ? `<button class="btn btn-sm btn-ghost" onclick="supplierPaymentModal('${p.supplierId}','${p.id}')">صرف دفعة</button>` : ''}</td>
      </tr>`).join('') : emptyRow(8, 'لا توجد فواتير مشتريات');

    return `
    <div class="page-head">
      <div><h2>المشتريات من الموردين</h2><p>${num(rows.length)} فاتورة — إجمالي ${money0(total)} — مستحق ${money0(due)}</p></div>
      <div class="head-actions">${can('create_purchase') ? '<button class="btn btn-accent" onclick="newPurchaseModal()">+ فاتورة مشتريات</button>' : ''}</div>
    </div>
    <div class="panel">
      <div class="tbl-scroll"><table class="tbl">
        <thead><tr><th>الفاتورة</th><th>المورد</th><th>التاريخ</th><th>الإجمالي</th><th>المدفوع</th><th>المتبقي</th><th>الحالة</th><th class="no-print"></th></tr></thead>
        <tbody>${body}</tbody>
        <tfoot><tr><td colspan="3">الإجمالي</td><td class="mono">${money(total)}</td><td class="mono">${money(round2(rows.reduce((s, p) => s + purchasePaid(p), 0)))}</td><td class="mono">${money(due)}</td><td colspan="2"></td></tr></tfoot>
      </table></div>
    </div>
    <div class="note">تسجيل فاتورة مشتريات يزيد كميات المخزون تلقائياً، ويُضاف المبلغ إلى رصيد المورد لحين سداد الدفعات.</div>`;
  }
};

function newPurchaseModal() {
  if (!requireCap('create_purchase')) return;
  builder = {
    kind: 'purchase',
    partyId: (db.suppliers[0] || {}).id,
    date: today(),
    lines: [],
    discount: 0,
    taxRate: 0,
    note: '',
    payNow: false,
    method: 'bank'
  };
  const p = db.products[0];
  builder.lines.push({ productId: p.id, qty: 10, price: p.cost });
  openModal('فاتورة مشتريات جديدة', builderHtml(), builderFooter(), { wide: true });
}
