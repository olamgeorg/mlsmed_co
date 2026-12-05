import {useEffect,useRef,useState} from 'react'
import base from './data/questions.json'
import {kvGet,kvSet} from './db'
type Q={id:string;course:string;topic:string;q:string;o:string[];a:number;d:string;src:string;x:string}
type S={qs:Q[];ans:Record<string,number>;flag:string[];i:number;mode:'practice'|'exam';start:number;end:number|null}
type H={date:number;course:string;total:number;ok:number;bad:number;skip:number;pct:number;secs:number;mode:string}
const sh=<T,>(a:T[])=>{const b=[...a];for(let i=b.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[b[i],b[j]]=[b[j],b[i]]}return b}
const L=['A','B','C','D'],fmt=(s:number)=>`${Math.floor(s/60)}:${String(Math.floor(s%60)).padStart(2,'0')}`
const valid=(q:any):q is Q=>q&&typeof q.id==='string'&&typeof q.course==='string'&&typeof q.topic==='string'&&typeof q.q==='string'&&Array.isArray(q.o)&&q.o.length===4&&Number.isInteger(q.a)&&q.a>=0&&q.a<4&&typeof q.src==='string'&&typeof q.x==='string'
function pick(pool:Q[],n:number,diff:string){
  if(diff!=='mixed')return sh(pool.filter(q=>q.d===diff)).slice(0,n)
  const t:Record<string,number>={easy:Math.round(n*.2),medium:Math.round(n*.5)};t.hard=n-t.easy-t.medium
  let out:Q[]=[];const used=new Set<string>()
  for(const k of['easy','medium','hard'])for(const q of sh(pool.filter(q=>q.d===k)).slice(0,t[k])){out.push(q);used.add(q.id)}
  if(out.length<n)out=out.concat(sh(pool.filter(q=>!used.has(q.id))).slice(0,n-out.length))
  return sh(out)
}
const mk=(qs:Q[],mode:'practice'|'exam',timed:boolean):S=>({qs:qs.map(q=>{const ix=sh([0,1,2,3]);return{...q,o:ix.map(i=>q.o[i]),a:ix.indexOf(q.a)}}),ans:{},flag:[],i:0,mode,start:Date.now(),end:timed?Date.now()+qs.length*60000:null})
export default function App(){
  const [extra,setExtra]=useState<Q[]>([]),[hist,setHist]=useState<H[]>([]),[bm,setBm]=useState<string[]>([]),[bad,setBad]=useState<string[]>([])
  const [s,setS]=useState<S|null>(null),[view,setView]=useState('home'),[last,setLast]=useState<{s:S;h:H}|null>(null)
  const [theme,setTheme]=useState(localStorage.getItem('cg-theme')||'light'),[msg,setMsg]=useState(''),[confirm,setConfirm]=useState(false),[now,setNow]=useState(Date.now()),[term,setTerm]=useState('')
  const [cfg,setCfg]=useState(()=>({course:'All',topic:'All',n:10,diff:'mixed',mode:'practice',timed:false,...JSON.parse(localStorage.getItem('cg-cfg')||'{}')}))
  const ready=useRef(false)
  const all=[...(base as Q[]),...extra]
  const courses=[...new Set(all.map(q=>q.course))]
  useEffect(()=>{(async()=>{setExtra(await kvGet('extra',[]));setHist(await kvGet('hist',[]));setBm(await kvGet('bm',[]));setBad(await kvGet('bad',[]));const ss=await kvGet<S|null>('session',null);if(ss){setS(ss)}ready.current=true})()},[])
  useEffect(()=>{document.documentElement.dataset.theme=theme;localStorage.setItem('cg-theme',theme)},[theme])
  useEffect(()=>{localStorage.setItem('cg-cfg',JSON.stringify(cfg))},[cfg])
  useEffect(()=>{if(ready.current)kvSet('session',s)},[s])
  useEffect(()=>{if(view!=='quiz'&&view!=='preview')return;const t=setInterval(()=>setNow(Date.now()),500);return()=>clearInterval(t)},[view])
  useEffect(()=>{if(s?.end&&(view==='quiz'||view==='preview')&&now>=s.end)finish()},[now])
  const store=(k:string,set:(v:any)=>void)=>(v:any)=>{set(v);kvSet(k,v)}
  const sBm=store('bm',setBm),sBad=store('bad',setBad),sHist=store('hist',setHist)
  const flash=(m:string)=>{setMsg(m);setTimeout(()=>setMsg(''),2500)}
  const start=(pool:Q[],mode:'practice'|'exam',n:number,diff:string,timed:boolean)=>{
    const qs=pick(pool,Math.min(n,pool.length),diff);if(!qs.length)return flash('No questions match these settings.')
    setS(mk(qs,mode,timed));setConfirm(false);setView('quiz')}
  const begin=()=>{const pool=all.filter(q=>(cfg.course==='All'||q.course===cfg.course)&&(cfg.topic==='All'||q.topic===cfg.topic));start(pool,cfg.mode as any,cfg.n,cfg.diff,cfg.timed)}
  function finish(){if(!s)return
    let ok=0,b=0,sk=0,w=[...bad]
    for(const q of s.qs){const a=s.ans[q.id];if(a===undefined)sk++;else if(a===q.a){ok++;w=w.filter(x=>x!==q.id)}else{b++;if(!w.includes(q.id))w.push(q.id)}}
    const h:H={date:Date.now(),course:[...new Set(s.qs.map(q=>q.course))].join(', '),total:s.qs.length,ok,bad:b,skip:sk,pct:Math.round(ok/s.qs.length*1000)/10,secs:Math.round((Math.min(Date.now(),s.end??Infinity)-s.start)/1000),mode:s.mode}
    sBad(w);sHist([h,...hist]);setLast({s,h});setS(null);setConfirm(false);setView('result')}
  const upd=(p:Partial<S>)=>s&&setS({...s,...p})
  const topics=[...new Set(all.filter(q=>cfg.course==='All'||q.course===cfg.course).map(q=>q.topic))]
  const avg=hist.length?Math.round(hist.reduce((a,h)=>a+h.pct,0)/hist.length*10)/10:0
  const attempted=new Set(hist.length?bad:[]).size+hist.reduce((a,h)=>a+h.ok+h.bad,0)
  const backup=()=>{const u=URL.createObjectURL(new Blob([JSON.stringify({v:1,extra,hist,bm,bad})],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download='cygna-backup.json';a.click();URL.revokeObjectURL(u)}
  const readFile=(f:File,cb:(j:any)=>void)=>f.text().then(t=>{try{cb(JSON.parse(t))}catch{flash('Invalid JSON file.')}})
  const restore=(f:File)=>readFile(f,j=>{if(!j||j.v!==1)return flash('Not a CYGNA backup.');store('extra',setExtra)((j.extra||[]).filter(valid));sHist(j.hist||[]);sBm(j.bm||[]);sBad(j.bad||[]);flash('Backup restored.')})
  const importBank=(f:File)=>readFile(f,j=>{const arr:any[]=Array.isArray(j)?j:[];const ok=arr.filter(valid),ids=new Set(all.map(q=>q.id)),fresh=ok.filter(q=>!ids.has(q.id));store('extra',setExtra)([...extra,...fresh]);flash(`Imported ${fresh.length} valid questions; ${arr.length-fresh.length} skipped (invalid or duplicate).`)})
  const byIds=(ids:string[])=>all.filter(q=>ids.includes(q.id))
  const Nav=()=>(<header><b className="logo" onClick={()=>setView('home')}>CYGNA <span>QUIZ</span></b><button className="ghost" aria-label="Toggle theme" onClick={()=>setTheme(theme==='light'?'dark':'light')}>{theme==='light'?'🌙':'☀️'}</button></header>)
  const wrap=(c:any)=>(<div className="app"><Nav/>{msg&&<div className="toast">{msg}</div>}<main>{c}</main></div>)

  if(view==='quiz'&&s){
    const q=s.qs[s.i],a=s.ans[q.id],ex=s.mode==='exam',fb=!ex&&a!==undefined,left=s.end?Math.max(0,Math.ceil((s.end-now)/1000)):null
    const pick1=(i:number)=>{if(!ex&&a!==undefined)return;upd({ans:{...s.ans,[q.id]:i}})}
    return wrap(<>
      <div className="bar"><span>{ex?'Examination':'Practice'} · {s.i+1}/{s.qs.length}</span>{left!==null&&<b className={left<60?'warn':''}>⏱ {fmt(left)}</b>}</div>
      <div className="card"><small>{q.course} · {q.topic} · {q.d}</small><h2>{q.q}</h2>
        {q.o.map((o,i)=><button key={i} className={'opt'+(a===i&&ex?' sel':'')+(fb&&i===q.a?' good':'')+(fb&&a===i&&i!==q.a?' badc':'')} onClick={()=>pick1(i)}><b>{L[i]}</b>{o}</button>)}
        {fb&&<div className={'fb '+(a===q.a?'g':'r')}><b>{a===q.a?'✔ CORRECT':'✘ INCORRECT'}</b><p>Correct answer: <b>{L[q.a]}. {q.o[q.a]}</b></p><p>{q.x||'Explanation unavailable — insufficient information in lecturer notes.'}</p><small>Source: {q.src}</small><p><small>AI explanations are not connected; this explanation comes from the stored lecturer notes and works offline.</small></p></div>}
        <div className="row"><button className="ghost" onClick={()=>sBm(bm.includes(q.id)?bm.filter(x=>x!==q.id):[...bm,q.id])}>{bm.includes(q.id)?'★ Bookmarked':'☆ Bookmark'}</button>
        {ex&&<button className="ghost" onClick={()=>upd({flag:s.flag.includes(q.id)?s.flag.filter(x=>x!==q.id):[...s.flag,q.id]})}>{s.flag.includes(q.id)?'⚑ Flagged':'⚐ Flag'}</button>}</div>
      </div>
      {ex&&<div className="grid">{s.qs.map((x,i)=><button key={x.id} className={'n'+(s.ans[x.id]!==undefined?' done':'')+(s.flag.includes(x.id)?' fl':'')+(i===s.i?' cur':'')} onClick={()=>upd({i})}>{i+1}</button>)}</div>}
      <div className="row">{ex?<><button disabled={s.i===0} onClick={()=>upd({i:s.i-1})}>← Previous</button>{s.i<s.qs.length-1?<button className="pri" onClick={()=>upd({i:s.i+1})}>Next →</button>:<button className="pri" onClick={()=>setView('preview')}>Review & Submit</button>}</>
        :<>{s.i<s.qs.length-1?<button className="pri" disabled={a===undefined} onClick={()=>upd({i:s.i+1})}>Next Question →</button>:<button className="pri" disabled={a===undefined} onClick={finish}>Finish</button>}<button className="ghost" onClick={()=>{if(window.confirm('End this session now?'))finish()}}>End</button></>}</div>
      {ex&&<button className="ghost" onClick={()=>setView('preview')}>Preview & Submit</button>}
    </>)}
  if(view==='preview'&&s){const un=s.qs.filter(q=>s.ans[q.id]===undefined).length,left=s.end?Math.max(0,Math.ceil((s.end-now)/1000)):null
    return wrap(<><div className="bar"><span>Exam preview</span>{left!==null&&<b className={left<60?'warn':''}>⏱ {fmt(left)}</b>}</div>
      <div className="card"><p>Answered: <b>{s.qs.length-un}</b> · Unanswered: <b>{un}</b> · Flagged: <b>{s.flag.length}</b></p>
      <div className="grid">{s.qs.map((x,i)=><button key={x.id} className={'n'+(s.ans[x.id]!==undefined?' done':'')+(s.flag.includes(x.id)?' fl':'')} onClick={()=>{upd({i});setView('quiz')}}>{i+1}</button>)}</div></div>
      {confirm?<div className="card"><p><b>Submit now? This cannot be undone.</b></p><div className="row"><button className="ghost" onClick={()=>setConfirm(false)}>Cancel</button><button className="pri" onClick={finish}>Yes, submit</button></div></div>
      :<div className="row"><button onClick={()=>setView('quiz')}>← Back to exam</button><button className="pri" onClick={()=>setConfirm(true)}>Submit</button></div>}</>)}
  if(view==='result'&&last){const{h,s:ls}=last
    return wrap(<><h1>Results</h1><div className="stats">{[['Total',h.total],['Correct',h.ok],['Incorrect',h.bad],['Unanswered',h.skip],['Score',h.pct+'%'],['Time',fmt(h.secs)]].map(([k,v])=><div key={k as string}><b>{v}</b><small>{k}</small></div>)}</div>
      <div className="row"><button className="pri" disabled={!h.bad&&!h.skip} onClick={()=>{const w=ls.qs.filter(q=>ls.ans[q.id]!==q.a);const orig=byIds(w.map(q=>q.id));start(orig,'practice',orig.length,'mixed',false)}}>Retry Incorrect</button><button onClick={()=>setView('home')}>Home</button></div>
      <h2>Review</h2>{ls.qs.map((q,i)=>{const a=ls.ans[q.id];return<div key={q.id} className="card"><small>Q{i+1} · {q.topic}</small><p><b>{q.q}</b></p><p className={a===q.a?'ok':'no'}>Your answer: {a===undefined?'Unanswered':`${L[a]}. ${q.o[a]}`}</p><p>Correct: <b>{L[q.a]}. {q.o[q.a]}</b></p><p>{q.x}</p><small>Source: {q.src}</small></div>})}</>)}
  if(view==='setup'){const pool=all.filter(q=>(cfg.course==='All'||q.course===cfg.course)&&(cfg.topic==='All'||q.topic===cfg.topic))
    const set=(p:any)=>setCfg({...cfg,...p})
    return wrap(<><h1>Quiz Setup</h1><div className="card form">
      <label>Course<select value={cfg.course} onChange={e=>set({course:e.target.value,topic:'All'})}><option>All</option>{courses.map(c=><option key={c}>{c}</option>)}</select></label>
      <label>Topic<select value={cfg.topic} onChange={e=>set({topic:e.target.value})}><option>All</option>{topics.map(c=><option key={c}>{c}</option>)}</select></label>
      <label>Number of questions (available: {pool.length})<input type="number" min={1} max={Math.max(1,pool.length)} value={cfg.n} onChange={e=>set({n:Math.max(1,+e.target.value||1)})}/></label>
      <label>Difficulty<select value={cfg.diff} onChange={e=>set({diff:e.target.value})}><option value="mixed">Mixed (20/50/30)</option><option>easy</option><option>medium</option><option>hard</option></select></label>
      <label>Mode<select value={cfg.mode} onChange={e=>set({mode:e.target.value})}><option value="practice">Practice (instant feedback)</option><option value="exam">Examination</option></select></label>
      <label className="chk"><input type="checkbox" checked={cfg.timed} onChange={e=>set({timed:e.target.checked})}/> Timed (1 minute per question)</label></div>
      <div className="row"><button onClick={()=>setView('home')}>Back</button><button className="pri" onClick={begin}>Start</button></div></>)}
  if(view==='results'){const mine=(ids:string[],t:string)=><div className="card"><b>{t} ({byIds(ids).length})</b><div className="row"><button disabled={!byIds(ids).length} onClick={()=>start(byIds(ids),'practice',99,'mixed',false)}>Practise these</button></div></div>
    return wrap(<><h1>My Results</h1><div className="stats"><div><b>{hist.length}</b><small>Exams/sessions</small></div><div><b>{avg}%</b><small>Average</small></div></div>
      {mine(bm,'Bookmarked')}{mine(bad,'Saved incorrect')}
      <h2>History</h2>{!hist.length&&<p>No history yet.</p>}{hist.map(h=><div key={h.date} className="card"><b>{h.pct}%</b> · {h.ok}/{h.total} · {h.mode} · {fmt(h.secs)}<br/><small>{new Date(h.date).toLocaleString()} · {h.course}</small></div>)}
      <h2>Backup</h2><div className="row"><button onClick={backup}>Download backup</button><label className="btn">Restore<input hidden type="file" accept=".json" onChange={e=>e.target.files?.[0]&&restore(e.target.files[0])}/></label></div></>)}
  if(view==='topics'){const t=term.toLowerCase(),hits=t?all.filter(q=>(q.q+q.topic+q.course+q.x).toLowerCase().includes(t)):[]
    const tp=[...new Set(all.map(q=>q.course+'|'+q.topic))]
    return wrap(<><h1>Topics & Notes</h1><input className="search" placeholder="Search topics and questions…" value={term} onChange={e=>setTerm(e.target.value)}/>
      {t?<>{hits.length} match(es){hits.slice(0,30).map(q=><div className="card" key={q.id}><small>{q.course} · {q.topic}</small><p>{q.q}</p><small>Source: {q.src}</small></div>)}</>
      :tp.map(k=>{const[c,tt]=k.split('|'),qs=all.filter(q=>q.course===c&&q.topic===tt);return<div className="card" key={k}><small>{c}</small><b> {tt}</b> · {qs.length} Q<div className="row"><button onClick={()=>start(qs,'practice',99,'mixed',false)}>Practise topic</button></div><small>Sources: {[...new Set(qs.map(q=>q.src))].join('; ')}</small></div>})}
      <h2>Import question bank</h2><p><small>JSON array of questions (id, course, topic, q, o[4], a, d, src, x). Invalid or duplicate items are skipped.</small></p><label className="btn">Import JSON<input hidden type="file" accept=".json" onChange={e=>e.target.files?.[0]&&importBank(e.target.files[0])}/></label></>)}
  return wrap(<><h1>Welcome</h1>
    <div className="stats"><div><b>{all.length}</b><small>Questions</small></div><div><b>{attempted}</b><small>Attempted</small></div><div><b>{avg}%</b><small>Avg score</small></div><div><b>{hist[0]?hist[0].pct+'%':'–'}</b><small>Latest</small></div></div>
    {s&&<div className="card"><b>Unfinished {s.mode} session</b><div className="row"><button className="pri" onClick={()=>setView('quiz')}>Resume</button><button className="ghost" onClick={()=>{if(window.confirm('Discard it?'))setS(null)}}>Discard</button></div></div>}
    <div className="menu"><button className="pri" onClick={()=>{setCfg({...cfg,mode:'exam'});setView('setup')}}>Start Quiz</button><button onClick={()=>{setCfg({...cfg,mode:'practice'});setView('setup')}}>Practice Mode</button><button onClick={()=>setView('results')}>My Results</button><button onClick={()=>setView('topics')}>Topics & Notes</button></div></>)
}
