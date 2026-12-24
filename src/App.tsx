import {Catalog} from "./Catalog"
import {DayForm,DayStrip,Schedule} from "./Day"
import {today} from "./day"
import {demo} from "./db"
import {Builder,Survey,commitSurvey} from "./Surveys"
import {latest,type Template} from "./survey"
import { useState, useEffect, useRef, type ReactNode } from 'react'
import { Link, NavLink, useLocation, Navigate } from 'react-router-dom'
import { LayoutDashboard, Activity as Pulse, SquareCheckBig, ChartNoAxesCombined, CalendarDays, Settings, ListChecks, Moon, Sun, Monitor, Ellipsis, X, Plus, Info } from 'lucide-react'
import { Backup, update, useJournal, mode, type Journal } from "./db"
import { SymbolIcon, Hero, Timeline, Breakdown, StateCards } from './Dashboard'
import { initialEntries, metrics, picks, hhmm, minutesOfDay, overlaps, type Activity, type Entry } from './demo'

declare const __BUILD_SHA__:string
const pages=[
 ['/', 'Сегодня',LayoutDashboard],
 ['/activities','Деятельность',Pulse],
 ['/tasks','Задачи',SquareCheckBig],
 ['/metrics','Метрики',ListChecks],
 ['/calendar','Календарь',CalendarDays],
 ['/analytics','Аналитика',ChartNoAxesCombined],
 ['/settings','Настройки',Settings],
] as const
const themes=[['light','Светлая',Sun],['system','Системная',Monitor],['dark','Тёмная',Moon]] as const

export function Modal({title,close,children}:{title:string,close:()=>void,children:ReactNode}){
 const ref=useRef<HTMLDialogElement>(null)
 useEffect(()=>{const dialog=ref.current!;dialog.showModal();return ()=>dialog.close()},[])
 return <dialog ref={ref} aria-label={title} onCancel={close} onClick={e=>{if(e.target===ref.current) close()}}>
   <div className="p-6"><div className="heading mb-5"><h2>{title}</h2><button aria-label="Закрыть" onClick={close}><X size={21}/></button></div>{children}</div>
 </dialog>
}

function Theme(){
 const [theme,set]=useState(localStorage.getItem('theme')||'system')
 useEffect(()=>{document.documentElement.dataset.theme=theme; localStorage.setItem('theme',theme)},[theme])
 return <div className="themes">{themes.map(([key,name,Icon])=><button key={key} title={name} aria-label={name} aria-pressed={key===theme} onClick={()=>set(key)}><Icon size={17}/></button>)}</div>
}
function Navigation({showInfo}:{showInfo:()=>void}){
 const [more,set]=useState(false)
 const nav=pages.map(([url,label,Icon])=><NavLink key={url} to={url} onClick={()=>set(false)}><Icon size={20}/>{label}</NavLink>)
 return <>
  <aside><Link className="brand" to="/"><img src={import.meta.env.BASE_URL+'mark.svg'} alt="" width="34"/>DayMetry</Link>
  <nav>{nav.slice(0,-1)}</nav>
  <div className="mt-auto"><button className="demo" onClick={showInfo}><Info size={16}/>{mode}</button><nav>{nav.at(-1)}</nav><Theme/></div></aside>
  <nav className="mobile">{nav[0]}{nav[2]}{nav[4]}<button onClick={()=>set(true)}><Ellipsis size={20}/>Ещё</button></nav>
  {more&&<Modal close={()=>set(false)} title="Ещё"><nav>{nav[1]}{nav[3]}{nav[5]}{nav[6]}</nav><button className="demo" onClick={()=>{set(false);showInfo()}}>{mode}</button><Theme/></Modal>}
 </>
}

export default function App(){
 const data=useJournal();return data?<JournalApp data={data}/>:<p className="p-8">Открываем дневник…</p>
}
function JournalApp({data}:{data:Journal}){
 const path=useLocation().pathname
 const page=pages.find(p=>p[0]===path)
 const [modal,open]=useState('')
 const [form,setForm]=useState<Template>()
 const [entry,select]=useState<Entry>()
 const [error,warn]=useState('')
 const {values,catalog:activities}=data
 const entries=data.entries.filter(e=>!e.date||e.date===today())
 const save=(entries:Entry[])=>update(d=>d.entries=[...d.entries.filter(e=>e.date&&e.date!==today()),...entries])
 const rate=(values:number[])=>update(d=>d.values=values)
 const [active,setActive]=useState<Activity>()
 const [now,tick]=useState(Date.now())
 const [startTime,stamp]=useState(0)
 const [elapsed,hold]=useState(0)
 useEffect(()=>{const id=setInterval(()=>tick(Date.now()),1000);return ()=>clearInterval(id)},[])
 useEffect(()=>{window.scrollTo(0,0);document.title=(page?.[1]||'Сегодня')+' · DayMetry'},[page])
 if(!page)return <Navigate to="/" replace/>
 const seconds=Math.floor((elapsed+(startTime?now-startTime:0))/1000)
 const close=()=>{setForm(undefined);open('');warn('')}
 const edit=(e?:Entry)=>{select(e);open('Записать результат')}
 const date=new Date(now).toLocaleDateString('ru',{weekday:'long',day:'numeric',month:'long'})
 const start=(a:Activity)=>{if(active)return; setActive(a);tick(Date.now());stamp(Date.now());hold(0)}
 const settings=<div className="stack"><section className="panel box stack"><h2>Оформление</h2><Theme/><small>Сборка {__BUILD_SHA__}</small></section><Schedule data={data}/><Backup data={data}/></div>
 return <>
  <Navigation showInfo={()=>open(mode)}/>
  <main>
   <header className="flex items-center justify-between">
    <div className="page-title"><h1>{page[1]}</h1><span>{date}</span></div>
    <button className="secondary" onClick={()=>edit()}><Plus size={18}/>Записать<span className="hidden sm:inline">результат</span></button>
   </header>
   {path==='/'&&<>
    {!demo&&<DayStrip data={data} busy={!!active} open={()=>open(data.days.at(-1)?.end===''?'Завершить день':'Начать день')}/>}
    <Hero cards={picks} start={start} active={active} seconds={seconds} paused={!startTime}
      pause={()=>{if(startTime){hold(elapsed+Date.now()-startTime);stamp(0)}else{tick(Date.now());stamp(Date.now())}}}
      stop={()=>{edit({activity:active!,duration:Math.max(1,Math.ceil(seconds/60)),start:Math.max(0,minutesOfDay(new Date())-Math.ceil(seconds/60)),id:crypto.randomUUID()});setActive(undefined);stamp(0)}}/>
    <StateCards values={values} edit={()=>open('Моё состояние')}/>
    <div className="columns"><Timeline entries={entries} edit={edit} preview/><Breakdown entries={entries}/></div>
   </>}
   {(path==='/activities'||path==='/calendar')&&<Timeline entries={entries} edit={edit}/>}
   {path==='/activities'&&<Catalog data={data} start={start}/>}
   {path==='/analytics'&&<Breakdown entries={entries}/>}
   {path==='/metrics'&&<Builder data={data} run={t=>{setForm(t);open(t.name)}}/>}
   {path==='/tasks'&&<section className="panel box stack">{picks.map(a=><Link className="entry" key={a.title} to="/" onClick={()=>start(a)}><SymbolIcon item={a}/>{a.title}<small>{a.minutes} мин</small></Link>)}</section>}
   {path==='/settings'&&settings}
  </main>
  {modal&&<Modal title={modal} close={close}>
   {['Начать день','Завершить день'].includes(modal)&&<DayForm data={data} close={close}/>}
   {modal===mode&&settings}
   {(form||modal==='Моё состояние')&&<Survey form={form??latest(data.templates)[0]} quick={!form} event={modal} done={async o=>{await update(d=>commitSurvey(d,o));close()}}/>}
   {modal==='Записать результат'&&<form className="stack" onSubmit={e=>{
    e.preventDefault();const data=new FormData(e.currentTarget)
    const [h,m]=String(data.get('time')).split(':').map(Number)
    const row={date:today(),id:entry?.id??crypto.randomUUID(),activity:activities[Number(data.get('activity'))],start:h*60+m,duration:Number(data.get('duration'))}
    if(overlaps(entries,row))return warn('В это время уже есть запись. Измените начало или длительность.')
    save([...entries.filter(e=>e.id!==row.id),row]);close()
   }}>
    <label>Деятельность<select name="activity" defaultValue={entry?activities.indexOf(entry.activity):0}>{activities.map((a,i)=><option key={i} value={i}>{a.title}</option>)}</select></label>
    <label>Начало<input required type="time" name="time" defaultValue={hhmm(entry?.start??minutesOfDay(new Date()))}/></label>
    <label>Длительность, мин<input required name="duration" type="number" defaultValue={entry?.duration??30} min="1" max="1440"/></label>
    {error&&<p role="alert">{error}</p>}
    <button className="primary">Сохранить</button>
   </form>}
  </Modal>}
 </>
}
