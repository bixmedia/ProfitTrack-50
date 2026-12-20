import { useEffect, useMemo, useState } from "react";
import { Activity, ArrowDownRight, ArrowUpRight, BarChart3, Check, ChevronDown, CircleHelp, Crown, LogIn, LogOut, Plus, ShieldCheck, Target, Wallet } from "lucide-react";
import { isSupabaseConfigured, supabase } from "./supabase";

type Trade = { pnl: number; lot: number };
type Attempt = { trades: Trade[]; startBalance: number; status: "active" | "failed" | "passed" };
type Stage = { attempts: Attempt[]; status: "locked" | "active" | "passed" | "failed" };
const initialStages = (): Stage[] => Array.from({length:5},(_,i)=>({attempts:i===0?[{trades:[],startBalance:1000,status:"active"}]:[],status:i===0?"active":"locked"}));
const money = (n:number) => n.toLocaleString("ru-RU",{minimumFractionDigits:2,maximumFractionDigits:2});
const pct = (n:number) => `${n>=0?"+":""}${n.toFixed(2)}%`;

export default function App() {
  const [stages,setStages] = useState<Stage[]>(initialStages);
  const [stageNo,setStageNo] = useState(0);
  const [balance,setBalance] = useState(1000);
  const [pnl,setPnl] = useState("");
  const [lot,setLot] = useState("0.01");
  const [instrument,setInstrument] = useState("EUR/USD");
  const [user,setUser] = useState<any>(null);
  const [showSetup,setShowSetup] = useState(false);
  const [notice,setNotice] = useState("");
  const [historyOpen,setHistoryOpen] = useState(false);

  useEffect(()=>{
    if (!supabase) return;
    supabase.auth.getSession().then(({data})=>setUser(data.session?.user ?? null));
    const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>setUser(session?.user ?? null));
    return ()=>subscription.unsubscribe();
  },[]);

  const stage = stages[stageNo];
  const attemptIndex = Math.max(0,stage.attempts.length-1);
  const attempt = stage.attempts[attemptIndex];
  const trades = attempt?.trades ?? [];
  const net = trades.reduce((s,t)=>s+t.pnl,0);
  const target = (attempt?.startBalance ?? balance)*0.02;
  const progress = target>0 ? Math.max(0,Math.min(100,net/target*100)):0;
  const currentTrade = trades.length+1;
  const allTrades = stages.reduce((sum,s)=>sum+s.attempts.reduce((a,x)=>a+x.trades.length,0),0);
  const completedStages = stages.filter(s=>s.status==="passed").length;
  const gameOver = stages.some(s=>s.status==="failed");
  const stageBalance = attempt ? attempt.startBalance+net : balance;
  const history = useMemo(()=>stages.flatMap((s,i)=>s.attempts.flatMap((a,j)=>a.trades.map((t,k)=>({stage:i+1,attempt:j+1,trade:k+1,...t})))),[stages]);

  async function signIn() {
    if (!supabase) { setShowSetup(true); return; }
  const { error } = await supabase.auth.signInWithOAuth({
  provider: "google",
  options: {
    redirectTo: window.location.origin + "/ProfitTrack-50/"
  }
});
if (error) setNotice(error.message);
  }
  async function signOut(){ if(supabase) await supabase.auth.signOut(); setUser(null); }

  function saveTrade(e:React.FormEvent) {
    e.preventDefault();
    const p=Number(pnl.replace(",","."));
    const l=Number(lot.replace(",","."));
    if(!Number.isFinite(p)||!Number.isFinite(l)||l<=0){setNotice("Проверьте прибыль/убыток и размер лота.");return;}
    if(!attempt || attempt.status!=="active" || currentTrade>50) return;
    const updated=[...stages];
    const s={...updated[stageNo],attempts:[...updated[stageNo].attempts]};
    const a={...s.attempts[attemptIndex],trades:[...trades,{pnl:p,lot:l}]};
    const newNet=net+p;
    const passed=newNet>=target;
    const last=currentTrade===50;
    a.status=passed?"passed":last?"failed":"active";
    s.attempts[attemptIndex]=a;
    if(passed){
      s.status="passed";
      const nextBalance=attempt.startBalance+newNet;
      setBalance(nextBalance);
      if(stageNo<4) updated[stageNo+1]={status:"active",attempts:[{trades:[],startBalance:nextBalance,status:"active"}]};
    } else if(last && attemptIndex<2){
      s.attempts.push({trades:[],startBalance:attempt.startBalance+newNet,status:"active"});
    } else if(last && attemptIndex===2){
      s.status="failed";
    }
    updated[stageNo]=s;
    setStages(updated);
    if(passed && stageNo<4){setNotice(`Этап ${stageNo+1} пройден! Следующий этап открыт.`);setStageNo(stageNo+1);}
    else if(passed){setNotice("Поздравляем! Все 5 этапов пройдены.");}
    else if(last && attemptIndex<2){setNotice(`Попытка ${attemptIndex+1} завершена. Начинается попытка ${attemptIndex+2}.`);}
    else if(last){setNotice("ИСПЫТАНИЕ ОКОНЧЕНО. Все этапы закрыты, история сохранена в текущем сеансе.");}
    else setNotice("Сделка сохранена.");
    setPnl("");setLot("0.01");
  }

  const stageTitle=["Старт","Разгон","Уверенность","Мастерство","Финал"];
  return <div className="app-shell">
    <header className="topbar">
      <a className="brand" href="#"><span className="brand-mark"><Activity size={21}/></span><span>PROFIT<span className="gold">TRACK</span><small>50 · ТОРГОВЫЙ ДНЕВНИК</small></span></a>
      <div className="top-actions"><span className="secure"><ShieldCheck size={15}/> Личный журнал</span>{user?<button className="ghost-btn" onClick={signOut}><LogOut size={16}/> Выйти</button>:<button className="login-btn" onClick={signIn}><LogIn size={16}/> Войти через Google</button>}</div>
    </header>
    <main>
      <section className="welcome"><div><div className="eyebrow">ВАША ТОРГОВАЯ ДИСЦИПЛИНА</div><h1>Путь к <span>результату.</span></h1><p>Пять этапов. До трёх попыток на каждом. Пятьдесят сделок в попытке.</p></div><div className="balance-card"><span>ТЕКУЩИЙ БАЛАНС</span><strong>${money(balance)}</strong><small><Wallet size={14}/> Баланс испытания</small></div></section>
      <section className="stats-grid">
        <div className="stat-card"><span>ПРОЙДЕНО ЭТАПОВ</span><strong>{completedStages}<i>/5</i></strong><div className="stat-foot"><Crown size={14}/> Каждый шаг имеет значение</div></div>
        <div className="stat-card"><span>СДЕЛОК В ИСПЫТАНИИ</span><strong>{allTrades}<i>/750</i></strong><div className="stat-foot"><BarChart3 size={14}/> До 150 сделок на этап</div></div>
        <div className="stat-card"><span>ЦЕЛЬ ТЕКУЩЕГО ЭТАПА</span><strong>+2.00%</strong><div className="stat-foot"><Target size={14}/> От баланса начала попытки</div></div>
      </section>
      <section className="stage-nav"><div className="section-heading"><div><div className="eyebrow">МАРШРУТ ТРЕЙДЕРА</div><h2>Пять этапов</h2></div><span className="stage-count">{completedStages} из 5 завершено</span></div><div className="stage-list">{stageTitle.map((name,i)=><button key={name} onClick={()=>{if(stages[i].status!=="locked"&&stages[i].status!=="failed")setStageNo(i);}} className={`stage-chip ${stageNo===i?"selected":""} ${stages[i].status}`}><span className="stage-num">{stages[i].status==="passed"?<Check size={15}/>:i+1}</span><span>{name}</span><small>{stages[i].status==="passed"?"Пройден":stages[i].status==="locked"?"Закрыт":stages[i].status==="failed"?"Не пройден":"Активен"}</small></button>)}</div></section>
      {gameOver?<section className="game-over"><div className="eyebrow">ИСПЫТАНИЕ ЗАВЕРШЕНО</div><h2>Все попытки исчерпаны</h2><p>История сделок этого сеанса остаётся доступна ниже. Для нового испытания потребуется отдельный запуск.</p></section>:<section className="workspace">
        <div className="workspace-head"><div><div className="eyebrow">ЭТАП {stageNo+1} · {stageTitle[stageNo].toUpperCase()}</div><h2>{stageTitle[stageNo]}</h2><p>Попытка {attemptIndex+1} из 3 <span className="dot">•</span> Сделка {Math.min(currentTrade,50)} из 50</p></div><div className="target-badge"><Target size={16}/> Цель этапа: +2%</div></div>
        <div className="progress-layout">
          <div className="ring-wrap"><div className="progress-ring" style={{background:`conic-gradient(#c9a45c ${progress*3.6}deg, #26313a 0deg)`}}><div className="ring-inner"><strong>{Math.min(100,Math.round(progress))}%</strong><span>ПРОГРЕСС</span></div></div><div className="ring-caption">Чистый результат попытки</div></div>
          <div className="progress-details"><div className="detail-row"><span>Начальный баланс попытки</span><strong>${money(attempt?.startBalance??balance)}</strong></div><div className="detail-row"><span>Чистая прибыль / убыток</span><strong className={net>=0?"positive":"negative"}>{net>=0?"+":""}${money(net)}</strong></div><div className="detail-row"><span>Цель в деньгах</span><strong>${money(target)}</strong></div><div className="progress-track"><span style={{width:`${progress}%`}}/></div><small>Прибыль сверх цели засчитывается полностью. Убытки уменьшают общий результат.</small></div>
        </div>
        <div className="tables-title"><div><h3>Журнал сделок</h3><p>Номер сделки синхронизирован в обеих таблицах</p></div><span className="live-dot">АКТИВНЫЙ ЭТАП</span></div>
        <div className="trade-tables">
          <div className="trade-table"><div className="table-head"><span>01 / РЕЗУЛЬТАТ</span><strong>Прибыль / убыток</strong></div><div className="cells">{Array.from({length:50},(_,i)=><div key={i} className={`cell ${i<trades.length?"filled":i===trades.length?"current":""} ${i<trades.length?(trades[i].pnl>=0?"win":"loss"):""}`}>{i<trades.length?(trades[i].pnl>=0?"+":"")+money(trades[i].pnl):String(i+1).padStart(2,"0")}</div>)}</div></div>
          <div className="trade-table"><div className="table-head"><span>02 / ОБЪЁМ</span><strong>Закрытый лот</strong></div><div className="cells">{Array.from({length:50},(_,i)=><div key={i} className={`cell ${i<trades.length?"filled":i===trades.length?"current":""}`}>{i<trades.length?trades[i].lot.toFixed(2):String(i+1).padStart(2,"0")}</div>)}</div></div>
        </div>
        <form className="entry-form" onSubmit={saveTrade}><div className="entry-title"><div><div className="eyebrow">НОВАЯ ЗАПИСЬ</div><h3>Сделка №{currentTrade}</h3></div><span>Поля обеих таблиц заполняются вместе</span></div><div className="form-grid"><label>Прибыль / убыток, $<input value={pnl} onChange={e=>setPnl(e.target.value)} placeholder="Например, 12.50" inputMode="decimal" required /></label><label>Фактический закрытый лот<input value={lot} onChange={e=>setLot(e.target.value)} placeholder="0.01" inputMode="decimal" required /></label><button className="save-btn" disabled={currentTrade>50 || !attempt || attempt.status!=="active"}><Plus size={17}/> Сохранить сделку</button></div></form>
      </section>}
      <section className="recommendation"><div className="rec-icon"><CircleHelp size={20}/></div><div><strong>Расчёт торговых рекомендаций</strong><p>Подсказки по лоту, Take Profit и Stop Loss появятся после настройки инструмента, валюты счёта, стоимости пункта и допустимого риска. Универсальные значения могут быть неверными.</p></div><button className="outline-btn" onClick={()=>setShowSetup(!showSetup)}>Настроить <ChevronDown size={15}/></button></section>
      {showSetup&&<section className="settings-panel"><div className="form-grid"><label>Торговый инструмент<select value={instrument} onChange={e=>setInstrument(e.target.value)}><option>EUR/USD</option><option>GBP/USD</option><option>USD/JPY</option><option>XAU/USD</option><option>BTC/USD</option><option>Другой инструмент</option></select></label><label>Риск на сделку<select><option>0,5% от баланса</option><option>1% от баланса</option><option>2% от баланса</option></select></label></div><p className="muted">Выбранный инструмент: {instrument}. Для точного расчёта необходимы спецификации контракта и стоимость пункта у вашего брокера.</p></section>}
      <section className="history-section"><button className="history-toggle" onClick={()=>setHistoryOpen(!historyOpen)}><span><BarChart3 size={18}/> История текущего сеанса <small>{history.length} записей</small></span><ChevronDown className={historyOpen?"rotate":""}/></button>{historyOpen&&<div className="history-list">{history.length===0?<p className="muted">Пока нет сохранённых сделок.</p>:history.slice().reverse().map((t,i)=><div className="history-row" key={`${t.stage}-${t.attempt}-${t.trade}`}><span>Этап {t.stage} · Попытка {t.attempt} · Сделка {t.trade}</span><strong className={t.pnl>=0?"positive":"negative"}>{t.pnl>=0?"+":""}${money(t.pnl)}</strong><small>{t.lot.toFixed(2)} лота</small></div>)}</div>}</section>
      {notice&&<div className="toast" role="status">{notice}<button onClick={()=>setNotice("")}>×</button></div>}
      <footer><span>PROFITTRACK-50</span><span>Торговый журнал · Русская версия</span><span>Демо-режим {isSupabaseConfigured?"· Supabase настроен":"· локальный просмотр"}</span></footer>
    </main>
    {!user&&<div className="auth-note"><ShieldCheck size={15}/> Вход через Google станет доступен после подключения Supabase.</div>}
  </div>;
}
