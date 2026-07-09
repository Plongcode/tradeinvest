/* ============ TradeInvest — демо криптобиржа ============ */
const STORE_KEY = 'tradeinvest_state_v1';

const COINS = [
  {id:'bitcoin',      sym:'BTC', name:'Bitcoin',   pair:'BTCUSDT'},
  {id:'ethereum',     sym:'ETH', name:'Ethereum',  pair:'ETHUSDT'},
  {id:'binancecoin',  sym:'BNB', name:'BNB',       pair:'BNBUSDT'},
  {id:'solana',       sym:'SOL', name:'Solana',    pair:'SOLUSDT'},
  {id:'ripple',       sym:'XRP', name:'XRP',       pair:'XRPUSDT'},
  {id:'cardano',      sym:'ADA', name:'Cardano',   pair:'ADAUSDT'},
  {id:'dogecoin',     sym:'DOGE',name:'Dogecoin',  pair:'DOGEUSDT'},
  {id:'avalanche-2',  sym:'AVAX',name:'Avalanche', pair:'AVAXUSDT'},
  {id:'tron',         sym:'TRX', name:'TRON',      pair:'TRXUSDT'},
  {id:'polkadot',     sym:'DOT', name:'Polkadot',  pair:'DOTUSDT'},
];

const DEFAULT_STATE = {
  user:null,
  mode:'demo',
  demo:{
    balance:10000,
    assets:{USDT:0, BTC:0, ETH:0, BNB:0, SOL:0, XRP:0, ADA:0, DOGE:0, AVAX:0, TRX:0, DOT:0},
    positions:[],
    history:[],
  },
  real:{
    balance:0,
    assets:{USDT:0, BTC:0, ETH:0, BNB:0, SOL:0, XRP:0, ADA:0, DOGE:0, AVAX:0, TRX:0, DOT:0},
    positions:[],
    history:[],
  },
  prices:{},
};

let state = loadState();
let currentSide = 'buy';
let currentSymbol = 'BTCUSDT';

function acc(){ return state[state.mode]; }

/* ---------- СЧЕТА (ДЕМО / РЕАЛЬНЫЙ) ---------- */
const ACCOUNT_META = {
  demo:{name:'Демо счёт', desc:'Учебный счёт $10,000', color:'var(--cyan)'},
  real:{name:'Реальный счёт', desc:'Пополнение с крипто-кошелька', color:'var(--green)'},
};
function setMode(mode){
  state.mode=mode; saveState();
  renderAccountsUI(); updateModeUI();
  renderPrices(); renderWallet(); renderPositions(); updateBalanceUI();
  toast(mode==='demo'?'Демо-счёт активен':'Реальный счёт активен');
}
function updateModeUI(){
  document.getElementById('chipLabel').textContent = state.mode==='demo'?'Демо баланс':'Реальный баланс';
  document.getElementById('balanceChip').classList.toggle('real',state.mode==='real');
}

/* Клик по балансу -> меню счетов */
document.getElementById('balanceChip').addEventListener('click',()=>{
  if(!state.user){ openAuth(); return; }
  renderAccountsUI();
  document.getElementById('accountsModal').classList.add('active');
});
function renderAccountsUI(){
  const wrap=document.getElementById('accountList'); if(!wrap) return;
  wrap.innerHTML = Object.keys(ACCOUNT_META).map(mode=>{
    const m=ACCOUNT_META[mode];
    const a=state[mode];
    const active = state.mode===mode;
    return `<div class="account-item ${active?'active':''}" data-account="${mode}">
      <div class="account-dot" style="background:${m.color}"></div>
      <div class="account-info">
        <b>${m.name}</b>
        <span>${m.desc}</span>
      </div>
      <div class="account-bal">${fmt(a.balance)}</div>
      ${active?'<span class="account-cur">текущий</span>':''}
    </div>`;
  }).join('');
}
document.addEventListener('click',e=>{
  const ai=e.target.closest('[data-account]');
  if(ai){
    const mode=ai.dataset.account;
    if(mode!==state.mode){
      setMode(mode);
      closeModal('accountsModal');
    } else {
      closeModal('accountsModal');
    }
  }
});

/* ---------- ПОПОЛНЕНИЕ РЕАЛЬНОГО СЧЁТА (КРИПТО) ---------- */
function randomAddr(coin){
  const hex='0123456789abcdef';
  let s='';
  const len = coin==='BTC'?34:42;
  for(let i=0;i<len;i++) s+=hex[Math.floor(Math.random()*16)];
  return (coin==='BTC'?'bc1q':(coin==='ETH'||coin==='BNB'?'0x':'T'))+s;
}
document.getElementById('depCoin').addEventListener('change',updateDepAddr);
function updateDepAddr(){
  const coin=document.getElementById('depCoin').value.split(' ')[0];
  document.getElementById('depAddr').textContent = randomAddr(coin);
}
document.getElementById('depCopy').addEventListener('click',()=>{
  const t=document.getElementById('depAddr').textContent;
  navigator.clipboard?.writeText(t);
  document.getElementById('depCopy').textContent='Скопировано';
  setTimeout(()=>document.getElementById('depCopy').textContent='Копировать',1500);
});
document.getElementById('depConfirm').addEventListener('click',()=>{
  const amt=parseFloat(document.getElementById('depAmount').value)||0;
  if(amt<=0) return toast('Введите сумму');
  state.real.balance+=amt;
  state.real.history.unshift({type:'deposit',detail:'Пополнение реального счёта (крипто)',amount:amt,date:new Date().toISOString()});
  saveState();
  closeModal('cryptoDepositModal');
  renderWallet(); updateBalanceUI();
  document.getElementById('depNote').textContent='Платёж подтверждён (имитация). Счёт пополнен.';
  toast('Реальный счёт пополнен: '+fmt(amt));
});

function loadState(){
  try{
    const s = JSON.parse(localStorage.getItem(STORE_KEY));
    if(s && s.prices){
      // миграция со старой структуры (state.balance -> state.demo/real)
      if(!s.demo || !s.real){
        const bal = s.balance||10000;
        const assets = s.assets||DEFAULT_STATE.demo.assets;
        s.demo = {balance:bal, assets:JSON.parse(JSON.stringify(assets)), positions:s.positions||[], history:s.history||[]};
        s.real = JSON.parse(JSON.stringify(DEFAULT_STATE.real));
        s.mode = 'demo';
      }
      if(!s.mode) s.mode='demo';
      return s;
    }
  }catch(e){}
  return JSON.parse(JSON.stringify(DEFAULT_STATE));
}
function saveState(){ localStorage.setItem(STORE_KEY, JSON.stringify(state)); }

/* ---------- ЦЕНЫ (CoinGecko) ---------- */
async function fetchPrices(){
  const ids = COINS.map(c=>c.id).join(',');
  try{
    const r = await fetch(`https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=${ids}&sparkline=true&price_change_percentage=24h`);
    if(!r.ok) throw new Error('api');
    const data = await r.json();
    const map = {};
    data.forEach(d=>{
      const c = COINS.find(x=>x.id===d.id);
      if(c) map[c.sym] = {
        price:d.current_price, change:d.price_change_percentage_24h||0,
        spark:d.sparkline_in_7d?.price||[]
      };
    });
    state.prices = map;
    saveState();
    renderPrices();
  }catch(e){
    // оффлайн — используем последние сохранённые
    renderPrices();
  }
}

const fmt = n => '$'+Number(n).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const fmtFull = n => Number(n).toLocaleString('en-US',{maximumFractionDigits:8});

/* ---------- РЕНДЕР РЫНКОВ ---------- */
function renderPrices(){
  const list = document.getElementById('marketList');
  if(!list) return;
  list.innerHTML = COINS.map(c=>{
    const p = state.prices[c.sym];
    if(!p) return '';
    const up = p.change>=0;
    const spark = p.spark.slice(-24);
    const max = Math.max(...spark), min = Math.min(...spark);
    const bars = spark.map(v=>{
      const h = max===min?50:((v-min)/(max-min))*100;
      return `<i style="height:${Math.max(8,h)}%"></i>`;
    }).join('');
    return `<div class="market-row">
      <div class="asset"><div class="ic">${c.sym.slice(0,2)}</div><div><b>${c.sym}/USDT</b><br><small>${c.name}</small></div></div>
      <div class="m-price">${fmt(p.price)}</div>
      <div class="${up?'up':'down'}">${up?'+':''}${p.change.toFixed(2)}%</div>
      <div class="m-spark">${bars}</div>
      <button class="m-btn" data-trade="${c.pair}">Торговать</button>
    </div>`;
  }).join('');

  // hero
  const hero = state.prices.BTC;
  if(hero){
    document.getElementById('heroPrice').textContent = fmt(hero.price);
    const hc = document.getElementById('heroChange');
    hc.textContent = (hero.change>=0?'+':'')+hero.change.toFixed(2)+'%';
    hc.className = 'ticker-change '+(hero.change>=0?'up':'down');
    const sp = hero.spark.slice(-30);
    const mx=Math.max(...sp),mn=Math.min(...sp);
    document.getElementById('heroSpark').innerHTML = sp.map(v=>{
      const h=mx===mn?50:((v-mn)/(mx-mn))*100;
      return `<i style="height:${Math.max(10,h)}%"></i>`;
    }).join('');
  }
  // stats
  const total = COINS.reduce((a,c)=>a+(state.prices[c.sym]?.price||0),0);
  document.getElementById('marketStats').innerHTML = `
    <div class="stat"><b>${COINS.length}</b><span>Активов</span></div>
    <div class="stat"><b>${fmt(total)}</b><span>Сумма топ-10</span></div>
    <div class="stat"><b>24/7</b><span>Торговля</span></div>`;

  updateBalanceUI();
  renderPositions();
  updateTradePanel();
}

// Кнопка «Торговать» в рынках -> открыть график нужной монеты
document.addEventListener('click',e=>{
  const t=e.target.closest('[data-trade]');
  if(t){
    currentSymbol=t.dataset.trade;
    const sel=document.getElementById('symbolSelect');
    if(sel) sel.value=currentSymbol;
    showView('trade');
  }
});

/* ---------- НАВИГАЦИЯ ---------- */
function showView(v){
  document.querySelectorAll('.view').forEach(s=>s.classList.remove('active'));
  document.getElementById('view-'+v)?.classList.add('active');
  document.querySelectorAll('.nav a').forEach(a=>a.classList.toggle('active', a.dataset.view===v));
  document.getElementById('mobileMenu').classList.remove('active');
  if(v==='trade') initChart();
  if(v==='wallet') renderWallet();
  if(v==='traders') renderTraders();
  if(v==='history') renderHistory();
  window.scrollTo({top:0,behavior:'smooth'});
}

document.addEventListener('click',e=>{
  const navEl = e.target.closest('[data-view]');
  if(navEl){ e.preventDefault(); showView(navEl.dataset.view); }
});

/* ---------- TRADINGVIEW ---------- */
let tvWidget=null;
function initChart(){
  const sym = currentSymbol;
  const box = document.getElementById('tvChart');
  if(!box) return;
  box.innerHTML='';
  tvWidget = new TradingView.widget({
    container_id:'tvChart',
    autosize:true,
    symbol:'BINANCE:'+sym,
    interval:document.querySelector('.ctab.active')?.dataset.tf||'15',
    timezone:'Europe/Moscow',
    theme:'dark',
    style:'1',
    locale:'ru',
    toolbar_bg:'#0a0f1f',
    enable_publishing:false,
    hide_side_toolbar:false,
    hide_legend:false,
    allow_symbol_change:false,
    save_image:false,
    backgroundColor:'#0a0f1f',
    gridColor:'#1c2a4a',
    disabled_features:[
      'use_localstorage_for_settings',
      'header_symbol_search',
      'header_compare',
      'header_interval_dialog_button',
      'edit_buttons_in_legend',
      'show_chart_property_page',
      'chart_crosshair_menu',
      'display_market_status',
      'go_to_date',
      'header_screenshot'
    ],
    overrides:{
      'paneProperties.background':'#0a0f1f',
      'paneProperties.vertGridProperties.color':'#1c2a4a',
      'paneProperties.horzGridProperties.color':'#1c2a4a',
      'symbolWatermarkProperties.transparency':90
    }
  });
}
document.querySelectorAll('.ctab').forEach(b=>{
  b.addEventListener('click',()=>{
    document.querySelectorAll('.ctab').forEach(x=>x.classList.remove('active'));
    b.classList.add('active');
    if(tvWidget) initChart();
  });
});

/* ---------- ПАНЕЛЬ ТОРГОВЛИ ---------- */
function buildSymbolSelect(){
  const sel = document.getElementById('symbolSelect');
  sel.innerHTML = COINS.map(c=>`<option value="${c.pair}">${c.sym}/USDT</option>`).join('');
  sel.value = currentSymbol;
  sel.addEventListener('change',()=>{ currentSymbol=sel.value; updateTradePanel(); initChart(); });
}
function updateTradePanel(){
  const sym = currentSymbol.replace('USDT','');
  const p = state.prices[sym];
  if(!p) return;
  document.getElementById('tradePrice').textContent = fmt(p.price);
  const tc = document.getElementById('tradeChange');
  tc.textContent = (p.change>=0?'+':'')+p.change.toFixed(2)+'%';
  tc.className = 'trade-change '+(p.change>=0?'up':'down');
  document.getElementById('orderPrice').textContent = fmt(p.price);
  updateOrderReceive();
}
function updateOrderReceive(){
  const sym = currentSymbol.replace('USDT','');
  const p = state.prices[sym]; if(!p) return;
  const amt = parseFloat(document.getElementById('orderAmount').value)||0;
  const recv = currentSide==='buy' ? amt/p.price : amt*p.price;
  document.getElementById('orderReceive').textContent = fmtFull(recv)+' '+(currentSide==='buy'?sym:'USDT');
}
document.getElementById('sideBuy').addEventListener('click',()=>setSide('buy'));
document.getElementById('sideSell').addEventListener('click',()=>setSide('sell'));
function setSide(s){
  currentSide=s;
  document.getElementById('sideBuy').classList.toggle('active',s==='buy');
  document.getElementById('sideSell').classList.toggle('active',s==='sell');
  updateOrderReceive();
}
document.getElementById('orderAmount').addEventListener('input',updateOrderReceive);
document.querySelectorAll('.quick-amts [data-amt]').forEach(b=>{
  b.addEventListener('click',()=>{
    const a=b.dataset.amt;
    document.getElementById('orderAmount').value = a==='max' ? Math.floor(acc().balance) : a;
    updateOrderReceive();
  });
});

document.getElementById('placeOrder').addEventListener('click',()=>{
  if(!state.user){ openAuth(); return; }
  const sym = currentSymbol.replace('USDT','');
  const p = state.prices[sym]; if(!p) return;
  const usdt = parseFloat(document.getElementById('orderAmount').value)||0;
  if(usdt<=0) return toast('Введите сумму');
  if(currentSide==='buy' && usdt>acc().balance) return toast('Недостаточно USDT');
  const qty = usdt/p.price;
  if(currentSide==='sell'){
    if(qty>acc().assets[sym]) return toast('Недостаточно '+sym);
  }
  // исполняем сделку
  if(currentSide==='buy'){
    acc().balance -= usdt;
    acc().assets[sym] += qty;
  }else{
    acc().assets[sym] -= qty;
    acc().balance += usdt;
  }
  const pos = {
    id:Date.now(), sym, side:currentSide, qty, price:p.price,
    usdt, date:new Date().toISOString()
  };
  acc().positions.unshift(pos);
  acc().history.unshift({type:'trade', detail:`${currentSide==='buy'?'Купля':'Продажа'} ${qty.toFixed(4)} ${sym}`, amount:(currentSide==='buy'?-usdt:usdt), date:pos.date});
  // авто-закрытие демо-позиции для PnL истории
  saveState();
  renderWallet(); renderPositions(); updateBalanceUI();
  toast('Ордер исполнен: '+sym);
});

function renderPositions(){
  const el = document.getElementById('positionsList');
  if(!el) return;
  if(!acc().positions.length){ el.innerHTML='<p class="empty">Нет открытых позиций</p>'; return; }
  el.innerHTML = acc().positions.map(p=>{
    const cur = state.prices[p.sym]?.price||p.price;
    const pnl = (cur-p.price)*p.qty*(p.side==='sell'?-1:1);
    const pct = (pnl/(p.usdt))*100;
    return `<div class="pos">
      <div class="ptop"><span>${p.sym} <small style="color:var(--muted)">${p.side==='buy'?'LONG':'SHORT'}</small></span>
      <button class="m-btn" data-close-pos="${p.id}">Закрыть</button></div>
      <div class="prow"><span>Цена входа</span><b>${fmt(p.price)}</b></div>
      <div class="prow"><span>Кол-во</span><b>${p.qty.toFixed(4)}</b></div>
      <div class="prow"><span>PnL</span><b class="${pnl>=0?'up':'down'}">${pnl>=0?'+':''}${fmt(pnl)} (${pct.toFixed(2)}%)</b></div>
    </div>`;
  }).join('');
}
document.addEventListener('click',e=>{
  const cp=e.target.closest('[data-close-pos]');
  if(cp){
    const id=+cp.dataset.closePos;
    const p=acc().positions.find(x=>x.id===id);
    if(p){
      const cur=state.prices[p.sym]?.price||p.price;
      const pnl=(cur-p.price)*p.qty*(p.side==='sell'?-1:1);
      if(p.side==='buy'){
        acc().balance += p.qty*cur;
      }else{
        acc().balance -= p.qty*cur; acc().assets[p.sym]+=p.qty;
      }
      acc().history.unshift({type:'trade',detail:`Закрытие ${p.sym} · PnL ${pnl>=0?'+':''}${fmt(pnl)}`,amount:0,date:new Date().toISOString()});
      acc().positions=acc().positions.filter(x=>x.id!==id);
      saveState(); renderWallet(); renderPositions(); updateBalanceUI();
      toast('Позиция закрыта');
    }
  }
});

/* ---------- БАЛАНС / КОШЕЛЁК ---------- */
// Показываемый баланс = свободные USDT + плавающий PnL открытых позиций.
// Деньги при открытии сделки уже списаны из acc().balance (реально сняты со счёта).
function totalEquity(){
  let eq = acc().balance;
  for(const p of acc().positions){
    const cur = state.prices[p.sym]?.price||p.price;
    const pnl = (cur - p.price) * p.qty * (p.side==='sell' ? -1 : 1);
    eq += pnl;
  }
  return eq;
}
function updateBalanceUI(){
  const eq = totalEquity();
  const invested = acc().positions.reduce((a,p)=>a+p.usdt,0);
  document.getElementById('headerBalance').textContent = fmt(eq);
  const wb = document.getElementById('walletBalance');
  if(wb) wb.textContent = fmt(eq);
  const we = document.getElementById('walletEquity');
  if(we) we.textContent = 'Свободно USDT: '+fmt(acc().balance)+' · В позициях: '+fmt(invested);
}
function renderWallet(){
  const wrap = document.getElementById('walletAssets');
  if(!wrap) return;
  // сколько каждой монеты заблокировано в открытых позициях
  const locked = {};
  for(const p of acc().positions){
    if(!locked[p.sym]) locked[p.sym]=0;
    locked[p.sym] += p.qty;
  }
  const rows = ['USDT',...COINS.map(c=>c.sym)];
  wrap.innerHTML = rows.map(sym=>{
    const free = (acc().assets[sym]||0) - (locked[sym]||0);
    const amt = sym==='USDT' ? acc().assets[sym] : free;
    const usd = sym==='USDT'?amt:amt*(state.prices[sym]?.price||0);
    const c = COINS.find(x=>x.sym===sym);
    const inPos = locked[sym] ? `<div class="ac-usd" style="color:var(--blue2)">в позиции: ${locked[sym].toFixed(4)} ${sym}</div>` : '';
    return `<div class="asset-card">
      <div class="ac-top"><div class="ic">${sym.slice(0,2)}</div><div><b>${sym}</b><br><small style="color:var(--muted)">${sym==='USDT'?'Tether':c?.name||''}</small></div></div>
      <div class="ac-amt">${sym==='USDT'?fmt(amt):amt.toFixed(4)+' '+sym}</div>
      <div class="ac-usd">${fmt(usd)}</div>
      ${inPos}
    </div>`;
  }).join('');
  updateBalanceUI();
}

/* депозит / вывод */
let moneyMode='deposit';
document.getElementById('depositBtn').addEventListener('click',()=>{
  if(!state.user){ openAuth(); return; }
  if(state.mode==='real'){
    updateDepAddr();
    document.getElementById('cryptoDepositModal').classList.add('active');
  } else {
    openMoney('deposit');
  }
});
document.getElementById('withdrawBtn').addEventListener('click',()=>openMoney('withdraw'));
function openMoney(mode){
  if(!state.user){ openAuth(); return; }
  moneyMode=mode;
  const isW = mode==='withdraw';
  const real = state.mode==='real';
  document.getElementById('moneyTitle').textContent = mode==='deposit'?'Пополнение демо-счёта':'Вывод средств';
  document.getElementById('moneySub').textContent = mode==='deposit'
    ? 'Демо-режим: средства виртуальные.'
    : 'Укажите сумму и адрес кошелька (демо).';
  document.getElementById('walletAddrField').style.display = isW?'flex':'none';
  document.getElementById('networkField').style.display = isW?'flex':'none';
  if(isW){
    document.getElementById('withdrawAddress').value = state.user.wallet||'';
    document.getElementById('withdrawNetwork').value = state.user.network||'TRC-20 (Tron)';
  }
  document.getElementById('moneyModal').classList.add('active');
}
document.querySelectorAll('[data-mamt]').forEach(b=>{
  b.addEventListener('click',()=>document.getElementById('moneyAmount').value=b.dataset.mamt);
});
document.getElementById('moneyConfirm').addEventListener('click',()=>{
  const amt=parseFloat(document.getElementById('moneyAmount').value)||0;
  if(amt<=0) return toast('Введите сумму');
  const isReal = state.mode==='real';
  if(moneyMode==='deposit'){
    acc().balance+=amt;
    acc().history.unshift({type:'deposit',detail:'Пополнение демо-счёта',amount:amt,date:new Date().toISOString()});
  }else{
    if(amt>acc().balance) return toast('Недостаточно средств');
    const addr=document.getElementById('withdrawAddress').value.trim();
    const net=document.getElementById('withdrawNetwork').value;
    if(!addr) return toast('Укажите адрес кошелька');
    state.user.wallet=addr; state.user.network=net;
    acc().balance-=amt;
    acc().history.unshift({type:'withdraw',detail:`Вывод ${net} → ${addr.slice(0,10)}…`,amount:-amt,date:new Date().toISOString()});
  }
  saveState(); closeModal('moneyModal'); renderWallet(); updateBalanceUI();
  toast(moneyMode==='deposit'?'Счёт пополнен':'Средства выведены');
});

/* ---------- ТОП ТРЕЙДЕРОВ ---------- */
const TRADERS = [
  {n:'CryptoWolf', pnl:342.5, win:78, trades:412, style:'Скальпинг', c:'#2563ff'},
  {n:'DiamondHands', pnl:287.1, win:71, trades:203, style:'HODL', c:'#22d3ee'},
  {n:'MoonTrader', pnl:254.8, win:65, trades:530, style:'Swing', c:'#3b82f6'},
  {n:'QuantQueen', pnl:221.3, win:83, trades:188, style:'Алготрейдинг', c:'#7c3aed'},
  {n:'SatoshiJr', pnl:198.7, win:69, trades:345, style:'Дейтрейдинг', c:'#2563ff'},
  {n:'BullRunner', pnl:176.2, win:74, trades:298, style:'Тренд', c:'#22d3ee'},
  {n:'AltCoinKing', pnl:154.9, win:62, trades:611, style:'Альткоины', c:'#3b82f6'},
  {n:'ZenTrader', pnl:133.4, win:80, trades:142, style:'Позиционный', c:'#7c3aed'},
];
function renderTraders(){
  const list=document.getElementById('tradersList'); if(!list) return;
  list.innerHTML = TRADERS.map((t,i)=>{
    const init=t.n.slice(0,2).toUpperCase();
    return `<div class="trader-row">
      <span>${i+1}</span>
      <div class="t-name"><div class="avatar" style="background:${t.c}">${init}</div><div><b>${t.n}</b><br><small style="color:var(--muted)">@${t.n.toLowerCase()}</small></div></div>
      <span class="up">+${t.pnl}%</span>
      <span>${t.win}%</span>
      <span>${t.trades}</span>
      <span class="t-badge">${t.style}</span>
    </div>`;
  }).join('');
}

/* ---------- ИСТОРИЯ ---------- */
let histFilter='all';
document.querySelectorAll('.hfilter').forEach(b=>{
  b.addEventListener('click',()=>{
    document.querySelectorAll('.hfilter').forEach(x=>x.classList.remove('active'));
    b.classList.add('active'); histFilter=b.dataset.f; renderHistory();
  });
});
function renderHistory(){
  const list=document.getElementById('historyList'); if(!list) return;
  let h=acc().history;
  if(histFilter!=='all') h=h.filter(x=>x.type===histFilter);
  if(!h.length){ list.innerHTML='<p class="empty">Пока нет транзакций</p>'; return; }
  list.innerHTML = h.map(t=>{
    const d=new Date(t.date).toLocaleString('ru-RU');
    const label={deposit:'Пополнение',withdraw:'Вывод',trade:'Сделка'}[t.type]||t.type;
    const cls=t.amount>0?'pos':(t.amount<0?'neg':'');
    const sign=t.amount>0?'+':(t.amount<0?'−':'');
    return `<div class="history-row">
      <span>${d}</span>
      <span class="h-type">${label}</span>
      <span style="color:var(--muted)">${t.detail}</span>
      <span class="h-amount ${cls}">${t.amount?sign+fmt(Math.abs(t.amount)):'—'}</span>
    </div>`;
  }).join('');
}

/* ---------- АВТОРИЗАЦИЯ ---------- */
function openAuth(){
  document.getElementById('authModal').classList.add('active');
  document.getElementById('loginForm').classList.remove('hidden');
  document.getElementById('regForm').classList.add('hidden');
  document.getElementById('tabLogin').classList.add('active');
  document.getElementById('tabReg').classList.remove('active');
}
function closeModal(id){ document.getElementById(id).classList.remove('active'); }
document.getElementById('authBtn').addEventListener('click',()=> state.user?logout():openAuth());
document.getElementById('authBtnMobile').addEventListener('click',()=> state.user?logout():openAuth());
document.getElementById('tabLogin').addEventListener('click',()=>{
  document.getElementById('loginForm').classList.remove('hidden');
  document.getElementById('regForm').classList.add('hidden');
  document.getElementById('tabLogin').classList.add('active');
  document.getElementById('tabReg').classList.remove('active');
});
document.getElementById('tabReg').addEventListener('click',()=>{
  document.getElementById('regForm').classList.remove('hidden');
  document.getElementById('loginForm').classList.add('hidden');
  document.getElementById('tabReg').classList.add('active');
  document.getElementById('tabLogin').classList.remove('active');
});
document.getElementById('loginForm').addEventListener('submit',e=>{
  e.preventDefault();
  const email=document.getElementById('loginEmail').value;
  state.user={name:email.split('@')[0],email,wallet:'',network:'TRC-20 (Tron)',avatar:''};
  saveState(); closeModal('authModal'); updateAuthUI(); toast('Добро пожаловать!');
});
document.getElementById('regForm').addEventListener('submit',e=>{
  e.preventDefault();
  const name=document.getElementById('regName').value;
  const email=document.getElementById('regEmail').value;
  state.user={name,email,wallet:'',network:'TRC-20 (Tron)',avatar:''};
  saveState(); closeModal('authModal'); updateAuthUI(); toast('Аккаунт создан! Старт с демо-счёта $10,000');
});
function logout(){ state.user=null; saveState(); updateAuthUI(); toast('Вы вышли'); }
function updateAuthUI(){
  const txt = state.user?state.user.name:'Войти';
  document.getElementById('authBtn').textContent=txt;
  document.getElementById('authBtnMobile').textContent=txt;
  updateModeUI();
}

/* ---------- МОДАЛКИ закрытие ---------- */
document.querySelectorAll('[data-close]').forEach(b=>{
  b.addEventListener('click',()=>b.closest('.modal-overlay').classList.remove('active'));
});
document.querySelectorAll('.modal-overlay').forEach(o=>{
  o.addEventListener('click',e=>{ if(e.target===o) o.classList.remove('active'); });
});

/* ---------- КОНТАКТЫ ---------- */
document.getElementById('contactForm')?.addEventListener('submit',e=>{
  e.preventDefault();
  document.getElementById('contactNote').textContent='Спасибо! Мы свяжемся с вами (демо-режим).';
  e.target.reset();
});

/* ---------- ЧАТ ПОДДЕРЖКИ ---------- */
const supportPanel=document.getElementById('supportPanel');
document.getElementById('supportBtn')?.addEventListener('click',()=>supportPanel.classList.toggle('active'));
document.getElementById('supportBtnHero')?.addEventListener('click',()=>supportPanel.classList.add('active'));
document.getElementById('supportClose')?.addEventListener('click',()=>supportPanel.classList.remove('active'));
document.getElementById('supportChat')?.addEventListener('click',e=>{e.preventDefault();supportPanel.classList.add('active');});

const supSug=['Как пополнить счёт?','Как вывести средства?','Не работает график','Торговля демо-счётом'];
document.getElementById('supportSuggest').innerHTML = supSug.map(s=>`<button data-ask="${s}">${s}</button>`).join('');
document.querySelectorAll('[data-ask]').forEach(b=>b.addEventListener('click',()=>sendSupport(b.dataset.ask)));

function supportReply(msg){
  const m=msg.toLowerCase();
  if(m.includes('пополн')||m.includes('deposit')) return 'Откройте раздел «Кошелёк» и нажмите «Пополнить». Счёт пополнится виртуальными USDT. Реальные платежи не принимаются — это демо-режим.';
  if(m.includes('вывод')||m.includes('withdraw')||m.includes('кошелёк')||m.includes('wallet')) return 'Для вывода укажите адрес крипто-кошелька в профиле или прямо в окне вывода, выберите сеть (TRC-20/ERC-20/BEP-20) и сумму. В демо-режиме вывод имитационный.';
  if(m.includes('график')||m.includes('chart')||m.includes('tradingview')) return 'Графики строятся на TradingView. Если не загружается — проверьте подключение к интернету. Переключить таймфрейм можно вкладками 15m/1H/4H/1D.';
  if(m.includes('торгов')||m.includes('demo')||m.includes('демо')) return 'Вся торговля идёт на демо-счёте $10,000. Открывайте сделки в разделе «Торговля», баланс меняется в реальном времени по рыночной цене.';
  if(m.includes('привет')||m.includes('hello')||m.includes('hi')||m.includes('здра')) return 'Здравствуйте! Чем можем помочь по работе TradeInvest?';
  return 'Спасибо за обращение. Опишите вопрос подробнее — служба поддержки TradeInvest ответит вам. (Демо-режим: ответы стандартные.)';
}
function sendSupport(text){
  if(!text) return;
  const msgs=document.getElementById('supportMessages');
  msgs.insertAdjacentHTML('beforeend',`<div class="support-msg user">${text.replace(/</g,'&lt;')}</div>`);
  setTimeout(()=>{
    msgs.insertAdjacentHTML('beforeend',`<div class="support-msg bot">${supportReply(text)}</div>`);
    msgs.scrollTop=msgs.scrollHeight;
  },500);
  msgs.scrollTop=msgs.scrollHeight;
}
document.getElementById('supportForm').addEventListener('submit',e=>{
  e.preventDefault();
  const inp=document.getElementById('supportInput');
  const v=inp.value.trim(); if(!v) return;
  sendSupport(v); inp.value='';
});

/* ---------- ПРОФИЛЬ + АВАТАР + КРИПТО-КОШЕЛЁК ---------- */
function ensureUser(){
  if(!state.user){ openAuth(); return false; }
  if(!state.user.wallet) state.user.wallet='';
  if(!state.user.network) state.user.network='TRC-20 (Tron)';
  if(!state.user.avatar) state.user.avatar='';
  return true;
}
document.getElementById('profileBtn').addEventListener('click',()=>{
  if(!ensureUser()) return;
  document.getElementById('profileName').value=state.user.name||'';
  document.getElementById('profileEmail').value=state.user.email||'';
  document.getElementById('profileWallet').value=state.user.wallet||'';
  document.getElementById('profileNetwork').value=state.user.network||'TRC-20 (Tron)';
  if(state.user.avatar) document.getElementById('avatarImg').src=state.user.avatar;
  else document.getElementById('avatarImg').src=defaultAvatar(state.user.name);
  document.getElementById('profileModal').classList.add('active');
});
function defaultAvatar(name){
  const colors=['#2563ff','#22d3ee','#3b82f6','#7c3aed','#0ea5e9'];
  const c=colors[(name||'U').charCodeAt(0)%colors.length];
  const letter=(name||'U').slice(0,1).toUpperCase();
  return 'data:image/svg+xml;utf8,'+encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" rx="40" fill="${c}"/><text x="50%" y="54%" font-size="36" fill="#fff" font-family="Montserrat,sans-serif" text-anchor="middle" dominant-baseline="middle">${letter}</text></svg>`
  );
}
document.getElementById('avatarChange').addEventListener('click',()=>document.getElementById('avatarFile').click());
document.getElementById('avatarFile').addEventListener('change',e=>{
  const f=e.target.files[0]; if(!f) return;
  const r=new FileReader();
  r.onload=ev=>{ document.getElementById('avatarImg').src=ev.target.result; };
  r.readAsDataURL(f);
});
document.getElementById('profileSave').addEventListener('click',()=>{
  if(!state.user) return;
  state.user.name=document.getElementById('profileName').value.trim()||state.user.name;
  state.user.wallet=document.getElementById('profileWallet').value.trim();
  state.user.network=document.getElementById('profileNetwork').value;
  state.user.avatar=document.getElementById('avatarImg').src;
  saveState(); updateAuthUI();
  document.getElementById('profileNote').textContent='Профиль сохранён.';
  setTimeout(()=>document.getElementById('profileNote').textContent='',2000);
});

/* ---------- TOAST ---------- */
function toast(t){
  let el=document.getElementById('toast');
  if(!el){
    el=document.createElement('div'); el.id='toast';
    el.style.cssText='position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:#111a31;border:1px solid #2563ff;color:#e8eefc;padding:12px 22px;border-radius:12px;z-index:200;box-shadow:0 0 30px rgba(37,99,255,.4);font-weight:600;transition:.3s';
    document.body.appendChild(el);
  }
  el.textContent=t; el.style.opacity='1';
  clearTimeout(el._t); el._t=setTimeout(()=>el.style.opacity='0',2200);
}

/* ---------- БУРГЕР ---------- */
document.getElementById('burger').addEventListener('click',()=>{
  document.getElementById('mobileMenu').classList.toggle('active');
});

/* ---------- СТАРТ ---------- */
document.getElementById('logoHome').addEventListener('click',()=>showView('markets'));
buildSymbolSelect();
updateAuthUI();
renderPositions();
renderPrices();
fetchPrices();
updateBalanceUI();
setInterval(fetchPrices,30000);
setTimeout(initChart,500);

