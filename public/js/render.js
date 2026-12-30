/* ---------- render ---------- */
const cats = () => [...new Set(S.menu.map(m => m.cat).filter(Boolean))];
// dishes added by staff whose price someone with "menu" still has to approve; the table can't be billed until then
const waitIds = () => new Set(S.menu.filter(m => m.pending).map(m => m.id));
const hasWait = (t, ids = waitIds()) => t.order.some(i => ids.has(i.menuId));
function render() {
  if (!ME) return;
  $('shopTitle').textContent = $('loginTitle').textContent = S.settings.name || 'โคขุน';
  $('meName').innerHTML = `${icon('user')} ${esc(ME.name)} <small>@${esc(ME.username)}</small>`;
  $('roleBadge').innerHTML = isOwner() ? `${icon('crown')} เจ้าของร้าน` : `${icon('user')} พนักงาน`;
  document.querySelectorAll('[data-perm]').forEach(el => el.classList.toggle('hidden', !canAny(el.dataset.perm)));
  $('catList').innerHTML = cats().map(c => `<option value="${esc(c)}">`).join('');
  const waitN = can('menu') ? S.menu.filter(m => m.pending).length : 0;
  $('menuBadge').textContent = waitN;
  $('menuBadge').classList.toggle('hidden', !waitN);
  $('bellDot').classList.toggle('hidden', !waitN);
  $('bellBtn').title = waitN ? `เมนูรออนุมัติราคา ${waitN} รายการ` : 'ไม่มีเมนูรออนุมัติ';
  renderTables();
  // a category dropdown that is open would close if the list re-rendered under it (sync every 3 s)
  if (!document.activeElement || !document.activeElement.classList.contains('mcatsel')) renderMenu();
  if (can('settings')) renderSettings();
}

// tapping a summary card shows only those tables ('' = all); "ยอดค้างชำระ" lists open tables, biggest bill first
let tFilter = '';
const T_FILTERS = {
  free: ['โต๊ะว่าง', t => t.status === 'free'], busy: ['กำลังทาน', t => t.status === 'busy'],
  resv: ['จองไว้', t => t.status === 'resv'], due: ['ค้างชำระ', t => t.status === 'busy' && t.order.length],
};
function renderTables() {
  const busy = S.tables.filter(t => t.status === 'busy');
  const freeN = S.tables.filter(t => t.status === 'free').length;
  const pct = S.tables.length ? Math.round(freeN / S.tables.length * 100) : 0;
  const card = (f, cls, ic, label, value, extra = '') =>
    `<button type="button" class="scard ${cls}${tFilter === f ? ' on' : ''}" data-f="${f}" aria-pressed="${tFilter === f}"><span class="sico">${icon(ic)}</span><div class="sbody"><span>${label}</span><b>${value}</b>${extra}</div>${icon(ic, 'sbg')}</button>`;
  $('liveStats').innerHTML =
    card('free', 's-free', 'table', 'โต๊ะว่าง', `${freeN} / ${S.tables.length}`, `<span class="sbar"><i style="width:${pct}%"></i></span>`)
    + card('busy', 's-busy', 'users', 'กำลังทาน', `${busy.length} โต๊ะ`)
    + card('resv', 's-resv', 'clock', 'จองไว้', `${S.tables.filter(t => t.status === 'resv').length} โต๊ะ`)
    + card('due', 's-due', 'cash', 'ยอดค้างชำระ', `฿${baht(busy.reduce((a, t) => a + calc(t.order, t.discount).total, 0))}`);
  $('liveStats').querySelectorAll('[data-f]').forEach(b => b.onclick = () => { tFilter = tFilter === b.dataset.f ? '' : b.dataset.f; renderTables(); });
  let shown = S.tables;
  if (tFilter) {
    shown = S.tables.filter(T_FILTERS[tFilter][1]);
    if (tFilter === 'due') shown = shown.slice().sort((a, b) => calc(b.order, b.discount).total - calc(a.order, a.discount).total);
  }
  $('tFilterBar').classList.toggle('hidden', !tFilter);
  if (tFilter) {
    $('tFilterBar').innerHTML = `<span>แสดงเฉพาะ <b>${T_FILTERS[tFilter][0]}</b> · ${shown.length} โต๊ะ</span><button type="button" id="tFilterOff">${icon('close')}<span>แสดงทั้งหมด</span></button>`;
    $('tFilterOff').onclick = () => { tFilter = ''; renderTables(); };
  }
  const ids = waitIds();
  $('tableGrid').innerHTML = (tFilter && !shown.length ? `<p class="tempty">ไม่มีโต๊ะ${T_FILTERS[tFilter][0].replace('โต๊ะ', '')}ตอนนี้</p>` : '') + shown.map(t => {
    // every card has the same three rows (status, a line of facts, the button) so a row of cards lines up
    let st = 'ว่าง', info = '<span class="tnote">พร้อมรับลูกค้า</span>';
    const wait = t.status === 'busy' && hasWait(t, ids);
    const fact = (ic, v) => `<span class="tf">${icon(ic)}${v}</span>`;
    if (t.status === 'resv') {
      st = 'จองไว้';
      const at = t.resv.time ? toDate(t.resv.time) : null;
      info = [at && !isNaN(at) ? fact('clock', at.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })) : '', fact('users', t.resv.pax + ' คน'),
        t.resv.name ? `<span class="tf">${esc(t.resv.name)}</span>` : ''].filter(Boolean).join('');
    }
    if (t.status === 'busy') {
      const mins = Math.max(0, Math.floor((Date.now() - toDate(t.openedAt)) / 60000));
      const ago = mins < 1 ? 'เพิ่งเปิด' : mins < 60 ? `${mins} น.` : `${Math.floor(mins / 60)} ชม.${mins % 60 ? ' ' + (mins % 60) + ' น.' : ''}`;
      const unsent = useKitchen() && t.order.some(i => i.qty > i.sent);
      st = wait ? 'รออนุมัติราคา'
        : t.checked ? (sameTotal(t) ? 'รอชำระ' : 'ยอดเปลี่ยน')
        : !t.order.length && t.guestOpen ? 'รอลูกค้าสั่ง'
        : 'กำลังทาน';
      info = `<b class="tsum">฿${baht(calc(t.order, t.discount).total)}</b>
        <span class="tfs">${t.pax ? fact('users', t.pax) : ''}${fact('cart', t.order.reduce((a, i) => a + i.qty, 0))}${fact('clock', ago)}</span>
        ${t.takeaway || unsent ? `<span class="tfs">${t.takeaway ? '<span class="ttag">กลับบ้าน</span>' : ''}${unsent ? '<span class="ttag warn">ยังไม่ส่งครัว</span>' : ''}</span>` : ''}`;
    }
    // one big action per card: free -> start using it, booked -> seat the guests, busy -> open the order
    const btn = t.status === 'free' ? ['go', 'chair', 'กดเปิดโต๊ะ']
      : t.status === 'resv' ? ['go', 'chair', 'เปิดโต๊ะ']
      : t.checked ? ['pay', 'receipt', 'รับชำระ'] : ['view', 'receipt', 'ออเดอร์'];
    return `<div class="tbl ${t.status}${t.checked ? ' checked' : ''}${wait ? ' wait' : ''}" data-id="${t.id}" role="button" tabindex="0">
      <div class="thead">${icon('table', 'tico')}<b>โต๊ะ ${esc(t.name)}</b></div>
      <span class="pill"><i></i>${st}</span>
      <div class="tinfo">${info}</div>
      <button class="tact ${btn[0]}" type="button" data-act="${t.status}">${icon(btn[1])}<span>${btn[2]}</span></button>
    </div>`;
  }).join('');
  $('tableGrid').querySelectorAll('.tbl').forEach(el => {
    const id = Number(el.dataset.id);
    el.onclick = () => openTable(id);
    el.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openTable(id); } };
    // the open-table form (guests, dine-in/takeaway) comes first; the table only opens when the first dish is added
    el.querySelector('.tact').onclick = e => { e.stopPropagation(); openTable(id); };
  });
}

// has the bill changed since it was printed for the customer?
const sameTotal = t => Math.abs(calc(t.order, t.discount).total - t.checked.total) < 0.005;

// categories picked as filters; empty = all. Tapping a chip toggles it, "ทั้งหมด" clears them
const menuCats = new Set();
function renderMenu() {
  const q = $('menuSearch').value.trim().toLowerCase(), outOnly = $('menuOutOnly').checked, edit = Number($('mId').value);
  const all = cats();
  menuCats.forEach(k => { if (!all.includes(k)) menuCats.delete(k); });
  $('menuCats').innerHTML = ['', ...all].map(k => { const on = k ? menuCats.has(k) : !menuCats.size;
    return `<button class="chip ${on ? 'on' : ''}" data-mcat="${esc(k)}" aria-pressed="${on}">${esc(k || 'ทั้งหมด')}</button>`; }).join('');
  $('menuCats').querySelectorAll('[data-mcat]').forEach(x => x.onclick = () => {
    const k = x.dataset.mcat;
    if (!k) menuCats.clear(); else if (!menuCats.delete(k)) menuCats.add(k);
    renderMenu();
  });
  // exactly one picked category shows its rename / delete buttons to whoever may edit the menu
  const menuCat = menuCats.size === 1 ? [...menuCats][0] : '';
  $('catBar').classList.toggle('hidden', !menuCat || !can('menu'));
  if (menuCat && can('menu')) {
    $('catBar').innerHTML = `<b>หมวด "${esc(menuCat)}" · ${S.menu.filter(m => m.cat === menuCat).length} เมนู</b>
      <button class="btn ghost sm" id="catRen" type="button">เปลี่ยนชื่อหมวด</button><button class="btn danger sm" id="catDel" type="button">ลบหมวด</button>`;
    $('catRen').onclick = () => renameCat(menuCat);
    $('catDel').onclick = () => deleteCat(menuCat);
  }
  const list = S.menu.filter(m => (!menuCats.size || menuCats.has(m.cat)) && (!outOnly || m.out)
    && (!q || m.name.toLowerCase().includes(q) || m.cat.toLowerCase().includes(q)));
  const outN = S.menu.filter(m => m.out).length;
  $('menuCount').textContent = `แสดง ${list.length} จาก ${S.menu.length} รายการ` + (outN ? ` · หมด ${outN}` : '');
  // group by category in the order categories first appear; uncategorised last
  // dishes waiting for price approval come first, in their own group
  const WAIT = '\u0000wait', groups = new Map([[WAIT, []]]);
  [...all, ''].forEach(k => groups.set(k, []));
  list.forEach(m => groups.get(m.pending ? WAIT : m.cat).push(m));
  const editable = can('menu');
  $('menuClear').classList.toggle('hidden', !isOwner() || !S.menu.length);
  $('menuList').innerHTML = [...groups].filter(([, ms]) => ms.length).map(([k, ms]) => `
    <div class="mgroup">${k === WAIT ? 'รออนุมัติราคา' + (editable ? '' : ' (ให้คนที่มีสิทธิ์แก้เมนูอนุมัติ)') : esc(k || 'ไม่มีหมวด')} <span class="muted">${ms.length}</span></div>
    ${ms.map(m => `<div class="mrow${m.out ? ' out' : ''}${m.id === edit ? ' editing' : ''}${m.pending ? ' wait' : ''}">
      <span class="mpic${m.image ? ' has' : ''}">${editable ? `<button type="button" class="mpicbtn" data-pic="${m.id}" aria-label="${m.image ? 'เปลี่ยนรูป' : 'ใส่รูป'} ${esc(m.name)}">` : ''}${m.image
        ? `<img src="${esc(m.image)}" alt="" loading="lazy">` : `${icon(catIcon(m.cat + ' ' + m.name))}${editable ? '<small>+ รูป</small>' : ''}`}${editable ? '</button>' : ''}${editable && m.image
        ? `<button type="button" class="mpicdel" data-picdel="${m.id}" aria-label="ลบรูป ${esc(m.name)}">${icon('close')}</button>` : ''}</span>
      <div class="mname">${esc(m.name)}${m.pending ? `<span class="tag wait">รออนุมัติ</span><div class="muted">${esc(m.cat || 'ไม่มีหมวด')}${m.by ? ' · เพิ่มโดย ' + esc(m.by) : ''}</div>` : ''}${editable && !m.pending
        ? `<select class="mcatsel" data-mcatsel="${m.id}" aria-label="หมวดของ ${esc(m.name)}">${[...all, ''].map(k => `<option value="${esc(k)}" ${k === m.cat ? 'selected' : ''}>${esc(k || 'ไม่มีหมวด')}</option>`).join('')}<option value="${NEWCAT}">+ หมวดใหม่...</option></select>` : ''}</div>
      <div class="mprice">฿${baht(m.price)}</div>
      <button class="stock${m.out ? ' off' : ''}" data-out="${m.id}" aria-pressed="${m.out}">${m.out ? 'หมด' : 'มีขาย'}</button>
      ${!editable ? '' : m.pending
        ? `<div class="mact"><button class="btn ok sm" data-ok="${m.id}">อนุมัติ</button><button class="btn danger sm" data-no="${m.id}">ไม่อนุมัติ</button></div>`
        : `<div class="mact"><button class="btn ghost sm" data-edit="${m.id}">แก้ไข</button><button class="btn danger sm" data-del="${m.id}">ลบ</button></div>`}
    </div>`).join('')}`).join('')
    || `<p class="muted">${S.menu.length ? 'ไม่พบเมนูที่ค้นหา' : 'ยังไม่มีเมนู — เพิ่มด้านบน'}</p>`;
  $('menuList').querySelectorAll('[data-ok]').forEach(b => b.onclick = () => approveDish(Number(b.dataset.ok)));
  $('menuList').querySelectorAll('[data-no]').forEach(b => b.onclick = () => rejectDish(Number(b.dataset.no)));
  $('menuList').querySelectorAll('[data-mcatsel]').forEach(s => s.onchange = async () => {
    const m = S.menu.find(x => x.id == s.dataset.mcatsel);
    let cat = s.value;
    if (cat === NEWCAT) {
      const v = prompt(`หมวดใหม่ของ "${m.name}"`);
      cat = v === null ? '' : v.trim();
      if (!cat) { s.value = m.cat; return; }
    }
    s.blur(); // let the list re-render with the dish under its new category
    if (await act('menu_cat', { id: m.id, cat })) toast(`ย้าย "${m.name}" ไปหมวด ${cat || 'ไม่มีหมวด'} แล้ว`);
    else renderMenu();
  });
  $('menuList').querySelectorAll('[data-pic]').forEach(b => b.onclick = () => pickDishPhoto(S.menu.find(x => x.id == b.dataset.pic)));
  $('menuList').querySelectorAll('[data-picdel]').forEach(b => b.onclick = async () => {
    const m = S.menu.find(x => x.id == b.dataset.picdel);
    if (confirm(`ลบรูปของ "${m.name}"?`) && await act('menu_img', { id: m.id, data: '' })) toast(`ลบรูป "${m.name}" แล้ว`);
  });
  $('menuList').querySelectorAll('[data-out]').forEach(b => b.onclick = async () => {
    const m = S.menu.find(x => x.id == b.dataset.out);
    if (await act('menu_out', { id: m.id })) toast(`${m.name}: ${m.out ? 'มีขายแล้ว' : 'หมดแล้ว'}`);
  });
  $('menuList').querySelectorAll('[data-edit]').forEach(b => b.onclick = () => {
    const m = S.menu.find(x => x.id == b.dataset.edit);
    $('mId').value = m.id; $('mName').value = m.name; $('mPrice').value = m.price; $('mCat').value = m.cat;
    $('menuFormTitle').textContent = 'แก้ไข: ' + m.name; $('mSubmit').textContent = 'บันทึกการแก้ไข'; $('mCancel').textContent = 'ยกเลิกแก้ไข';
    $('menuFormCard').scrollIntoView({ behavior: 'smooth', block: 'start' }); $('mName').focus({ preventScroll: true });
    renderMenu();
  });
  $('menuList').querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
    const m = S.menu.find(x => x.id == b.dataset.del);
    if (!confirm(`ลบเมนู "${m.name}"?\nบิลเก่าที่มีเมนูนี้ไม่เปลี่ยน`)) return;
    if (await act('menu_del', { id: m.id })) { if (Number($('mId').value) === m.id) resetMenuForm(); toast(`ลบ "${m.name}" แล้ว`); }
  });
}
async function renameCat(from) {
  const v = prompt(`เปลี่ยนชื่อหมวด "${from}" เป็น
(ใส่ชื่อหมวดที่มีอยู่แล้ว = รวมสองหมวดเข้าด้วยกัน)`, from);
  if (v === null) return;
  const to = v.trim();
  if (!to) return alert('ใส่ชื่อหมวด (ถ้าจะเอาหมวดออก กด "ลบหมวด")');
  if (to === from) return;
  if (cats().includes(to) && !confirm(`มีหมวด "${to}" อยู่แล้ว — รวมเมนูหมวด "${from}" เข้าไปใน "${to}"?`)) return;
  if (menuCats.delete(from)) menuCats.add(to); // follow the category to its new name
  const d = await act('cat_rename', { from, to });
  if (d) toast(`เปลี่ยนหมวด "${from}" เป็น "${to}" แล้ว (${d.moved} เมนู)`);
}
async function deleteCat(from) {
  if (!confirm(`ลบหมวด "${from}"?
เมนูในหมวดนี้ไม่ถูกลบ แค่ย้ายไปอยู่ "ไม่มีหมวด"`)) return;
  menuCats.delete(from);
  const d = await act('cat_rename', { from, to: '' });
  if (d) toast(`ลบหมวด "${from}" แล้ว · ${d.moved} เมนูย้ายไป "ไม่มีหมวด"`);
}
const NEWCAT = 'new'; // dropdown entry that asks for a new category name
// approve at the asked price or a corrected one; open orders with the dish follow the approved price
async function approveDish(id) {
  const m = S.menu.find(x => x.id === id); if (!m) return;
  const v = prompt(`อนุมัติราคา "${m.name}"${m.by ? ` (เพิ่มโดย ${m.by})` : ''}\nแก้ราคาได้ถ้าไม่ถูก — โต๊ะที่สั่งไปแล้วจะใช้ราคานี้`, m.price);
  if (v === null) return;
  const price = Number(v);
  if (v.trim() === '' || !(price >= 0)) return alert('ราคาไม่ถูกต้อง');
  if (await act('menu_approve', { id, price })) toast(`อนุมัติ "${m.name}" ฿${baht(price)} แล้ว`);
}
async function rejectDish(id) {
  const m = S.menu.find(x => x.id === id); if (!m) return;
  const n = S.tables.reduce((a, t) => a + t.order.filter(i => i.menuId === id).reduce((s, i) => s + i.qty, 0), 0);
  if (!confirm(`ไม่อนุมัติ "${m.name}"?\nเมนูนี้จะถูกลบ${n ? ` และเอาออกจากโต๊ะที่สั่งไว้ ${n} จาน` : ''}`)) return;
  const d = await act('menu_reject', { id });
  if (d) toast(`ไม่อนุมัติ "${m.name}"` + (d.removed ? ` · เอาออกจากโต๊ะแล้ว` : ''));
}
function resetMenuForm() {
  $('menuForm').reset(); $('mId').value = '';
  $('menuFormTitle').textContent = 'เพิ่มเมนู'; $('mSubmit').textContent = 'เพิ่มเมนู'; $('mCancel').textContent = 'ล้าง';
  renderMenu();
}
$('menuForm').onsubmit = async e => {
  e.preventDefault();
  const id = Number($('mId').value) || null, name = $('mName').value.trim(), cat = $('mCat').value.trim();
  if (!name) return alert('ใส่ชื่อเมนู');
  if (S.menu.some(m => m.name === name && m.id !== id)) return alert(`มีเมนู "${name}" อยู่แล้ว`);
  if (await act('menu_save', { id, name, price: Number($('mPrice').value), cat })) {
    toast(id ? `บันทึก "${name}" แล้ว` : can('menu') ? `เพิ่ม "${name}" แล้ว` : `เพิ่ม "${name}" แล้ว · รอคนที่มีสิทธิ์แก้เมนูอนุมัติราคา`);
    resetMenuForm(); if (!id) $('mName').focus();
  }
};
$('mCancel').onclick = resetMenuForm;
$('menuSearch').oninput = renderMenu;
$('menuOutOnly').onchange = renderMenu;
$('menuClear').onclick = async () => {
  const n = S.menu.length;
  if (prompt(`ลบเมนูทั้งหมด ${n} รายการ?\nบิลเก่าและโต๊ะที่เปิดอยู่ไม่เปลี่ยน\nพิมพ์คำว่า ลบ เพื่อยืนยัน`) !== 'ลบ') return;
  const d = await act('menu_clear', {});
  if (d) { resetMenuForm(); toast(`ลบเมนูแล้ว ${d.cleared} รายการ`); }
};
$('bulkBtn').onclick = () => { $('bulkBox').classList.toggle('hidden'); if (!$('bulkBox').classList.contains('hidden')) $('bulkText').focus(); };
// "name price cat": the LAST number is the price, so names may contain numbers ("เบียร์ 2 ขวด 150")
function parseMenuLine(l) {
  const w = l.split(/\s+/);
  // manual loop: Array.findLastIndex is missing on older shop tablets (iOS < 15.4)
  let i = w.length - 1;
  while (i >= 0 && !/^\d+(\.\d+)?$/.test(w[i].replace(/,/g, ''))) i--;
  if (i < 1) return null;
  return { name: w.slice(0, i).join(' '), price: Number(w[i].replace(/,/g, '')), cat: w.slice(i + 1).join(' ') };
}
$('bulkSave').onclick = async () => {
  const bad = [], items = [];
  $('bulkText').value.split('\n').map(l => l.trim()).filter(Boolean).forEach(l => { const m = parseMenuLine(l); if (m) items.push(m); else bad.push(l); });
  if (!items.length) return alert('ไม่พบรายการ — รูปแบบ: ชื่อ ราคา หมวด');
  const d = await act('menu_bulk', { items });
  if (!d) return;
  $('bulkText').value = bad.join('\n');
  toast(`เพิ่มแล้ว ${d.added} รายการ`);
  if (items.length > d.added || bad.length) alert(`เพิ่มแล้ว ${d.added} รายการ` + (items.length > d.added ? ` (ข้ามชื่อซ้ำ/ราคาผิด ${items.length - d.added})` : '') + (bad.length ? `\nอ่านไม่ได้ ${bad.length} บรรทัด (เหลือในกล่อง)` : ''));
};

/* ---------- header: bell + account menu ---------- */
$('bellBtn').onclick = () => showTab('menu');
$('acctBtn').onclick = e => { e.stopPropagation(); $('acctMenu').classList.toggle('hidden'); };
document.addEventListener('click', e => { if (!$('acctMenu').contains(e.target)) $('acctMenu').classList.add('hidden'); });

// dish photo: camera or gallery, shrunk on the phone to a small JPEG (max 640 px) before upload
const photoInput = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*' });
function pickDishPhoto(m) {
  photoInput.value = '';
  photoInput.onchange = async () => {
    const f = photoInput.files[0];
    if (!f) return;
    try {
      const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = URL.createObjectURL(f); });
      const k = Math.min(1, 640 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = Object.assign(document.createElement('canvas'), { width: Math.round(img.naturalWidth * k), height: Math.round(img.naturalHeight * k) });
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      if (await act('menu_img', { id: m.id, data: c.toDataURL('image/jpeg', 0.82) })) toast(`ใส่รูป "${m.name}" แล้ว`);
    } catch { alert('เปิดรูปนี้ไม่ได้ ลองรูปอื่น'); }
  };
  photoInput.click();
}
