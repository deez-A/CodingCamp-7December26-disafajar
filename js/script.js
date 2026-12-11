'use strict';
const $ = id => document.getElementById(id);
const categories = ['Food', 'Transport', 'Fun'];
const currency = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });
const format = n => currency.format(n);
const keys = { transactions: 'expenseTransactions', theme: 'expenseTheme' };
const charts = {};
let transactions = [];
let storageReadable = true;
function warn(message) { $('storage-status').textContent = message; $('storage-status').hidden = false; }
function validTransaction(t) { return t && typeof t.id === 'string' && t.id.length > 0 && typeof t.itemName === 'string' && t.itemName.trim() && t.itemName.length <= 120 && Number.isSafeInteger(t.amount) && t.amount > 0 && categories.includes(t.category) && typeof t.createdAt === 'string' && Number.isFinite(Date.parse(t.createdAt)); }
function loadTransactions() {
  try {
    const raw = localStorage.getItem(keys.transactions);
    if (raw === null) return [];
    const data = JSON.parse(raw);
    if (!Array.isArray(data) || !data.every(validTransaction) || new Set(data.map(t => t.id)).size !== data.length || !Number.isSafeInteger(total(data))) throw new Error('Invalid data');
    return data;
  } catch { storageReadable = false; warn('Saved transactions could not be read. Changes will not overwrite existing storage.'); return []; }
}
function saveTransactions() {
  if (!storageReadable) return;
  try { localStorage.setItem(keys.transactions, JSON.stringify(transactions)); }
  catch { warn('Unable to save transactions. Changes may be lost after refresh.'); }
}
function total(items) { return items.reduce((sum, t) => sum + t.amount, 0); }
function categoryTotals(items) { return categories.map(c => total(items.filter(t => t.category === c))); }
function element(tag, text, className) { const node = document.createElement(tag); if (text !== undefined) node.textContent = text; if (className) node.className = className; return node; }
function addTransaction(event) {
  event.preventDefault();
  const itemName = $('item').value.trim(), amount = Number($('amount').value), category = $('category').value;
  const error = !itemName || itemName.length > 120 ? 'Enter an item name (1–120 characters).' : !Number.isSafeInteger(amount) || amount <= 0 || !Number.isSafeInteger(total(transactions) + amount) ? 'Enter a positive whole Rupiah amount within the supported range.' : !categories.includes(category) ? 'Select Food, Transport, or Fun.' : '';
  $('form-error').textContent = error; $('form-error').hidden = !error;
  if (error) return;
  const id = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  transactions.unshift({ id, itemName, amount, category, createdAt: new Date().toISOString() });
  saveTransactions(); $('transaction-form').reset(); refreshDashboard(); $('feedback').textContent = 'Transaction added.'; $('item').focus();
}
function deleteTransaction(id) { transactions = transactions.filter(t => t.id !== id); saveTransactions(); refreshDashboard(); $('feedback').textContent = 'Transaction deleted.'; }
function sortedTransactions() {
  const items = [...transactions]; const newest = (a,b) => Date.parse(b.createdAt)-Date.parse(a.createdAt);
  const sort = $('sort').value;
  return items.sort((a,b) => sort === 'old' ? -newest(a,b) : sort === 'low' ? a.amount-b.amount || newest(a,b) : sort === 'high' ? b.amount-a.amount || newest(a,b) : sort === 'category' ? a.category.localeCompare(b.category) || newest(a,b) : newest(a,b));
}
function renderTransactions() {
  const list = $('transactions'); list.replaceChildren();
  if (!transactions.length) { const empty = element('div', undefined, 'empty'); empty.append(element('strong','No transactions yet'), element('p','Add your first expense to get started.')); list.append(empty); return; }
  for (const t of sortedTransactions()) {
    const row = element('div', undefined, 'transaction');
    const icon = element('span', t.category[0], `category-icon ${t.category.toLowerCase()}`); icon.setAttribute('aria-hidden','true');
    const description = element('div'); description.append(element('strong',t.itemName),element('small',`${t.category} · ${new Date(t.createdAt).toLocaleDateString('en-GB')}`));
    const remove = element('button','×','delete'); remove.type='button'; remove.setAttribute('aria-label',`Delete ${t.itemName}`); remove.addEventListener('click',()=>deleteTransaction(t.id));
    row.append(icon,description,element('span',format(t.amount),'money'),remove); list.append(row);
  }
}
function chartColors() { const s=getComputedStyle(document.documentElement); return categories.map(c=>s.getPropertyValue(`--${c.toLowerCase()}`).trim()); }
function renderChart(prefix, items) {
  const values=categoryTotals(items), sum=total(items), legend=$(`${prefix}-legend`), canvas=$(`${prefix}-chart`), empty=$(`${prefix}-empty`);
  legend.replaceChildren(); categories.forEach((c,i)=>{ const row=element('div',undefined,'legend-row'); const dot=element('span',undefined,`dot ${c.toLowerCase()}`); dot.setAttribute('aria-hidden','true'); const info=element('div'); info.append(element('small',`${c} · ${sum ? Math.round(values[i]/sum*100) : 0}%`),element('strong',format(values[i]))); row.append(dot,info); legend.append(row); });
  canvas.setAttribute('aria-label',categories.map((c,i)=>`${c}: ${format(values[i])}`).join(', '));
  if (typeof Chart === 'undefined') { canvas.hidden=true; empty.hidden=false; empty.textContent='Chart unavailable. See category totals.'; return; }
  empty.hidden=!!sum; empty.textContent=prefix==='all'?'No spending yet':'No spending this month';
  const colors=chartColors(), neutral=getComputedStyle(document.documentElement).getPropertyValue('--border').trim();
  const dataset={data:sum?values:[1,0,0],backgroundColor:sum?colors:[neutral,neutral,neutral],borderWidth:0,hoverOffset:sum?4:0};
  if (!charts[prefix]) charts[prefix]=new Chart(canvas,{type:'doughnut',data:{labels:categories,datasets:[dataset]},options:{responsive:true,maintainAspectRatio:false,cutout:'74%',animation:{duration:matchMedia('(prefers-reduced-motion: reduce)').matches?0:250},plugins:{legend:{display:false},tooltip:{enabled:!!sum,callbacks:{label:ctx=>`${ctx.label}: ${format(ctx.raw)}`}}}}});
  else { charts[prefix].data.datasets[0]=dataset; charts[prefix].options.plugins.tooltip.enabled=!!sum; charts[prefix].update(); }
}
function setupPeriods() {
  const now=new Date(); const month=$('month'), year=$('year');
  for(let i=0;i<12;i++){const option=element('option',new Date(2000,i,1).toLocaleDateString('en',{month:'short'}));option.value=String(i);month.append(option);}
  month.value=String(now.getMonth()); updateYears(now.getFullYear());
}
function updateYears(selected=Number($('year').value)||new Date().getFullYear()) {
  const current=new Date().getFullYear(); const years=new Set([current-1,current,current+1,selected]); transactions.forEach(t=>years.add(new Date(t.createdAt).getFullYear()));
  $('year').replaceChildren(); [...years].sort((a,b)=>b-a).forEach(y=>{const option=element('option',String(y));option.value=String(y);$('year').append(option);}); $('year').value=String(selected);
}
function renderMonthlySummary() { const month=Number($('month').value), year=Number($('year').value); const items=transactions.filter(t=>{const d=new Date(t.createdAt);return d.getFullYear()===year&&d.getMonth()===month;}); $('monthly-total').textContent=format(total(items)); $('monthly-count').textContent=`${items.length} transaction${items.length===1?'':'s'}`; renderChart('month',items); }
function refreshDashboard() { $('total').textContent=format(total(transactions)); $('count').textContent=`${transactions.length} transaction${transactions.length===1?'':'s'}`; renderTransactions(); renderChart('all',transactions); updateYears(); renderMonthlySummary(); }
function setTheme(theme, persist=false) { document.documentElement.dataset.theme=theme; $('theme').textContent=theme==='dark'?'☀ Light mode':'☾ Dark mode'; $('theme').setAttribute('aria-label',`Switch to ${theme==='dark'?'light':'dark'} mode`); if(persist){try{localStorage.setItem(keys.theme,theme);}catch{warn('Unable to save theme preference.');} renderChart('all',transactions);renderMonthlySummary();} }
function initApp() { transactions=loadTransactions(); let theme='dark';try{if(localStorage.getItem(keys.theme)==='light')theme='light';}catch{warn('Browser storage is unavailable.');}setupPeriods();setTheme(theme);$('transaction-form').addEventListener('submit',addTransaction);$('sort').addEventListener('change',renderTransactions);$('month').addEventListener('change',renderMonthlySummary);$('year').addEventListener('change',renderMonthlySummary);$('theme').addEventListener('click',()=>setTheme(document.documentElement.dataset.theme==='dark'?'light':'dark',true));$('jump').addEventListener('click',()=>{$('item').focus();$('entry').scrollIntoView({block:'nearest'});});refreshDashboard(); }
initApp();