import {plan,goal} from "./plans"
import {task,project} from "./tasks"
import {daySchema,today} from "./day"
import {defaults,observation,template} from "./survey"
import Dexie, {type EntityTable} from 'dexie'
import {useLiveQuery} from 'dexie-react-hooks'
import {z} from 'zod'
import {useState} from 'react'
import { activities, initialEntries, metrics } from './demo'

export const activity=z.object({
 taskId:z.string().optional(),title:z.string().min(1), subject:z.string(),group:z.string().min(1),groupName:z.string().optional(),color:z.string().optional(),template:z.string().optional(),
 minutes:z.number().positive(),icon:z.enum(['BookOpen','CodeXml','Coffee','Footprints','Dumbbell','Headphones','Sigma','Sun'])
})
const intervals=z.array(z.tuple([z.number(),z.number().nullable()])).min(1)
export const entry=z.object({links:z.record(z.string(),z.string()).optional(),intervals:intervals.optional(),note:z.string().optional(),id:z.string(),activity,start:z.number().min(0),duration:z.number().positive(),date:z.string().optional()})
export type Entry=z.infer<typeof entry>
export type Activity=z.infer<typeof activity>
export const schema=z.object({
 available:z.number().default(0),weights:z.array(z.number()).length(10).default(Array(10).fill(1)),
 plans:z.array(plan).default([]),goals:z.array(goal).default([]),
 tasks:z.array(task).default([]),projects:z.array(project).default([]),
 timer:z.object({activity,intervals,notified:z.boolean()}).optional(),
 pending:z.object({id:z.string(),version:z.string(),next:activity.optional()}).optional(),
 catalog:z.array(activity).default(activities), customGroups:z.record(z.string(),z.object({name:z.string(),color:z.string()})).default({}),
 days:z.array(daySchema).default([]),morning:z.string().default(""),evening:z.string().default(""),
 templates:z.array(template).min(1).default(defaults),observations:z.array(observation).default([]),
 entries:z.array(entry),
 values:z.array(z.number().min(0).max(10).nullable()).length(5),
})
export type Journal=z.infer<typeof schema>
export const demo=localStorage.getItem('profile')!=='personal'
export const mode=demo?'Демо-режим':'Личный дневник'
const db = new Dexie('daymetry-'+(demo?'demo':'personal')) as Dexie & {journal: EntityTable<{id:string;data:Journal},'id'>}
db.version(1).stores({journal:'id'})
const seed=()=>schema.parse({plans:demo?examplePlans():[],entries:demo?initialEntries.map(e=>({...e,date:today()})):[],values:metrics.map(m=>demo?m.values.at(-1):null)})
async function read(){const row=await db.journal.get('current');return row?schema.parse(row.data):seed()}
export function useJournal(){return useLiveQuery(read,[],undefined)}
export async function update(change:(data:Journal)=>void){
 try{
 await db.transaction('rw',db.journal,async()=>{
  const data=await read()
  change(data)
  await db.journal.put({id:'current',data:schema.parse(data)})
 })
 }catch(err){console.error(err);alert('Запись не сохранена. Проверьте данные и доступное место.'); throw err}
}
export function download(name:string,content:string,type='application/json'){
 const link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob([content],{type}));link.download=name;link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
export function Backup({data}:{data:Journal}){
 const [error,setError]=useState('')
 function backup(){download('daymetry-'+mode+'.json',JSON.stringify({version:1,data},null,2))}
 return <section className="panel box stack"><h2>{mode}</h2>
  <p>{demo?'Вымышленные примеры. Для своих записей откройте отдельный личный дневник.':'Данные хранятся в этом браузере. Скачивайте резервные копии перед очисткой данных сайта.'}</p>
  <button className="primary" onClick={()=>{localStorage.setItem('profile',demo?'personal':'demo');location.hash='/';location.reload()}}>{demo?'Открыть личный дневник':'Посмотреть демо'}</button>
  <button className="secondary" onClick={backup}>Скачать копию JSON</button>
  <label>Восстановить из копии<input type="file" accept=".json" onChange={async e=>{
    const f=e.target.files?.[0];e.target.value='';if(!f)return
    try{
      const copy=z.object({version:z.literal(1),data:schema}).parse(JSON.parse(await f.text()))
      if(!confirm('Заменить дневник данными из копии? Записей занятий — '+copy.data.entries.length+'. Сначала будет скачана текущая копия.'))return
      backup()
      await update(d=>Object.assign(d,copy.data));setError('')
    }catch{setError('Не удалось восстановить копию. Проверьте формат и версию файла.')}
  }}/></label>{error&&<p role="alert">{error}</p>}
 </section>
}
function examplePlans(){
 return [3,4,2].map((index,i)=>({name:activities[index].title,id:'demo-'+i,task:'',habit:false,repeat:'Один раз',start:[450,525,615][i],minutes:[30,75,90][i],date:today(),done:[],skip:[]}))
}
