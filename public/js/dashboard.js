/* ---------- dashboard (admin) ---------- */
const EXP_CATS = ['วัตถุดิบ', 'เครื่องดื่ม/น้ำแข็ง', 'ค่าแรงพนักงาน', 'ค่าเช่า', 'ค่าน้ำ/ค่าไฟ', 'แก๊ส', 'อุปกรณ์/ของใช้', 'อื่นๆ'];
const thDay = (k, opt = { day: 'numeric', month: 'short' }) => new Date(k + 'T00:00').toLocaleDateString('th-TH', opt);
let dash = null, dashPreset = '7';
// presets keep their meaning when coming back to the tab ("7 days" moves with today); a range picked on the calendar stays put
function setDashRange(f, t) { $('dFrom').value = f; $('dTo').value = t; $('dRangeTxt').textContent = thRange(f, t); }
function setPreset(p) {
  const now = new Date(), y = now.getFullYear(), m = now.getMonth();
  let from = now, to = now;
  if (p === '1' || p === '7' || p === '30') from = new Date(y, m, now.getDate() - Number(p) + 1);
  if (p === 'month') from = new Date(y, m, 1);
  if (p === 'lastmonth') { from = new Date(y, m - 1, 1); to = new Date(y, m, 0); }
  dashPreset = p; setDashRange(dayKey(from), dayKey(to));
  loadDash();
}
$('dRange').onclick = () => pickRange($('dFrom').value, $('dTo').value, (f, t) => {
  const now = new Date(), today = dayKey(now), ago = n => dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - n));
  const first = dayKey(new Date(now.getFullYear(), now.getMonth(), 1));
  dashPreset = t !== today ? '' : f === today ? '1' : f === ago(6) ? '7' : f === ago(29) ? '30' : f === first ? 'month' : '';
  setDashRange(f, t); loadDash();
});
async function loadDash() {
  if (!$('dFrom').value) setDashRange(dayKey(Date.now() - 6 * 864e5), dayKey(Date.now()));
  const d = await act(`dash&from=${$('dFrom').value}&to=${$('dTo').value}`);
  if (d) { dash = d; renderDash(); }
}
// every day in the range, including days with no sales or expenses
function dashDays() {
  const out = [];
  for (let t = new Date(dash.from + 'T00:00'); dayKey(t) <= dash.to; t.setDate(t.getDate() + 1)) {
    const k = dayKey(t);
    out.push({ k, ...(dash.days[k] || { n: 0, income: 0, disc: 0, expense: 0 }) });
  }
  return out;
}
function renderDash() {
  const days = dashDays();
  const sum = f => days.reduce((a, x) => a + x[f], 0);
  const inc = sum('income'), exp = sum('expense'), n = sum('n'), net = inc - exp;
  renderDashTop(inc, exp, net);
  renderMoney();
  $('dStats').innerHTML = [['จำนวนบิล', n], ['ยกเลิก', dash.voids + ' บิล'], ['เฉลี่ย/บิล', '฿' + baht(n ? inc / n : 0)],
    ['เฉลี่ย/วัน', '฿' + baht(inc / days.length)], ['ส่วนลดรวม', '฿' + baht(sum('disc'))]]
    .map(([k, v]) => `<span><small>${k}</small><b>${v}</b></span>`).join('');
  renderDashChart(days);

  const bars = (rows, color) => {
    const max = Math.max(...rows.map(r => r.amt), 0) || 1, total = rows.reduce((a, r) => a + r.amt, 0) || 1;
    return rows.map(r => `<div class="bar-row"><span>${esc(r.label)}</span><span class="num">฿${baht(r.amt)} <span class="muted">${(r.amt / total * 100).toFixed(0)}%</span></span>
      <div class="track"><span style="width:${r.amt / max * 100}%;background:${color}"></span></div></div>`).join('') || '<p class="muted">ไม่มีข้อมูล</p>';
  };
  const byCat = {};
  dash.expenses.forEach(e => byCat[e.cat] = (byCat[e.cat] || 0) + e.amount);
  $('dExpCats').innerHTML = bars(Object.entries(byCat).map(([label, amt]) => ({ label, amt })).sort((a, b) => b.amt - a.amt), 'var(--exp)');
  $('dMethods').innerHTML = bars(dash.methods.map(m => ({ label: METHODS[m.method], amt: m.amt })), 'var(--inc)');
  $('dTop').innerHTML = dash.top.map(i => `<tr><td>${esc(i.name)}</td><td class="num">${i.qty}</td><td class="num">${baht(i.amt)}</td></tr>`).join('')
    || '<tr><td colspan="3" class="muted">-</td></tr>';
  // closing balance of each day, once a starting balance exists (blank before it)
  const bal = dash.money.days, hasBal = Object.keys(bal).length > 0;
  document.querySelectorAll('#tab-dash .dbal').forEach(th => th.classList.toggle('hidden', !hasBal));
  // tap a day: a sheet springs up with that day's sales, every bill (open one to fix it), expenses and closing money
  const thisYear = new Date().getFullYear();
  $('dDays').innerHTML = days.slice().reverse().map(x => `<tr class="dayrow" data-day="${x.k}" tabindex="0" role="button" aria-label="ดูบิลวันที่ ${thDay(x.k, { day: 'numeric', month: 'long' })}">
    <td class="dday">${thDay(x.k, { weekday: 'short', day: 'numeric', month: 'short', ...(Number(x.k.slice(0, 4)) !== thisYear ? { year: '2-digit' } : {}) })}</td>
    <td class="num">${x.n}</td><td class="num">${baht(x.income)}</td><td class="num">${baht(x.expense)}</td>
    <td class="num" style="color:${x.income - x.expense < 0 ? 'var(--danger)' : 'inherit'}">${baht(x.income - x.expense)}</td>
    ${hasBal ? `<td class="num">${bal[x.k] ? baht(bal[x.k].cash) : '-'}</td><td class="num">${bal[x.k] ? baht(bal[x.k].bank) : '-'}</td>` : ''}<td class="dgo">${icon('next')}</td></tr>`).join('');
  $('dDays').querySelectorAll('[data-day]').forEach(r => {
    const go = () => openDay(r.dataset.day);
    r.onclick = go; r.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
  });

  $('expCats').innerHTML = [...new Set([...EXP_CATS, ...Object.keys(byCat)])].map(c => `<option value="${esc(c)}">`).join('');
  // phone: each expense is a card with the note on its own full-width line (see .exptbl in pages.css)
  $('expBody').innerHTML = dash.expenses.map(e => `<tr data-exp="${e.id}"><td class="xdate">${thDay(e.date)}</td><td class="xcat">${esc(e.cat)}${e.source === 'bank' ? ' <span class="tag xsrc">โอน</span>' : ''}</td>
    <td class="xnote">${esc(e.note)}</td><td class="num xamt">${baht(e.amount)}</td>
    <td class="num xact"><button class="btn ghost sm" data-eedit="${e.id}">แก้ไข</button> <button class="btn ghost sm" data-edel="${e.id}">ลบ</button></td></tr>`).join('')
    || '<tr><td colspan="5" class="muted">ยังไม่มีรายจ่ายในช่วงนี้</td></tr>';
  $('expBody').querySelectorAll('[data-eedit]').forEach(b => b.onclick = () => {
    const e = dash.expenses.find(x => x.id == b.dataset.eedit);
    $('eId').value = e.id; $('eDate').value = e.date; $('eCat').value = e.cat; $('eAmt').value = e.amount; $('eNote').value = e.note; setExpSrc(e.source);
    $('eSubmit').textContent = 'บันทึกการแก้ไข'; $('eAmt').focus();
  });
  $('expBody').querySelectorAll('[data-edel]').forEach(b => b.onclick = async () => {
    if (confirm('ลบรายจ่ายนี้?') && await act('expense_del', { id: Number(b.dataset.edel) })) {
      if ($('eId').value === b.dataset.edel) resetExpForm();
      loadDash(); toast('ลบรายจ่ายแล้ว');
    }
  });
}
function renderDashChart(days) {
  const W = 800, H = 260, L = 56, R = 8, T = 12, B = 28, pw = W - L - R, ph = H - T - B;
  const max = Math.max(...days.map(x => Math.max(x.income, x.expense)), 0);
  // round the axis top up to a 1/2/5 step so the gridlines land on readable numbers
  const raw = (max || 1000) / 4, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].find(s => s * mag >= raw) * mag, top = step * 4;
  const y = v => T + ph - v / top * ph, slot = pw / days.length, bw = Math.max(1, Math.min(18, (slot - 6) / 2));
  const short = v => v >= 1e6 ? (v / 1e6).toFixed(1).replace('.0', '') + 'M' : v >= 1e3 ? (v / 1e3).toFixed(1).replace('.0', '') + 'k' : String(v);
  const bar = (x, v, c) => {
    if (!v) return '';
    const h = Math.max(1, y(0) - y(v)), r = Math.min(4, bw / 2, h);
    return `<path fill="${c}" d="M${x},${y(0)} v${-(h - r)} q0,${-r} ${r},${-r} h${bw - 2 * r} q${r},0 ${r},${r} v${h - r} z"/>`;
  };
  const every = Math.ceil(days.length / 10);
  let svg = '';
  for (let i = 0; i <= 4; i++) svg += `<line x1="${L}" x2="${W - R}" y1="${y(step * i)}" y2="${y(step * i)}" stroke="var(--line)"/>
    <text x="${L - 8}" y="${y(step * i) + 4}" text-anchor="end" font-size="11" fill="var(--muted)">${short(step * i)}</text>`;
  days.forEach((x, i) => {
    const cx = L + slot * i + slot / 2;
    svg += bar(cx - bw - 1, x.income, 'var(--inc)') + bar(cx + 1, x.expense, 'var(--exp)');
    if (i % every === 0) svg += `<text x="${cx}" y="${H - 8}" text-anchor="middle" font-size="11" fill="var(--muted)">${thDay(x.k)}</text>`;
    svg += `<rect x="${L + slot * i}" y="${T}" width="${slot}" height="${ph}" fill="transparent" data-i="${i}"/>`;
  });
  requestAnimationFrame(() => { $('dChart').scrollLeft = $('dChart').scrollWidth; });
  $('dChart').innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="กราฟรายรับรายจ่ายรายวัน">${svg}</svg><div class="tip hidden"></div>`;
  const tip = $('dChart').querySelector('.tip');
  $('dChart').querySelectorAll('rect[data-i]').forEach(r => {
    r.onmouseenter = r.onclick = () => {
      const x = days[r.dataset.i], box = $('dChart').getBoundingClientRect(), rb = r.getBoundingClientRect();
      tip.innerHTML = `<b>${thDay(x.k, { weekday: 'short', day: 'numeric', month: 'short' })}</b><br>
        <span style="color:var(--inc)">■</span> รายรับ ฿${baht(x.income)} (${x.n} บิล)<br>
        <span style="color:var(--exp)">■</span> รายจ่าย ฿${baht(x.expense)}<br>กำไร ฿${baht(x.income - x.expense)}`;
      tip.classList.remove('hidden');
      tip.style.top = '8px';
      tip.style.left = Math.max(0, Math.min(box.width - tip.offsetWidth, rb.left - box.left + rb.width / 2 - tip.offsetWidth / 2)) + 'px';
      r.setAttribute('fill', 'rgba(15,23,42,.04)');
    };
    r.onmouseleave = () => { tip.classList.add('hidden'); r.setAttribute('fill', 'transparent'); };
  });
}
// paid from the cash drawer or the bank account
const expSrc = () => ($('eSrc').querySelector('.on') || {}).dataset.src || 'cash';
function setExpSrc(v) { $('eSrc').querySelectorAll('[data-src]').forEach(b => { b.classList.toggle('on', b.dataset.src === v); b.setAttribute('aria-checked', b.dataset.src === v); }); }
$('eSrc').querySelectorAll('[data-src]').forEach(b => b.onclick = () => setExpSrc(b.dataset.src));
function resetExpForm() { $('expForm').reset(); $('eId').value = ''; $('eDate').value = dayKey(Date.now()); $('eSubmit').textContent = 'บันทึก'; setExpSrc('cash'); }
resetExpForm();
$('expForm').onsubmit = async e => {
  e.preventDefault();
  const edit = $('eId').value;
  if (!$('eDate').value) return alert('เลือกวันที่ก่อน');
  if (await act('expense_save', { id: Number(edit) || null, date: $('eDate').value, cat: $('eCat').value, amount: Number($('eAmt').value), note: $('eNote').value, source: expSrc() })) {
    const keepDate = $('eDate').value, keepCat = $('eCat').value, keepSrc = expSrc();
    resetExpForm(); if (!edit) { $('eDate').value = keepDate; $('eCat').value = keepCat; setExpSrc(keepSrc); }
    loadDash(); toast(edit ? 'แก้ไขรายจ่ายแล้ว' : 'บันทึกรายจ่ายแล้ว'); $('eAmt').focus();
  }
};
$('eCancel').onclick = resetExpForm;

// top of the dashboard: greeting + what's open right now, then the period's money in one card
// "ซ่อน" blurs the amounts (e.g. a customer looking at the screen); remembered on this device
let dashHide = false;
try { dashHide = localStorage.getItem('dashHide') === '1'; } catch {}
// whole baht without ".00", otherwise always two decimals
const money0 = v => { const d = Number.isInteger(Math.round(v * 100) / 100) ? 0 : 2; return Number(v).toLocaleString('th-TH', { minimumFractionDigits: d, maximumFractionDigits: d }); };
function renderDashTop(inc, exp, net) {
  const h = new Date().getHours();
  const hi = h < 12 ? 'สวัสดีตอนเช้า' : h < 17 ? 'สวัสดีตอนบ่าย' : h < 19 ? 'สวัสดีตอนเย็น' : 'สวัสดีตอนค่ำ';
  const busy = S.tables.filter(t => t.status === 'busy'), resv = S.tables.filter(t => t.status === 'resv').length;
  const due = busy.reduce((a, t) => a + calc(t.order, t.discount).total, 0);
  const now = !busy.length && !resv ? 'ตอนนี้ไม่มีโต๊ะค้าง — สบาย ๆ'
    : [busy.length && `มีลูกค้า ${busy.length} โต๊ะ`, resv && `จองไว้ ${resv} โต๊ะ`].filter(Boolean).join(' · ');
  $('dHero').innerHTML = `<div class="dh-top"><b class="dh-hi">${hi} ${esc(ME.name)} <span aria-hidden="true">👋</span></b>
      <span class="dh-date">${new Date().toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' })}</span></div>
    <button class="dh-now" type="button" data-go="tables"><span class="dh-ic">${icon('clock')}</span>
      <span><small>โต๊ะตอนนี้</small><b>${now}</b></span>${icon('next')}</button>`;
  // open tables are money of right now: the collected share only means something when the range includes today
  const today = dayKey(Date.now()), withToday = dash.from <= today && dash.to >= today;
  const paidPct = inc + due > 0 ? Math.round(inc / (inc + due) * 100) : 100;
  const tile = (cls, ic, label, v, sub, go) => `<button class="dt ${cls}" type="button" data-go="${go}"><span class="dt-ic">${icon(ic)}</span>
    <span class="dt-l">${label}</span><b class="dt-v money">${v}</b><small>${sub}</small>${icon('next', 'dt-go')}</button>`;
  $('dSum').innerHTML = `<div class="ds-head">${icon('dollar')}<b>ยอดขาย<small>${esc(thRange(dash.from, dash.to))}</small></b>
      <button class="ds-hide" type="button" id="dHide">${icon(dashHide ? 'eye' : 'eyeoff')}<span>${dashHide ? 'แสดง' : 'ซ่อน'}</span></button></div>
    <button class="ds-big" type="button" data-go="report"><b class="money">${money0(inc)}</b><span>บาท</span>${icon('next')}</button>
    ${withToday ? `<div class="ds-paid"><span>เก็บเงินได้แล้ว (รวมโต๊ะที่เปิดอยู่)</span><b class="money">${paidPct}%</b></div>
    <div class="ds-bar"><span style="width:${paidPct}%"></span></div>` : ''}
    <div class="ds-tiles">
      ${tile('ok', 'check', 'รับเงินแล้ว', money0(inc), 'บาท', 'report')}
      ${tile('bad', 'receipt', 'รายจ่าย', money0(exp), `${dash.expenses.length} รายการ`, 'exp')}
      ${tile('due', 'clock', 'ค้างรับตอนนี้', money0(due), `${busy.length} โต๊ะที่เปิดอยู่`, 'tables')}
      ${tile(net < 0 ? 'bad' : 'ok', 'trend', 'กำไรสุทธิ', (net < 0 ? '-' : '') + money0(Math.abs(net)), inc ? `อัตรากำไร <span class="money">${(net / inc * 100).toFixed(1)}%</span>` : 'บาท', 'days')}
    </div>`;
  $('tab-dash').classList.toggle('hidemoney', dashHide);
  $('dHide').onclick = () => { dashHide = !dashHide; try { localStorage.setItem('dashHide', dashHide ? '1' : '0'); } catch {} renderDashTop(inc, exp, net); };
  // tiles jump to the tab or the card that explains the number
  $('tab-dash').querySelectorAll('[data-go]').forEach(b => b.onclick = () => {
    const g = b.dataset.go;
    if (g === 'tables' || g === 'report') {
      if (g === 'report') { rPicked = !(dash.from === dash.to && dash.to === dayKey(Date.now())); setRange(dash.from, dash.to); }
      return showTab(g);
    }
    $(g === 'exp' ? 'expTitle' : 'daysTitle').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}

/* ---------- money in the shop: cash drawer and bank account, as of now or the end of the range ---------- */
// moneyForm: which small form is open (count / deposit / withdraw / open); moneyNote: the last count's result
let moneyForm = null, moneyNote = '';
const MOVE_LABEL = { open: 'ตั้งยอดตั้งต้น', deposit: 'นำเงินสดเข้าธนาคาร', withdraw: 'ถอนเงินมาใส่ลิ้นชัก', count: 'ปิดยอด / นับเงินสด' };
const signed = v => (v < 0 ? '-' : '+') + '฿' + baht(Math.abs(v));
function renderMoney() {
  const m = dash.money, owner = isOwner();
  const when = m.live ? 'ตอนนี้' : 'สิ้นวันที่ ' + thDay(dash.to, { day: 'numeric', month: 'short', year: '2-digit' });
  const form = () => {
    if (!moneyForm) return '';
    const amt = (id, label, ph = '0.00') => `<div><label for="${id}">${label}</label><input id="${id}" type="number" min="0" step="0.01" inputmode="decimal" placeholder="${ph}"></div>`;
    const note = ph => `<div class="dm-note"><label for="mNote">หมายเหตุ</label><input id="mNote" maxlength="200" placeholder="${ph}"></div>`;
    const body = {
      count: `<p class="dm-hint">นับเงินสดในลิ้นชักจริง แล้วใส่ยอดที่นับได้ ระบบจะบอกว่าขาดหรือเกินจากที่ควรมี</p>
        <div class="row">${amt('mCounted', 'เงินสดที่นับได้ (บาท)')}${note('เช่น ปิดร้านกะเย็น')}</div>`,
      deposit: `<p class="dm-hint">เงินสดในลิ้นชักลดลง เงินในบัญชีเพิ่มขึ้นเท่ากัน</p>
        <div class="row">${amt('mAmt', 'จำนวนที่นำเข้าธนาคาร (บาท)', m.end ? baht(m.end.cash) : '0.00')}${note('เช่น เลขที่สลิปฝากเงิน')}</div>
        ${m.end && m.end.cash > 0 ? `<button type="button" class="chip" id="mAll">ฝากทั้งหมด ฿${baht(m.end.cash)}</button>` : ''}`,
      withdraw: `<p class="dm-hint">ถอนเงินจากบัญชีมาเป็นเงินทอนในลิ้นชัก</p>
        <div class="row">${amt('mAmt', 'จำนวนที่ถอน (บาท)')}${note('เช่น แลกเงินทอน')}</div>`,
      open: `<p class="dm-hint">ใส่ยอดจริง ณ ต้นวันที่เลือก (ดูยอดบัญชีจากแอปธนาคาร นับเงินสดในลิ้นชัก) ระบบจะนับต่อจากวันนั้น
        ตั้งใหม่เมื่อไรก็ได้ เช่น ตอนตรวจกับสมุดบัญชีแล้วไม่ตรง</p>
        <div class="row"><div><label>ต้นวันที่</label>${calField('mDate', dayKey(Date.now()))}</div>
          ${amt('mCash', 'เงินสดในลิ้นชัก (บาท)')}${amt('mBank', 'เงินในบัญชีธนาคาร (บาท)')}</div>`,
    }[moneyForm];
    return `<div class="dm-form"><b>${MOVE_LABEL[moneyForm]}</b>${body}
      <div class="actions"><button type="button" class="btn brand" id="mSave">บันทึก</button><button type="button" class="btn ghost" id="mCancel">ยกเลิก</button></div></div>`;
  };
  const acts = `<div class="dm-acts">
      ${m.end ? `<button type="button" class="btn soft2" data-mf="count">${icon('cash')}<span>ปิดยอด / นับเงินสด</span></button>
      <button type="button" class="btn soft2" data-mf="deposit">${icon('swap')}<span>นำเงินสดเข้าธนาคาร</span></button>
      <button type="button" class="btn soft2" data-mf="withdraw">${icon('swap')}<span>ถอนมาใส่ลิ้นชัก</span></button>` : ''}
      ${owner ? `<button type="button" class="btn soft2" data-mf="open">${icon('edit')}<span>${m.end ? 'ตั้งยอดตั้งต้นใหม่' : 'ตั้งยอดเงินตั้งต้น'}</span></button>` : ''}
    </div>`;
  if (!m.end) {
    $('dMoney').innerHTML = `<div class="dm-head">${icon('wallet')}<b>เงินในร้าน<small>เงินสดในลิ้นชัก · เงินในบัญชีธนาคาร</small></b></div>
      <p class="dm-empty">ยังไม่ได้ตั้งยอดเงินตั้งต้น ${owner ? 'ใส่เงินสดในลิ้นชักและเงินในบัญชี ณ วันที่เริ่มนับครั้งเดียว ระบบจะคำนวณยอดคงเหลือให้ทุกวัน ไม่ต้องย้อนดูตั้งแต่เปิดร้าน' : 'ให้เจ้าของร้านตั้งยอดก่อน'}</p>
      ${acts}${form()}`;
  } else {
    const f = m.flows, s0 = m.start;
    const row = (label, c, b, cls = '') => `<tr class="${cls}"><td>${label}</td><td class="num money">${c}</td><td class="num money">${b}</td></tr>`;
    const z = v => Math.abs(v) >= 0.005;
    const moves = m.moves.map(x => {
      const amt = x.kind === 'count' ? `นับได้ ฿${baht(x.counted)} · ${x.cash === 0 ? 'ตรง' : (x.cash < 0 ? 'ขาด ' : 'เกิน ') + '฿' + baht(Math.abs(x.cash))}`
        : x.kind === 'open' ? `เงินสด ฿${baht(x.cash)} · บัญชี ฿${baht(x.bank)}` : `฿${baht(Math.abs(x.cash))}`;
      return `<li><span class="dm-mk ${x.kind}${x.kind === 'count' && x.cash < 0 ? ' short' : ''}">${MOVE_LABEL[x.kind]}</span>
        <span class="dm-mt"><b class="money">${amt}</b><small>${new Date(x.at.replace(' ', 'T')).toLocaleString('th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}${x.by ? ' · ' + esc(x.by) : ''}${x.note ? ' · ' + esc(x.note) : ''}</small></span>
        ${owner ? `<button type="button" class="btn ghost sm" data-mdel="${x.id}" aria-label="ลบ ${MOVE_LABEL[x.kind]}">ลบ</button>` : ''}</li>`;
    }).join('');
    $('dMoney').innerHTML = `<div class="dm-head">${icon('wallet')}<b>เงินในร้าน · ${when}<small>นับตั้งแต่ยอดตั้งต้นวันที่ ${thDay(m.end.since, { day: 'numeric', month: 'short', year: '2-digit' })}</small></b></div>
      <div class="dm-tiles">
        <div class="dm-t"><span>${icon('cash')}เงินสดในลิ้นชัก</span><b class="money">฿${baht(m.end.cash)}</b></div>
        <div class="dm-t"><span>${icon('wallet')}เงินในบัญชีธนาคาร</span><b class="money">฿${baht(m.end.bank)}</b></div>
      </div>
      <div class="dm-sum"><span>รวมเงินในร้าน</span><b class="money">฿${baht(m.end.cash + m.end.bank)}</b></div>
      <details class="dm-flow"${moneyForm ? '' : ' open'}><summary>ที่มาของยอด ${esc(thRange(dash.from, dash.to))}</summary>
        <div class="scroll-x"><table class="list"><thead><tr><th></th><th class="num">เงินสด</th><th class="num">ธนาคาร</th></tr></thead><tbody>
          ${s0 ? row('ยอดยกมา (ต้นช่วง)', '฿' + baht(s0.cash), '฿' + baht(s0.bank), 'dm-b') : ''}
          ${row('+ รับจากการขาย', signed(f.sales_cash), signed(f.sales_bank))}
          ${row('− รายจ่าย', signed(-f.exp_cash), signed(-f.exp_bank))}
          ${z(f.deposit) ? row('นำเงินสดเข้าธนาคาร', signed(-f.deposit), signed(f.deposit)) : ''}
          ${z(f.withdraw) ? row('ถอนมาใส่ลิ้นชัก', signed(f.withdraw), signed(-f.withdraw)) : ''}
          ${z(f.diff) ? row(f.diff < 0 ? 'เงินขาดจากการนับ' : 'เงินเกินจากการนับ', signed(f.diff), '-') : ''}
          ${row('คงเหลือ' + (m.live ? ' ตอนนี้' : ' สิ้นช่วง'), '฿' + baht(m.end.cash), '฿' + baht(m.end.bank), 'dm-b')}
        </tbody></table></div>
        ${!s0 ? '<p class="dm-hint">ตั้งยอดตั้งต้นในช่วงนี้ ยอดคงเหลือนับจากวันนั้น</p>' : ''}
      </details>
      ${moneyNote ? `<p class="dm-result">${moneyNote}</p>` : ''}
      ${acts}${form()}
      ${moves ? `<div class="dm-moves"><b>รายการเงินสด / ธนาคารในช่วงนี้</b><ul>${moves}</ul></div>` : ''}`;
  }
  const box = $('dMoney');
  box.querySelectorAll('[data-mf]').forEach(b => b.onclick = () => { moneyForm = moneyForm === b.dataset.mf ? null : b.dataset.mf; moneyNote = ''; renderMoney();
    const first = box.querySelector('.dm-form input:not([type=hidden])'); if (first) first.focus(); });
  if ($('mCancel')) $('mCancel').onclick = () => { moneyForm = null; renderMoney(); };
  if ($('mAll')) $('mAll').onclick = () => { $('mAmt').value = m.end.cash; };
  box.querySelectorAll('[data-mdel]').forEach(b => b.onclick = async () => {
    if (confirm('ลบรายการนี้? ยอดคงเหลือจะคำนวณใหม่') && await act('money_del', { id: Number(b.dataset.mdel) })) { toast('ลบแล้ว'); loadDash(); }
  });
  if ($('mSave')) $('mSave').onclick = async () => {
    const v = id => $(id).value.trim(), note = $('mNote') ? v('mNote') : '';
    let d;
    if (moneyForm === 'open') {
      if (!$('mDate').value || v('mCash') === '' || v('mBank') === '') return alert('ใส่วันที่ เงินสด และเงินในบัญชีให้ครบ (ไม่มีให้ใส่ 0)');
      d = await act('money_open', { date: $('mDate').value, cash: Number(v('mCash')), bank: Number(v('mBank')) });
      if (d) toast('ตั้งยอดตั้งต้นแล้ว');
    } else if (moneyForm === 'count') {
      if (v('mCounted') === '') return alert('ใส่ยอดเงินสดที่นับได้');
      d = await act('money_move', { kind: 'count', counted: Number(v('mCounted')), note });
      if (d) moneyNote = d.diff === 0 ? `นับได้ ฿${baht(d.counted)} ตรงกับระบบพอดี`
        : `นับได้ ฿${baht(d.counted)} · ระบบคาดไว้ ฿${baht(d.expected)} · <b class="${d.diff < 0 ? 'neg' : 'pos'}">${d.diff < 0 ? 'ขาด' : 'เกิน'} ฿${baht(Math.abs(d.diff))}</b>`;
    } else {
      if (!(Number(v('mAmt')) > 0)) return alert('ใส่จำนวนเงิน');
      d = await act('money_move', { kind: moneyForm, amount: Number(v('mAmt')), note });
      if (d) toast(`${MOVE_LABEL[moneyForm]} ฿${baht(d.amount)} แล้ว`);
    }
    if (d) { moneyForm = null; loadDash(); }
  };
}

/* ---------- one day, in a sheet that springs up from the bottom ---------- */
let dayOpen = null; // the day showing in the sheet, so a change to one of its bills can redraw it
async function openDay(k) {
  dayOpen = k;
  const m = $('daySheet');
  $('dsTitle').textContent = thDay(k, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  $('dsBody').innerHTML = '<p class="muted">กำลังโหลด…</p>';
  if (m.classList.contains('hidden')) {
    m.classList.remove('hidden', 'closing');
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      m.classList.add('opening');
      m.querySelector('.sheet').addEventListener('animationend', () => m.classList.remove('opening'), { once: true });
    }
  }
  const d = await act(`bills&from=${k}&to=${k}`);
  if (!d || dayOpen !== k) return;
  // the bill sheet's buttons look bills up in the report list
  d.bills.forEach(b => { if (!report.bills.some(x => x.no === b.no)) report.bills.push(b); });
  renderDay(k, d.bills);
}
function closeDay() {
  const m = $('daySheet');
  dayOpen = null;
  if (m.classList.contains('hidden')) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return m.classList.add('hidden');
  m.classList.remove('opening'); m.classList.add('closing');
  m.querySelector('.sheet').addEventListener('animationend', () => { if (m.classList.contains('closing')) m.classList.replace('closing', 'hidden'); }, { once: true });
}
$('dsClose').onclick = closeDay;
$('daySheet').onclick = e => { if (e.target.id === 'daySheet') closeDay(); };
document.addEventListener('keydown', e => { if (e.key === 'Escape' && dayOpen && $('billView').classList.contains('hidden')) closeDay(); });
function renderDay(k, bills) {
  const ok = bills.filter(b => !b.void), total = ok.reduce((a, b) => a + b.total, 0);
  const exps = dash.expenses.filter(e => e.date === k), exp = exps.reduce((a, e) => a + e.amount, 0);
  const byMethod = {};
  ok.forEach(b => {
    if (b.method === 'mixed') { byMethod.cash = (byMethod.cash || 0) + b.total - b.transfer; byMethod.transfer = (byMethod.transfer || 0) + b.transfer; }
    else byMethod[b.method] = (byMethod[b.method] || 0) + b.total;
  });
  const bal = dash.money.days[k];
  const stat = (label, v, cls = '') => `<div class="ds2-stat ${cls}"><small>${label}</small><b class="money">${v}</b></div>`;
  $('dsBody').innerHTML = `
    <div class="ds2-stats">
      ${stat('ยอดขาย', '฿' + baht(total), 'inc')}${stat('รายจ่าย', '฿' + baht(exp), 'exp')}
      ${stat('กำไร', (total - exp < 0 ? '-฿' : '฿') + baht(Math.abs(total - exp)), total - exp < 0 ? 'exp' : 'inc')}
      ${stat('บิล', ok.length + (bills.length > ok.length ? ` <small>(ยกเลิก ${bills.length - ok.length})</small>` : ''))}
    </div>
    ${Object.keys(byMethod).length ? `<div class="ds2-meth">${Object.entries(byMethod).map(([mk, v]) => `<span>${METHODS[mk] || mk} <b class="money">฿${baht(v)}</b></span>`).join('')}</div>` : ''}
    ${bal ? `<div class="ds2-bal"><span>${icon('cash')}เงินสดสิ้นวัน <b class="money">฿${baht(bal.cash)}</b></span><span>${icon('wallet')}ธนาคารสิ้นวัน <b class="money">฿${baht(bal.bank)}</b></span></div>` : ''}
    <h3 class="ds2-h">บิล <small>กดเพื่อดูรายการและแก้ไข</small></h3>
    <div class="ds2-bills">${bills.slice().reverse().map(b => `<button type="button" class="ds2-bill${b.void ? ' void' : ''}" data-dbill="${b.no}">
        <span class="ds2-no">#${billNo(b)}</span>
        <span class="ds2-mid"><b>โต๊ะ ${esc(b.table)}</b><small>${toDate(b.date).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} · ${b.void ? 'ยกเลิก' : METHODS[b.method] || b.method}${b.cashier ? ' · ' + esc(b.cashier) : ''}</small></span>
        <b class="ds2-amt money">฿${baht(b.total)}</b>${icon('next')}</button>`).join('') || '<p class="muted">ไม่มีบิลวันนี้</p>'}</div>
    ${exps.length ? `<h3 class="ds2-h">รายจ่าย</h3><div class="ds2-exps">${exps.map(e => `<div class="ds2-exp"><span><b>${esc(e.cat)}</b>${e.source === 'bank' ? ' <span class="tag xsrc">โอน</span>' : ''}<small>${esc(e.note)}</small></span><b class="money">฿${baht(e.amount)}</b></div>`).join('')}</div>` : ''}`;
  $('dsBody').querySelectorAll('[data-dbill]').forEach(x => x.onclick = () => viewBill(report.bills.find(b => b.no == x.dataset.dbill)));
  $('daySheet').classList.toggle('hidemoney', dashHide);
}
