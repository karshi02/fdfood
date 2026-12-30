/* ---------- table modal ---------- */
// cashIn / xferIn survive re-renders, so another device's change doesn't wipe the amount the cashier typed
// resvTime / resvPax likewise keep a picked booking time and head count across the 3-second sync re-render
// curQ keeps the menu search across the re-render that follows each tap on a dish
// draft: the order sheet is showing for a table that isn't open yet; the first dish opens it on the server
// opening: guests, dine-in/takeaway and (owner only) the open time, sent along with the first dish
// orderAt / payAt: the owner's back-dated order and payment times; '' means now
// slip: photo of the customer's transfer slip (data: URL), optional
let cur = null, curCat = '', curQ = '', payMethod = 'cash', cashIn = '', xferIn = '', resvTime = '', draft = false, slip = '';
let opening = { pax: '', takeaway: false, opened: '' }, orderAt = '', payAt = '', resvPax = '';
// payView: the pay screen is showing instead of the order (as in POS-mongky); paidInfo: the "paid" screen after it
// paying: a pay request is in flight, so a second tap can't send another one
let payView = false, paidInfo = null, paying = false;
// openPane: the free table's sheet shows "เปิดโต๊ะ" or "จองโต๊ะ", picked on a left / right switch
let openPane = 'open';
// cartOpen: the order list pulled up over the menu (null: decide on first render — open when the table has dishes)
let cartOpen = null;
// datetime-local wants local time; toISOString() alone is UTC, 7 hours behind in Bangkok
const nowLocal = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
// what every dish carries: it opens the table if it's the first one (the server ignores the opening fields otherwise)
const dishExtra = () => ({ pax: Number(opening.pax) || null, takeaway: opening.takeaway ? 1 : 0, opened: isOwner() ? opening.opened : '', at: isOwner() ? orderAt : '' });
function openTable(id, asDraft) {
  cur = id; draft = !!asDraft; curCat = ''; curQ = ''; payMethod = 'cash'; cashIn = ''; xferIn = ''; resvTime = ''; orderAt = ''; payAt = ''; slip = ''; resvPax = ''; payView = false; paidInfo = null; openPane = 'open'; cartOpen = null;
  const t = S.tables.find(x => x.id === id);
  // guests start at 1 (a booking's head count when there is one); − / + or typing changes it
  opening = { pax: t && t.resv ? String(t.resv.pax || 1) : '1', takeaway: false, opened: '' };
  showSheet(); renderModal();
}
// the table sheet springs up from the bottom when it opens and slides back down when it closes
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function showSheet() {
  const m = $('modal');
  if (!m.classList.contains('hidden') && !m.classList.contains('closing')) return; // already open: a table switch
  m.classList.remove('hidden', 'closing');
  if (calm()) return;
  m.classList.remove('opening'); void m.offsetWidth; m.classList.add('opening');
  m.querySelector('.sheet').addEventListener('animationend', () => m.classList.remove('opening'), { once: true });
}
function hideSheet() {
  const m = $('modal');
  if (m.classList.contains('hidden') || calm()) return m.classList.add('hidden');
  m.classList.remove('opening'); m.classList.add('closing');
  m.querySelector('.sheet').addEventListener('animationend', () => {
    // opened again while it was going down: leave it open
    if (m.classList.contains('closing')) m.classList.replace('closing', 'hidden');
  }, { once: true });
}
function closeModal() {
  payView = false; paidInfo = null;
  // leaving an open table with nothing ordered frees it again; quiet, since another device may have just added a dish
  const t = S.tables.find(x => x.id === cur);
  if (t && t.status === 'busy' && !t.order.length && !t.guestOpen) fetch('api.php?a=cancel_open', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ table: t.id }) })
    .then(r => r.json()).then(d => d.tables && apply(d)).catch(() => {});
  cur = null; draft = false; hideSheet();
}
$('modal').onclick = e => { if (e.target.id === 'modal') closeModal(); };
document.addEventListener('keydown', e => { if (e.key === 'Escape' && cur) closeModal(); });

// guest count: type it, or − / +
function paxField(id, v) {
  return `<div class="paxpick" data-for="${id}">
    <div class="paxstep"><button type="button" class="paxbtn" data-step="-1" aria-label="ลดจำนวนคน">−</button>
      <input id="${id}" type="number" min="1" max="999" inputmode="numeric" placeholder="เช่น 4" value="${esc(v)}">
      <button type="button" class="paxbtn" data-step="1" aria-label="เพิ่มจำนวนคน">+</button></div></div>`;
}
function bindPax() {
  document.querySelectorAll('.paxpick').forEach(box => {
    const inp = $(box.dataset.for);
    box.querySelectorAll('[data-step]').forEach(b => b.onclick = () => {
      inp.value = Math.min(999, Math.max(1, (Math.floor(Number(inp.value)) || 0) + Number(b.dataset.step)));
      inp.dispatchEvent(new Event('input'));
    });
  });
}

function renderModal() {
  const t = S.tables.find(x => x.id === cur);
  if (!t) return closeModal();
  const stLabel = paidInfo ? 'ชำระแล้ว' : t.status === 'free' ? 'ว่าง' : t.status === 'resv' ? 'จองไว้' : t.checked ? 'รอชำระ' : 'กำลังทาน';
  const stCls = t.status === 'busy' && t.checked ? 'checked' : t.status;
  $('mdTitle').innerHTML = `<button class="mback" id="mdBack" type="button" title="กลับ">${icon('back')}</button>
    ${icon('table', 'mtico')}<span class="mtt"><b>โต๊ะ ${esc(t.name)}</b><small class="mstat ${stCls}"><i></i>${stLabel}</small></span>
    ${t.status === 'busy' && S.settings.qr_pin === '1' && t.pin ? `<span class="mpin" title="ให้ลูกค้าใส่ตอนสั่งผ่าน QR">รหัสโต๊ะ <b>${esc(t.pin)}</b></span>` : ''}`;
  $('mdTools').innerHTML = (t.status === 'busy' ? `<button class="mtool" id="move" type="button">${icon('swap')}<span>ย้าย / รวมโต๊ะ</span></button>` : '')
    + `<button class="mtool close" id="mdClose" type="button">${icon('close')}<span>ปิด</span></button>`;
  $('mdClose').onclick = closeModal;
  $('mdBack').onclick = closeModal;
  if ($('move')) $('move').onclick = () => moveTable(t);
  const b = $('mdBody');
  b.onclick = null;
  if (paidInfo) return renderPaid(b);
  // someone else closed the table meanwhile: back to the normal sheet
  if (payView && t.status === 'busy' && t.order.length) return renderPay(t, b);
  payView = false;

  if (t.status !== 'busy' && !draft) {
    const r = t.resv || { time: '', pax: 1 };
    const right = openPane === 'resv';
    b.innerHTML = `<div class="oseg${right ? ' right' : ''}" role="tablist" aria-label="เปิดโต๊ะหรือจองโต๊ะ">
      <span class="oseg-ind" aria-hidden="true"></span>
      <button type="button" role="tab" id="segOpen" aria-selected="${!right}" aria-controls="paneOpen" data-pane="open">${icon('cloche')}<span>เปิดโต๊ะ</span></button>
      <button type="button" role="tab" id="segResv" aria-selected="${right}" aria-controls="paneResv" data-pane="resv">${icon('calendar')}<span>${t.status === 'resv' ? 'ข้อมูลการจอง' : 'จองโต๊ะ'}</span></button>
    </div>
    <div class="card openform${right ? ' hidden' : ''}" id="paneOpen" role="tabpanel" aria-labelledby="segOpen">
      <div class="row">
        <div><label for="oPax">จำนวนลูกค้า (คน)</label>${paxField('oPax', opening.pax)}</div>
        ${isOwner() ? `<div><label>วัน-เวลาเปิดโต๊ะ <small class="muted">(เว้นว่าง = ตอนนี้)</small></label>${calField('oOpened', opening.opened, { time: true, empty: 'เวลาตอนนี้' })}</div>` : ''}
      </div>
      <div class="chips" role="radiogroup" aria-label="ทานที่ร้านหรือสั่งกลับบ้าน">
        <button class="chip ${opening.takeaway ? '' : 'on'}" data-ta="0" type="button" role="radio" aria-checked="${!opening.takeaway}">ทานที่ร้าน</button>
        <button class="chip ${opening.takeaway ? 'on' : ''}" data-ta="1" type="button" role="radio" aria-checked="${opening.takeaway}">สั่งกลับบ้าน</button>
      </div>
      <div class="actions"><button class="btn brand" id="open" type="button">${icon('cloche')}<span>เปิดโต๊ะ / เริ่มสั่งอาหาร</span></button>
        <button class="btn ok" id="openQr" type="button">${icon('qr')}<span>เปิดให้ลูกค้าสแกนสั่ง</span></button></div>
    </div>
    <div class="card resvform${right ? '' : ' hidden'}" id="paneResv" role="tabpanel" aria-labelledby="segResv">
      <div class="row">
        <div><label>วัน-เวลา</label>${calField('rTime', resvTime || String(r.time || nowLocal()).replace(' ', 'T').slice(0, 16), { time: true, future: true })}</div>
        <div><label for="rPax">จำนวนคน</label>${paxField('rPax', resvPax || r.pax)}</div>
      </div>
      <div class="actions">
        <button class="btn brand" id="rSave">${t.status === 'resv' ? 'บันทึกการจอง' : 'จองโต๊ะ'}</button>
        ${t.status === 'resv' ? '<button class="btn danger" id="rCancel">ยกเลิกการจอง</button>' : ''}
      </div></div>`;
    // the switch: the circle slides over, the other form slides in from its side
    b.querySelectorAll('[data-pane]').forEach(x => x.onclick = () => {
      if (openPane === x.dataset.pane) return;
      openPane = x.dataset.pane; renderModal();
      const p = $(openPane === 'resv' ? 'paneResv' : 'paneOpen'), dir = openPane === 'resv' ? 'in-r' : 'in-l';
      if (!calm()) { p.classList.add(dir); p.addEventListener('animationend', () => p.classList.remove(dir), { once: true }); }
    });
    $('oPax').oninput = e => { opening.pax = e.target.value; };
    bindPax();
    if ($('oOpened')) $('oOpened').oninput = e => { opening.opened = e.target.value; };
    b.querySelectorAll('[data-ta]').forEach(x => x.onclick = () => { opening.takeaway = x.dataset.ta === '1'; renderModal(); });
    $('rTime').oninput = e => { resvTime = e.target.value; };
    $('rPax').oninput = e => { resvPax = e.target.value; };
    $('rSave').onclick = async () => {
      const pax = Number($('rPax').value);
      if (!(pax >= 1)) { alert('ใส่จำนวนคนที่จอง'); return $('rPax').focus(); }
      if (await act('resv_save', { table: t.id, time: $('rTime').value.replace('T', ' '), pax })) {
        closeModal(); toast(`${t.status === 'resv' ? 'แก้การจอง' : 'จอง'}โต๊ะ ${t.name} แล้ว · ${pax} คน`);
      }
    };
    if ($('rCancel')) $('rCancel').onclick = async () => { if (confirm('ยกเลิกการจอง?') && await act('resv_cancel', { table: t.id })) { closeModal(); toast(`ยกเลิกการจองโต๊ะ ${t.name} แล้ว`); } };
    // guests will order from the table QR: open the table right away (no dish needed)
    $('openQr').onclick = async () => {
      if (!(Number(opening.pax) >= 1)) { alert('ใส่จำนวนลูกค้า'); return $('oPax').focus(); }
      if (await act('open_qr', { table: t.id, ...dishExtra() })) {
        const nt = S.tables.find(x => x.id === t.id);
        toast(`เปิดโต๊ะ ${t.name} แล้ว — ลูกค้าสแกน QR บนโต๊ะสั่งได้เลย` + (S.settings.qr_pin === '1' && nt && nt.pin ? ` · รหัสโต๊ะ ${nt.pin}` : ''));
      }
    };
    $('open').onclick = () => {
      if (!(Number(opening.pax) >= 1)) { alert('ใส่จำนวนลูกค้า'); return $('oPax').focus(); }
      draft = true; renderModal();
    };
    return;
  }

  const list = S.menu.filter(m => !curCat || m.cat === curCat);
  const c = calc(t.order, t.discount);
  const pendingQty = useKitchen() ? t.order.reduce((a, i) => a + Math.max(0, i.qty - i.sent), 0) : 0;
  const has = t.order.length > 0;
  const ids = waitIds(), wait = hasWait(t, ids);
  const itemsN = t.order.reduce((a, i) => a + i.qty, 0);
  const catOf = (id, name) => { const m = S.menu.find(x => x.id === id); return (m ? m.cat : '') + ' ' + name; };
  // menu photo when the dish has one, else a big category icon on a dark plate
  const thumb = (img, cat, cls) => img
    ? `<span class="${cls} photo"><img src="${esc(img)}" alt="" loading="lazy"></span>`
    : `<span class="${cls}">${icon(catIcon(cat))}</span>`;
  // guests / dine-in or takeaway: the table's own once open, the open form's while still a draft
  const g = t.status === 'busy' ? { pax: t.pax, takeaway: t.takeaway } : { pax: Number(opening.pax) || null, takeaway: opening.takeaway };
  const guests = [g.pax ? g.pax + ' คน' : '', g.takeaway ? 'สั่งกลับบ้าน' : 'ทานที่ร้าน'].filter(Boolean).join(' · ');
  if (cartOpen === null) cartOpen = has;
  // how many of each dish are on the bill, shown as a badge on its menu card
  const onBill = {};
  t.order.forEach(i => { onBill[i.menuId] = (onBill[i.menuId] || 0) + i.qty; });
  const tag = (cls, txt) => `<span class="tag ${cls}">${txt}</span>`;
  b.innerHTML = `<div class="osheet2${cartOpen ? ' cart-open' : ''}">
    <div class="mpane">
      <div class="msearch">
        <label class="sbox">${icon('search')}<input id="search" placeholder="ค้นหาเมนู..." autocomplete="off" value="${esc(curQ)}"></label>
        <button class="btn gold" id="qaToggle" type="button">${icon('plus')}<span>เมนูใหม่</span></button>
      </div>
      <div id="qa" class="qa hidden">
        <div class="row">
          <div><label>ชื่อเมนู</label><input id="qaName"></div>
          <div style="flex:0 1 100px"><label>ราคา</label><input id="qaPrice" type="number" min="0" step="0.01"></div>
          <div style="flex:0 1 130px"><label>หมวด</label><input id="qaCat" list="catList" value="${esc(curCat)}"></div>
        </div>
        <div class="actions"><button class="btn brand sm" id="qaOrder">บันทึก + สั่งเลย</button><button class="btn ghost sm" id="qaOnly">บันทึกเมนูอย่างเดียว</button></div>
      </div>
      <div class="ctiles">${['', ...cats()].map(k => `<button class="ctile ${k === curCat ? 'on' : ''}" data-cat="${esc(k)}" type="button">${icon(k ? catIcon(k) : 'cloche')}<span>${esc(k || 'ทั้งหมด')}</span></button>`).join('')}</div>
      <div class="menu-grid photo" id="mGrid">${list.map(m => `<button class="mi${m.out ? ' out' : ''}${onBill[m.id] ? ' picked' : ''}${curQ && !m.name.toLowerCase().includes(curQ) ? ' hidden' : ''}" data-add="${m.id}" data-n="${esc(m.name.toLowerCase())}" type="button" ${m.out ? 'disabled' : ''}>
          ${thumb(m.image, m.cat + ' ' + m.name, 'mimg')}
          <span class="mtext"><span class="mname">${esc(m.name)}</span><b>${m.out ? 'หมด' : '฿' + baht(m.price)}</b></span>
          <span class="madd">${icon('plus')}</span>
          ${onBill[m.id] ? `<span class="mqty" aria-label="ในบิล ${onBill[m.id]}">${onBill[m.id]}</span>` : ''}
        </button>`).join('') || '<p class="mempty">ไม่มีเมนู</p>'}</div>
    </div>

    <section class="cart" id="orderCard" aria-label="รายการในบิล">
      <div class="cart-h">${icon('cart')}<b>ตะกร้า · โต๊ะ ${esc(t.name)}</b><small>${esc([t.resv && t.resv.name, guests].filter(Boolean).join(' · '))}</small>
        <button class="cart-min" id="cartMin" type="button" aria-label="ปิดตะกร้า">${icon('close')}</button></div>
      <div class="cart-b">
        ${t.order.map(i => `<div class="cl${pendingQty && i.qty > i.sent ? ' new' : ''}">
          <button class="cl-del" data-del="${i.id}" type="button" aria-label="ลบ ${esc(i.name)}">${icon('trash')}</button>
          <div class="cl-info">
            <b>${esc(i.name)}</b>
            <span class="cl-sub">฿${baht(i.price)}${i.qty > 1 ? ` · รวม ฿${baht(i.price * i.qty)}` : ''}</span>
            ${i.guest || (pendingQty && i.qty > i.sent) || ids.has(i.menuId) ? `<span class="cl-tags">${i.guest ? tag('guest', 'ลูกค้าสั่ง') : ''}${pendingQty && i.qty > i.sent ? tag('', `ยังไม่ส่งครัว ${i.qty - i.sent}`) : ''}${ids.has(i.menuId)
              ? tag('wait', 'รออนุมัติราคา') + (can('menu') ? ` <button class="note" data-ok="${i.menuId}" type="button">อนุมัติ</button>` : '') : ''}</span>` : ''}
            <button class="note" data-note="${i.id}" type="button">${icon('edit')}${i.note ? esc(i.note) : '+ หมายเหตุ'}</button>
          </div>
          <div class="cl-q"><button data-q="${i.id}" data-d="-1" type="button" aria-label="ลด ${esc(i.name)}">${icon('minus')}</button><span>${i.qty}</span><button data-q="${i.id}" data-d="1" type="button" aria-label="เพิ่ม ${esc(i.name)}">${icon('plus')}</button></div>
        </div>`).join('') || '<p class="oempty">ยังไม่มีรายการ — กดเมนูเพื่อสั่ง</p>'}
        ${isOwner() ? `<div class="ownat"><label>เวลาสั่ง <small class="muted">(เว้นว่าง = ตอนนี้)</small></label>${calField('orderAt', orderAt, { time: true, empty: 'เวลาตอนนี้' })}</div>` : ''}
        <div class="osubs">
          <div class="line"><span>รวมรายการ (${itemsN})</span><span>฿${baht(c.sub)}</span></div>
          ${c.disc ? `<div class="line"><span>ส่วนลด${t.discount.type === 'pct' ? ' ' + t.discount.value + '%' : ''}</span><span>-฿${baht(c.disc)}</span></div>` : ''}
          ${c.service ? `<div class="line"><span>Service ${S.settings.service}%</span><span>฿${baht(c.service)}</span></div>` : ''}
          ${c.vat ? `<div class="line"><span>VAT ${S.settings.vat}%</span><span>฿${baht(c.vat)}</span></div>` : ''}
          <div class="line total"><span>ยอดสุทธิ</span><b>฿${baht(c.total)}</b></div>
        </div>
        ${wait ? `<p class="onote">มีเมนูใหม่รออนุมัติราคา — ${can('menu') ? 'กด "อนุมัติ" ที่รายการ' : 'ให้คนที่มีสิทธิ์แก้เมนูอนุมัติ'} ก่อนเช็คบิล/ชำระเงิน</p>` : ''}
        ${t.checked ? `<p class="onote">${sameTotal(t)
          ? `เช็คบิลแล้ว ${toDate(t.checked.at).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} · รอชำระ`
          : `ยอดเปลี่ยนจากตอนเช็คบิล (฿${baht(t.checked.total)}) — กดเช็คบิลพิมพ์ใหม่`}</p>` : ''}
        <div class="cart-tools">
          ${can('discount') ? `<button class="btn soft" id="disc" type="button" ${has ? '' : 'disabled'}>${icon('percent')}<span>${t.discount ? 'แก้ส่วนลด' : 'ส่วนลด'}</span></button>` : ''}
          ${has || t.status !== 'busy' ? '' : `<button class="btn ghost" id="cancelOpen" type="button">${icon('close')}<span>ยกเลิกเปิดโต๊ะ</span></button>`}
          ${has && can('void') ? `<button class="btn ghost danger-t" id="voidTable" type="button">${icon('receipt')}<span>ยกเลิกบิล (ไม่เก็บเงิน)</span></button>` : ''}
        </div>
      </div>
    </section>

    <div class="cartbar">
      <button class="cb-cart" id="cartBtn" type="button" aria-expanded="${cartOpen}" aria-controls="orderCard">${icon('cart')}<span>ตะกร้า</span><b>${itemsN}</b></button>
      ${pendingQty ? `<button class="cb-kitchen" id="kitchen" type="button">${icon('cloche')}<span><em>ส่งครัว</em><b>${pendingQty}</b></span></button>` : ''}
      <button class="cb-pay" id="payOpen" type="button" ${has ? '' : 'disabled'}><span>เก็บเงิน</span><b>฿${baht(c.total)}</b></button>
    </div>
  </div>`;
  $('cartBtn').onclick = () => { cartOpen = !cartOpen; renderModal(); };
  $('cartMin').onclick = () => { cartOpen = false; renderModal(); };

  b.querySelectorAll('[data-cat]').forEach(x => x.onclick = () => { curCat = x.dataset.cat; renderModal(); });
  $('payOpen').onclick = () => { payView = true; renderModal(); $('mdBody').scrollTop = 0; document.querySelector('.modal').scrollTop = 0; };
  // the bin drops the whole line; a line already in the kitchen asks first
  b.querySelectorAll('[data-del]').forEach(x => x.onclick = async () => {
    const i = t.order.find(o => o.id == x.dataset.del);
    if (i.sent > 0 && !confirm(`"${i.name}" ส่งครัวไปแล้ว ${i.sent} — ลบทั้งรายการ?`)) return;
    for (let n = i.qty; n > 0; n--) if (!await act('item_qty', { item: i.id, delta: -1 })) break;
  });
  b.querySelectorAll('[data-add]').forEach(x => x.onclick = () => act('item_add', { table: t.id, menu: Number(x.dataset.add), ...dishExtra() }));
  if ($('orderAt')) $('orderAt').oninput = e => { orderAt = e.target.value; };
  b.querySelectorAll('[data-q]').forEach(x => x.onclick = () => {
    const i = t.order.find(o => o.id == x.dataset.q), d = Number(x.dataset.d);
    if (d < 0 && i.qty <= i.sent && !confirm(`"${i.name}" ส่งครัวไปแล้ว ยืนยันลด?`)) return;
    act('item_qty', { item: i.id, delta: d });
  });
  b.querySelectorAll('[data-ok]').forEach(x => x.onclick = () => approveDish(Number(x.dataset.ok)));
  b.querySelectorAll('[data-note]').forEach(x => x.onclick = () => {
    const i = t.order.find(o => o.id == x.dataset.note);
    const n = prompt('หมายเหตุ (เช่น ไม่เผ็ด, ไม่ใส่ผัก)', i.note);
    if (n !== null) act('item_note', { item: i.id, note: n });
  });
  if ($('qaToggle')) {
    $('qaToggle').onclick = () => { $('qa').classList.toggle('hidden'); $('qaName').focus(); };
    const qaSave = order => {
      const name = $('qaName').value.trim();
      if (!name || $('qaPrice').value === '') return alert('ใส่ชื่อและราคา');
      const body = { name, price: Number($('qaPrice').value), cat: $('qaCat').value.trim() };
      if (S.menu.some(m => m.name === name)) return alert(`มีเมนู "${name}" อยู่แล้ว — กดสั่งจากรายการเมนู`);
      act(order ? 'menu_add_order' : 'menu_save', order ? { table: t.id, ...body, ...dishExtra() } : body)
        .then(d => d && toast((order ? `สั่ง "${name}" ฿${baht(body.price)} แล้ว` : `เพิ่มเมนู "${name}" แล้ว`) + (can('menu') ? '' : ' · รออนุมัติราคา')));
    };
    $('qaOrder').onclick = () => qaSave(true);
    $('qaOnly').onclick = () => qaSave(false);
    $('qaPrice').onkeydown = e => { if (e.key === 'Enter') qaSave(true); };
  }
  $('search').oninput = e => {
    const q = curQ = e.target.value.trim().toLowerCase();
    $('mGrid').querySelectorAll('.mi').forEach(el => el.classList.toggle('hidden', !el.dataset.n.includes(q)));
  };
  if ($('kitchen')) $('kitchen').onclick = async () => {
    const d = await act('kitchen', { table: t.id });
    if (d && d.pending.length) printKitchen(t.name, d.pending);
  };
  if ($('disc')) $('disc').onclick = () => askDiscount(t);
  if ($('cancelOpen')) $('cancelOpen').onclick = async () => { if (await act('cancel_open', { table: t.id })) { closeModal(); toast(`ยกเลิกเปิดโต๊ะ ${t.name} แล้ว`); } };
  if ($('voidTable')) $('voidTable').onclick = () => voidTable(t, c);
}

function askDiscount(t) {
  const v = prompt('ส่วนลด: พิมพ์ตัวเลข = บาท, ลงท้าย % = เปอร์เซ็นต์ (เช่น 50 หรือ 10%) — เว้นว่างเพื่อลบ', t.discount ? t.discount.value + (t.discount.type === 'pct' ? '%' : '') : '');
  if (v === null) return;
  const n = parseFloat(v);
  if (v.trim() && !(n > 0)) return alert('ส่วนลดต้องเป็นตัวเลขมากกว่า 0 (เว้นว่างเพื่อลบส่วนลด)');
  act('discount', { table: t.id, type: v.trim() && n > 0 ? (v.includes('%') ? 'pct' : 'amt') : null, value: n || 0 });
}
async function voidTable(t, c) {
  if (!confirm(`ยกเลิกบิลโต๊ะ ${t.name} ฿${baht(c.total)} และปิดโต๊ะโดยไม่เก็บเงิน?\nรายการจะถูกบันทึกเป็น "บิลยกเลิก" ในยอดขาย`)) return;
  if (await act('table_void', { table: t.id })) { closeModal(); toast(`ยกเลิกบิลและปิดโต๊ะ ${t.name} แล้ว`); }
}

/* ---------- pay screen (POS-mongky style): the bill, how they pay, money in, change, one confirm ---------- */
const MONEY_RE = /^\d{0,9}(\.\d{0,2})?$/;
const num = v => /\d/.test(v) ? Number(v) : null; // "", "." and "12." while typing are not numbers yet
// the exact amount, then the next banknote amounts above it, for one-tap cash
function quickCash(total) {
  const out = [total];
  for (const step of [20, 100, 500, 1000]) {
    const v = Math.ceil(total / step) * step;
    if (v > total && !out.includes(v)) out.push(v);
  }
  return out.sort((a, b) => a - b).slice(0, 4);
}
function renderPay(t, b) {
  const c = calc(t.order, t.discount);
  const pendingQty = useKitchen() ? t.order.reduce((a, i) => a + Math.max(0, i.qty - i.sent), 0) : 0;
  const wait = hasWait(t, waitIds());
  const mixed = payMethod === 'mixed', takesCash = payMethod === 'cash' || mixed;
  const MICON = { cash: 'bill', transfer: 'qr', other: 'dots', mixed: 'coins' };
  b.innerHTML = `<div class="payv">
    <div class="payv-h">
      <button class="btn ghost" id="pvBack" type="button">${icon('back')}<span>กลับไปรายการ</span></button>
      <button class="btn ghost" id="preview" type="button" ${wait ? 'disabled' : ''}>${icon('printer')}<span>ใบแจ้งยอด</span></button>
    </div>
    ${pendingQty ? `<p class="payv-warn">${icon('cloche')}<span>มี ${pendingQty} รายการยังไม่ส่งครัว</span></p>` : ''}
    ${wait ? `<p class="payv-warn">${icon('clock')}<span>มีเมนูใหม่รออนุมัติราคา — อนุมัติก่อนเก็บเงิน</span></p>` : ''}
    <section class="card payv-bill">
      ${t.order.map(i => `<div class="pl"><span>${esc(i.name)} × ${i.qty}</span><span>฿${baht(i.price * i.qty)}</span></div>`).join('')}
      <div class="pl sub"><span>รวม</span><span>฿${baht(c.sub)}</span></div>
      ${c.disc ? `<div class="pl"><span>ส่วนลด${t.discount.type === 'pct' ? ' ' + t.discount.value + '%' : ''}</span><span>-฿${baht(c.disc)}</span></div>` : ''}
      ${c.service ? `<div class="pl"><span>Service ${S.settings.service}%</span><span>฿${baht(c.service)}</span></div>` : ''}
      ${c.vat ? `<div class="pl"><span>VAT ${S.settings.vat}%</span><span>฿${baht(c.vat)}</span></div>` : ''}
      ${can('discount') ? `<button class="btn soft sm payv-disc" id="disc" type="button">${icon('percent')}<span>${t.discount ? 'แก้ส่วนลด' : 'ใส่ส่วนลด'}</span></button>` : ''}
      <div class="pl total"><span>ยอดสุทธิ</span><b>฿${baht(c.total)}</b></div>
    </section>
    ${isOwner() ? `<div class="ownat"><label>วัน-เวลาชำระ <small class="muted">(เว้นว่าง = ตอนนี้)</small></label>${calField('payAt', payAt, { time: true, empty: 'เวลาตอนนี้' })}</div>` : ''}
    <div class="pmeth" role="radiogroup" aria-label="วิธีชำระ">${[...PAY_METHODS, 'mixed'].map(k => `<button class="pm${k === payMethod ? ' on' : ''}" role="radio" aria-checked="${k === payMethod}" data-m="${k}" type="button">${icon(MICON[k])}<span>${METHODS[k]}</span></button>`).join('')}</div>
    ${mixed ? `<section class="card payv-sec">
      <label for="xfer">ยอดโอน</label><input id="xfer" class="bigin" inputmode="decimal" placeholder="0" autocomplete="off" value="${esc(xferIn)}">
      <p class="payv-err hidden" id="xferErr">ยอดโอนต้องน้อยกว่ายอดสุทธิ ถ้าโอนทั้งหมดให้เลือก "โอน"</p>
      <div id="mixQr"></div>
      <p class="payv-due" id="mixDue"></p>
    </section>` : ''}
    ${takesCash ? `<section class="card payv-sec">
      <label for="cash">รับเงินมา</label><input id="cash" class="bigin" inputmode="decimal" autocomplete="off" value="${esc(cashIn)}">
      <div class="qcash" id="qcash"></div>
      <div class="payv-change"><span>เงินทอน</span><b id="change">–</b></div>
    </section>` : ''}
    ${payMethod === 'transfer' ? `<section class="card payv-sec">${payPanel(c.total)}</section>` : ''}
    <button class="btn ok payv-go" id="payGo" type="button">ยืนยันรับเงิน ฿${baht(c.total)}</button>
    <p class="payv-why" id="payWhy" role="status"></p>
  </div>`;

  // what is left for cash, whether the amounts make a payment, and why not; updated as they type, no re-render
  let qcFor = null, qrFor = null;
  const state = () => {
    const xfer = mixed ? num(xferIn) || 0 : 0;
    const splitOk = !mixed || (xfer > 0 && xfer < c.total);
    const due = r2(c.total - xfer);
    const cash = takesCash ? num(cashIn) : null;
    const change = cash === null ? null : r2(cash - due);
    const why = wait ? 'มีเมนูรออนุมัติราคา'
      : !splitOk ? (xfer ? 'ยอดโอนต้องน้อยกว่ายอดสุทธิ' : 'ใส่ยอดโอน')
      : takesCash && (change === null || change < 0) ? 'ใส่เงินที่รับมาให้พอกับยอด' : '';
    return { xfer, splitOk, due, cash, change, why };
  };
  const upd = () => {
    const st = state();
    if ($('cash')) {
      $('cash').placeholder = baht(st.due);
      if (qcFor !== st.due) {
        qcFor = st.due;
        $('qcash').innerHTML = st.splitOk ? quickCash(st.due).map(v => `<button class="chip${v === st.due ? ' exact' : ''}" data-cash="${v}" type="button">${v === st.due ? 'พอดี' : baht(v).replace(/\.00$/, '')}</button>`).join('') : '';
      }
      $('change').textContent = st.change === null ? '–' : st.change < 0 ? `ขาด ฿${baht(-st.change)}` : `฿${baht(st.change)}`;
      $('change').classList.toggle('short', st.change !== null && st.change < 0);
    }
    if (mixed) {
      $('xferErr').classList.toggle('hidden', st.splitOk || !st.xfer);
      $('mixDue').textContent = st.splitOk ? `เหลือเงินสด ฿${baht(st.due)}` : '';
      const qrKey = st.splitOk ? st.xfer : null;
      if (qrFor !== qrKey) { qrFor = qrKey; $('mixQr').innerHTML = st.splitOk ? payPanel(st.xfer) : ''; }
    }
    $('payGo').disabled = paying || !!st.why;
    $('payGo').textContent = paying ? 'กำลังบันทึก…' : `ยืนยันรับเงิน ฿${baht(c.total)}`;
    $('payWhy').textContent = paying ? '' : st.why;
  };
  // money boxes take digits and one dot, two decimals at most
  const money = (el, set) => {
    let last = el.value;
    el.oninput = () => { if (!MONEY_RE.test(el.value)) el.value = last; last = el.value; set(el.value); upd(); };
  };
  if ($('cash')) money($('cash'), v => { cashIn = v; });
  if ($('xfer')) money($('xfer'), v => { xferIn = v; });
  b.onclick = async e => {
    const q = e.target.closest('[data-cash]');
    if (q) { cashIn = q.dataset.cash; $('cash').value = cashIn; return upd(); }
    const m = e.target.closest('[data-m]');
    if (m) { payMethod = m.dataset.m; slip = ''; qrFor = null; return renderModal(); }
    if (e.target.closest('#slipBtn')) {
      const f = await pickFile('image/*'); if (!f) return;
      try { slip = await shrinkImage(f, 1000); renderModal(); } catch { alert('เปิดรูปนี้ไม่ได้'); }
    }
    if (e.target.closest('#slipDel')) { slip = ''; renderModal(); }
  };
  $('pvBack').onclick = () => { payView = false; renderModal(); };
  if ($('disc')) $('disc').onclick = () => askDiscount(t);
  if ($('payAt')) $('payAt').oninput = e => { payAt = e.target.value; };
  $('preview').onclick = async () => {
    if (!await act('check_bill', { table: t.id, expect: c.total })) return act('state');
    toast(`ใบแจ้งยอดโต๊ะ ${t.name} ฿${baht(c.total)}`);
    printBill({ no: null, table: t.name, date: new Date(), items: t.order, ...c,
      servicePct: S.settings.service, vatPct: S.settings.vat, cash: null }, true);
  };
  $('payGo').onclick = async () => {
    const st = state();
    if (paying || st.why) return;
    paying = true; upd();
    const d = await act('pay', { table: t.id, method: payMethod, cash: st.cash, transfer: mixed ? st.xfer : null, expect: c.total,
      date: isOwner() ? payAt : '', slip: payMethod === 'cash' ? '' : slip });
    paying = false;
    if (!d) { if ($('payGo')) upd(); return act('state'); } // the total may have changed on another device
    paidInfo = { bill: d.bill, table: t.name, total: c.total, change: st.cash === null ? null : st.change, method: payMethod };
    payView = false; cashIn = ''; xferIn = ''; slip = ''; payAt = '';
    playPaid(); celebrate();
    renderModal();
  };
  preloadPaid();
  upd();
}

// after paying: the change in big numbers for the cashier, print the receipt, back to the tables
function renderPaid(b) {
  const p = paidInfo;
  $('mdTools').innerHTML = `<button class="mtool close" id="mdClose" type="button">${icon('close')}<span>ปิด</span></button>`;
  $('mdClose').onclick = closeModal;
  b.innerHTML = `<div class="payv paid">
    <span class="paid-ic">${icon('check')}</span>
    <h2>ชำระเงินแล้ว</h2>
    <p class="muted">โต๊ะ ${esc(p.table)} · บิล #${billNo(p.bill)} · ${METHODS[p.method]}</p>
    <section class="card paid-card">
      <small>ยอดชำระ</small><b class="paid-total">฿${baht(p.total)}</b>
      ${p.change !== null ? `<small>เงินทอน</small><b class="paid-change" aria-label="เงินทอน ${baht(p.change)} บาท">฿${baht(p.change)}</b>` : ''}
    </section>
    <button class="btn ghost lg" id="paidPrint" type="button">${icon('printer')}<span>พิมพ์ใบเสร็จ</span></button>
    <button class="btn brand lg" id="paidDone" type="button">กลับหน้าโต๊ะ</button>
  </div>`;
  // printing from this tap keeps the user gesture Chrome needs to re-pick a Bluetooth printer
  $('paidPrint').onclick = () => printBill(p.bill);
  $('paidDone').onclick = closeModal;
}

function moveTable(t) {
  const others = S.tables.filter(x => x.id !== t.id && x.status !== 'resv');
  const name = prompt(`ย้าย/รวมโต๊ะ ${t.name} ไปโต๊ะไหน?\nว่าง: ${others.filter(x => x.status === 'free').map(x => x.name).join(', ') || '-'}\nมีลูกค้า (รวมบิล): ${others.filter(x => x.status === 'busy').map(x => x.name).join(', ') || '-'}`);
  if (!name) return;
  const to = others.find(x => x.name === name.trim());
  if (!to) return alert('ไม่พบโต๊ะ หรือโต๊ะนั้นถูกจองไว้');
  if (to.status === 'busy' && !confirm(`รวมรายการโต๊ะ ${t.name} เข้าโต๊ะ ${to.name}?`)) return;
  act('move', { from: t.id, to: to.id }).then(d => { if (d) { cur = to.id; renderModal(); } });
}

// what the customer scans to pay `amount`: PromptPay with the amount filled in when the shop set a number, otherwise the
// shop's own QR picture; the account below it; then an optional photo of their slip
function payPanel(amount) {
  const st = S.settings, img = (S.files || []).find(f => f.k === 'shop_qr');
  const pp = st.promptpay ? qrSvg(amount) : '';
  const acct = [st.bank_name, st.bank_acct, st.bank_owner].filter(Boolean).map(esc).join(' · ');
  return `<div class="paypanel">
    <div class="pp-amt">ให้ลูกค้าโอน <b>฿${baht(amount)}</b></div>
    ${pp ? `<div class="qr">${pp}<div class="muted">พร้อมเพย์ ${esc(st.promptpay)}</div></div>`
      : img ? `<div class="qr"><img src="${esc(img.url)}" alt="QR ร้าน" class="shopqr-img"></div>`
      : '<p class="muted">ยังไม่มี QR ร้าน — ตั้งเบอร์พร้อมเพย์ หรืออัปโหลดรูป QR ในแท็บ "ตั้งค่า"</p>'}
    ${acct ? `<div class="pp-acct">${acct}</div>` : ''}
    <div class="pp-slip">${slip ? `<img src="${slip}" alt="สลิป"><span>แนบสลิปแล้ว</span><button class="btn ghost sm" id="slipDel" type="button">ลบ</button>`
      : `<button class="btn soft" id="slipBtn" type="button">📷 ถ่ายรูปสลิป (ไม่บังคับ)</button>`}</div>
  </div>`;
}
