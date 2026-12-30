/* ---------- bell: bills left unpaid, bills just paid, dishes waiting for a price ----------
   The number on the bell counts what needs someone: tables waiting to pay, unpaid tables open a long time,
   dishes waiting for a price, and bills paid since this device last opened the list. A bill paid on another
   device also pops a short message under the bell. */
const BELL_SEEN = 'fd.bellSeen', LONG_OPEN = 60; // minutes before an open table counts as a bill left unpaid
let bellSeen = 0, bellTop = null, bellTimer = null;
try { bellSeen = Number(localStorage.getItem(BELL_SEEN)) || 0; } catch { /* private mode */ }
const minsSince = s => Math.max(0, Math.floor((Date.now() - toDate(s)) / 60000));
const agoTxt = m => m < 1 ? 'เพิ่งเปิด' : m < 60 ? `${m} นาที` : `${Math.floor(m / 60)} ชม.${m % 60 ? ' ' + (m % 60) + ' นาที' : ''}`;
function bellItems() {
  const due = S.tables.filter(t => t.status === 'busy' && t.order.length).map(t => {
    const total = calc(t.order, t.discount).total, open = minsSince(t.openedAt);
    return { t, total, open, waiting: !!t.checked, long: open >= LONG_OPEN };
  }).sort((a, b) => (b.waiting - a.waiting) || (b.open - a.open));
  const wait = can('menu') ? S.menu.filter(m => m.pending) : [];
  const fresh = (S.paid || []).filter(b => b.id > bellSeen);
  return { due, wait, fresh };
}
function bellUpdate() {
  if (!ME) return;
  const { due, wait, fresh } = bellItems();
  const n = due.filter(d => d.waiting || d.long).length + wait.length + fresh.length;
  $('bellDot').textContent = n > 99 ? '99+' : n;
  $('bellDot').classList.toggle('hidden', !n);
  $('bellBtn').title = n ? `แจ้งเตือน ${n} รายการ` : 'ไม่มีแจ้งเตือนใหม่';
  // a bill paid on another device: say so (not on the first load, not for bills paid here)
  const top = (S.paid || [])[0];
  if (bellTop !== null && top && top.id > bellTop && top.by !== ME.name) bellToast(top);
  bellTop = top ? top.id : (bellTop ?? 0);
  if (!$('bellPop').classList.contains('hidden')) renderBell();
}
function bellToast(b) {
  $('bellToast').innerHTML = `<span class="bt-ic">${icon('check')}</span><span><b>โต๊ะ ${esc(b.table)} ชำระแล้ว ฿${baht(b.total)}</b>
    <small>${METHODS[b.method] || ''}${b.by ? ' · ' + esc(b.by) : ''} · ${toDate(b.at).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })}</small></span>`;
  $('bellToast').classList.remove('hidden', 'out');
  clearTimeout(bellTimer);
  bellTimer = setTimeout(() => { $('bellToast').classList.add('out'); setTimeout(() => $('bellToast').classList.add('hidden'), 300); }, 5000);
}
function renderBell() {
  const { due, wait } = bellItems();
  const paid = S.paid || [];
  const sec = (title, n, body, empty) => `<section><h3>${title}${n ? `<span>${n}</span>` : ''}</h3>${body || `<p class="bp-empty">${empty}</p>`}</section>`;
  $('bellPop').innerHTML = `<div class="bp-head"><b>แจ้งเตือน</b><button type="button" class="bp-x" id="bellClose" aria-label="ปิด">${icon('close')}</button></div>
    <div class="bp-body">
    ${sec('บิลค้าง / รอชำระ', due.length, due.map(d => `<button type="button" class="bp-item ${d.waiting ? 'warn' : d.long ? 'late' : ''}" data-bt="${d.t.id}">
        <span class="bp-ic">${icon(d.waiting ? 'receipt' : 'clock')}</span>
        <span class="bp-txt"><b>โต๊ะ ${esc(d.t.name)} ${d.waiting ? 'เช็คบิลแล้ว รอชำระ' : d.long ? 'บิลค้าง' : 'กำลังทาน'}</b>
          <small>฿${baht(d.total)} · เปิดมา ${agoTxt(d.open)}</small></span>${icon('next')}</button>`).join(''), 'ไม่มีบิลค้าง')}
    ${wait.length ? sec('เมนูรออนุมัติราคา', wait.length, wait.map(m => `<button type="button" class="bp-item warn" data-bm="1">
        <span class="bp-ic">${icon('bell')}</span><span class="bp-txt"><b>${esc(m.name)}</b><small>฿${baht(m.price)}${m.by ? ' · เพิ่มโดย ' + esc(m.by) : ''}</small></span>${icon('next')}</button>`).join('')) : ''}
    ${sec('ชำระแล้วล่าสุด', 0, paid.map(b => `<button type="button" class="bp-item ok${b.id > bellSeen ? ' new' : ''}" data-bb="${b.id}" aria-label="ดูบิล #${billNo(b)} โต๊ะ ${esc(b.table)}">
        <span class="bp-ic">${icon('check')}</span>
        <span class="bp-txt"><b>โต๊ะ ${esc(b.table)} ชำระแล้ว ฿${baht(b.total)}</b>
          <small>${METHODS[b.method] || ''} · ${toDate(b.at).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })}${b.by ? ' · ' + esc(b.by) : ''} · บิล #${billNo(b)}</small></span>${icon('next')}</button>`).join(''), 'ยังไม่มีบิลที่ชำระวันนี้')}
    </div>`;
  $('bellClose').onclick = closeBell;
  $('bellPop').querySelectorAll('[data-bt]').forEach(x => x.onclick = () => { closeBell(); showTab('tables'); openTable(Number(x.dataset.bt)); });
  $('bellPop').querySelectorAll('[data-bm]').forEach(x => x.onclick = () => { closeBell(); showTab('menu'); });
  // a paid bill: its dishes and totals in the bill sheet, with reprint (and void etc. for those allowed)
  $('bellPop').querySelectorAll('[data-bb]').forEach(x => x.onclick = async () => {
    const d = await act(`bill&no=${x.dataset.bb}`);
    if (!d) return;
    closeBell();
    // the sheet's buttons look the bill up in the report list
    if (!report.bills.some(b => b.no === d.bill.no)) report.bills.push(d.bill);
    viewBill(d.bill);
  });
}
function openBell() {
  renderBell();
  $('bellPop').classList.remove('hidden');
  $('bellBtn').setAttribute('aria-expanded', 'true');
  // the paid bills are now seen; they stay listed, only the count drops
  const top = (S.paid || [])[0];
  if (top && top.id > bellSeen) { bellSeen = top.id; try { localStorage.setItem(BELL_SEEN, bellSeen); } catch { /* private mode */ } }
  bellUpdate(); renderBell();
}
function closeBell() { $('bellPop').classList.add('hidden'); $('bellBtn').setAttribute('aria-expanded', 'false'); }
$('bellBtn').onclick = e => { e.stopPropagation(); $('bellPop').classList.contains('hidden') ? openBell() : closeBell(); };
$('bellToast').onclick = () => { $('bellToast').classList.add('hidden'); openBell(); };
document.addEventListener('click', e => { if (!$('bellPop').contains(e.target) && e.target !== $('bellBtn')) closeBell(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeBell(); });
