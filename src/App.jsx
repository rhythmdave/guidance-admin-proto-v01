import React, { useEffect, useMemo, useState } from "react";
import { CalendarDays, CheckCircle2, Users, Plus, Package, School, Search, Bell, ArrowRightLeft, X, Edit3, Trash2, Save, LogOut } from "lucide-react";

/**
 * GUIDANCE Admin Prototype v0.1 (single-file React)
 * - 無後端：使用 localStorage 模擬資料持久化。
 * - 核心功能：
 *   1) 課程/班級管理（開班、容量、老師、教室、循環排程）
 *   2) 課表（週視圖）、衝突檢查（老師/教室/時間）
 *   3) 學員/家長與課包（6/12/20）管理
 *   4) 點名＋銷課（扣點，請假、補課記錄）
 *   5) 基礎儀表板（出席率、方案使用）
 * - 未來接後端：封裝 fakeAPI，集中改動 fetch。
 */

// ---------- 型別 ----------
/** @typedef {{ id:string, name:string, phone?:string, parentName?:string, tags?:string[], packages: PackageRecord[], notes?:string }} Member */
/** @typedef {{ id:string, type:"6"|"12"|"20", purchasedAt:string, expireAt?:string, balance:number, price:number, status:"active"|"expired"|"frozen" }} PackageRecord */
/** @typedef {{ id:string, name:string, skills?:string[], rateType?:"hourly"|"perClass", rate?:number, canSubstitute?:boolean, notes?:string }} Teacher */
/** @typedef {{ id:string, name:string, capacity:number }} Room */
/** @typedef {{ id:string, title:string, level:"Beginner"|"Open"|"Intermediate"|"Advanced", minAge?:number, maxAge?:number, defaultTeacherId?:string }} Course */
/** @typedef {{ id:string, courseId:string, teacherId:string, roomId:string, weekday:0|1|2|3|4|5|6, start:string, end:string, capacity:number, cycle:"weekly"|"biweekly", status:"active"|"paused" }} Class */
/** @typedef {{ id:string, classId:string, date:string, start:string, end:string, roomId:string, teacherId:string }} Session */
/** @typedef {{ id:string, sessionId:string, memberId:string, status:"present"|"absent"|"late"|"leave"|"makeup"|"excused", deducted:boolean, memo?:string }} Attendance */

// ---------- 假資料 & 儲存 ----------
const STORAGE_KEY = "guidance_admin_proto_v01";

function loadStore() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

function saveStore(data) { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); }

function uid(prefix="id") { return `${prefix}_${Math.random().toString(36).slice(2,9)}`; }

const todayISO = () => new Date().toISOString().slice(0,10);

const bootstrap = () => ({
  teachers: /** @type {Teacher[]} */ ([
    { id: uid("t"), name:"Ivy", skills:["K-POP","基礎"], rateType:"perClass", rate:800, canSubstitute:true },
    { id: uid("t"), name:"Jay", skills:["Hiphop"], rateType:"perClass", rate:1000, canSubstitute:true },
  ]),
  rooms: /** @type {Room[]} */ ([
    { id: uid("r"), name:"A 教室", capacity:18 },
    { id: uid("r"), name:"B 教室", capacity:14 },
  ]),
  courses: /** @type {Course[]} */ ([
    { id: uid("c"), title:"K-POP 基礎", level:"Beginner" },
    { id: uid("c"), title:"Hiphop 入門", level:"Open" },
  ]),
  classes: /** @type {Class[]} */ ([
    { id: uid("cls"), courseId:"", teacherId:"", roomId:"", weekday:2, start:"19:00", end:"20:30", capacity:18, cycle:"weekly", status:"active" },
  ]),
  sessions: /** @type {Session[]} */ ([]),
  members: /** @type {Member[]} */ ([
    { id: uid("m"), name:"王小明", phone:"0912-000-111", packages:[{ id:uid("pk"), type:"12", purchasedAt:todayISO(), balance:12, price:12600, status:"active" }] },
    { id: uid("m"), name:"林小美", phone:"0912-000-222", packages:[{ id:uid("pk"), type:"6", purchasedAt:todayISO(), balance:6, price:6600, status:"active" }] },
  ]),
  attendance: /** @type {Attendance[]} */ ([]),
});

// ---------- 假 API 層 ----------
const fakeAPI = {
  get() { return loadStore() ?? (()=>{ const data = bootstrap(); // 修正預設班級關聯
    if (data.classes.length) {
      const t0 = data.teachers[0].id; const r0 = data.rooms[0].id; const c0 = data.courses[0].id;
      data.classes[0].teacherId = t0; data.classes[0].roomId = r0; data.classes[0].courseId = c0;
    }
    saveStore(data); return data; })(); },
  set(data) { saveStore(data); return data; },
};

// ---------- 小工具 ----------
const weekdays = ["日","一","二","三","四","五","六"];
function timeOverlap(aStart,aEnd,bStart,bEnd){ return (aStart < bEnd) && (bStart < aEnd); }

function Tag({children}){ return <span className="px-2 py-0.5 text-xs rounded-full bg-gray-100">{children}</span>; }
function Pill({children}){ return <span className="px-2.5 py-1 text-xs rounded-full bg-black text-white">{children}</span>; }
function Button({children,onClick,type="button",variant="primary",className=""}){
  const base = "inline-flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-medium shadow-sm focus:outline-none";
  const map = { primary:"bg-black text-white hover:opacity-90", ghost:"bg-white border border-gray-200 hover:bg-gray-50", danger:"bg-red-600 text-white hover:bg-red-700" };
  return <button type={type} onClick={onClick} className={`${base} ${map[variant]} ${className}`}>{children}</button>;
}
function Input({value,onChange,placeholder,type="text",className=""}){
  return <input type={type} value={value} onChange={e=>onChange(e.target.value)} placeholder={placeholder} className={`w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-black/10 ${className}`} />
}
function Select({value,onChange,children}){ return <select value={value} onChange={e=>onChange(e.target.value)} className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:outline-none">{children}</select>; }
function Modal({open,onClose,title,children,footer}){
  if(!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/30" onClick={onClose} />
      <div className="relative bg-white w-full max-w-2xl rounded-2xl shadow-xl p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold">{title}</h3>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-gray-100"><X size={18}/></button>
        </div>
        <div className="max-h-[60vh] overflow-auto pr-1">{children}</div>
        {footer && <div className="mt-4 pt-3 border-t border-gray-100 flex justify-end gap-2">{footer}</div>}
      </div>
    </div>
  );
}

// ---------- 主應用 ----------
export default function App(){
  const [store,setStore] = useState(fakeAPI.get());
  useEffect(()=>{ fakeAPI.set(store); },[store]);

  const [tab,setTab] = useState("dashboard");
  const [query,setQuery] = useState("");

  const dashboard = useMemo(()=>{
    const totalMembers = store.members.length;
    const activePk = store.members.flatMap(m=>m.packages).filter(p=>p.status==="active");
    const totalBalance = activePk.reduce((s,p)=>s+p.balance,0);
    const today = new Date();
    const last7 = new Date(); last7.setDate(today.getDate()-7);
    const sessions = store.sessions.filter(s=> new Date(s.date) >= last7);
    const att = store.attendance.filter(a=> sessions.some(s=>s.id===a.sessionId));
    const present = att.filter(a=>a.status==="present").length;
    const attendanceRate = sessions.length? Math.round((present/Math.max(att.length,1))*100):0;
    return { totalMembers,totalBalance,attendanceRate };
  },[store]);

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="sticky top-0 z-40 bg-white border-b border-gray-100">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center gap-4">
          <div className="flex items-center gap-2"><School/><span className="font-semibold">GUIDANCE Admin</span><Pill>MVP v0.1</Pill></div>
          <div className="ml-auto flex items-center gap-2">
            <div className="relative w-64"><Input value={query} onChange={setQuery} placeholder="搜尋學員/課程/老師"/><Search className="absolute right-3 top-2.5" size={16}/></div>
            <button className="p-2 rounded-lg hover:bg-gray-100"><Bell size={18}/></button>
            <button className="p-2 rounded-lg hover:bg-gray-100"><LogOut size={18}/></button>
          </div>
        </div>
        <nav className="max-w-7xl mx-auto px-4 pb-2 flex gap-2 flex-wrap">
          <Tab icon={<Users size={16}/>} id="members" tab={tab} setTab={setTab}>學員</Tab>
          <Tab icon={<Package size={16}/>} id="packages" tab={tab} setTab={setTab}>課包/銷售</Tab>
          <Tab icon={<CalendarDays size={16}/>} id="schedule" tab={tab} setTab={setTab}>課表/排課</Tab>
          <Tab icon={<CheckCircle2 size={16}/>} id="attendance" tab={tab} setTab={setTab}>點名/銷課</Tab>
          <Tab icon={<School size={16}/>} id="courses" tab={tab} setTab={setTab}>課程/班級</Tab>
          <Tab icon={<ArrowRightLeft size={16}/>} id="dashboard" tab={tab} setTab={setTab}>儀表板</Tab>
        </nav>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-6">
        {tab==="dashboard" && <DashboardCard data={dashboard} store={store} />}
        {tab==="members" && <MembersPage store={store} setStore={setStore} query={query} />}
        {tab==="packages" && <PackagesPage store={store} setStore={setStore} />}
        {tab==="schedule" && <SchedulePage store={store} setStore={setStore} />}
        {tab==="attendance" && <AttendancePage store={store} setStore={setStore} />}
        {tab==="courses" && <CoursesPage store={store} setStore={setStore} />}
      </main>

      <footer className="py-8 text-center text-xs text-gray-500">© {new Date().getFullYear()} GUIDANCE. Prototype for planning only.</footer>
    </div>
  );
}

function Tab({id,tab,setTab,icon,children}){
  const active = tab===id;
  return (
    <button onClick={()=>setTab(id)} className={`px-3 py-2 rounded-xl text-sm flex items-center gap-2 ${active?"bg-black text-white":"bg-white border border-gray-200 hover:bg-gray-50"}`}>
      {icon}{children}
    </button>
  );
}

// ---------- 儀表板 ----------
function Stat({label,value,sub}){
  return (
    <div className="flex-1 bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
      <div className="text-sm text-gray-500">{label}</div>
      <div className="text-2xl font-semibold mt-1">{value}</div>
      {sub && <div className="text-xs text-gray-400 mt-2">{sub}</div>}
    </div>
  );
}
function DashboardCard({data,store}){
  const topCourses = React.useMemo(()=>{
    const map = new Map();
    for(const cls of store.classes){
      const course = store.courses.find(c=>c.id===cls.courseId)?.title ?? "(未命名)";
      map.set(course,(map.get(course)||0)+1);
    }
    return Array.from(map.entries()).sort((a,b)=>b[1]-a[1]).slice(0,5);
  },[store]);
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Stat label="學員數" value={data.totalMembers} />
        <Stat label="方案總餘額" value={data.totalBalance} sub="active packages balance" />
        <Stat label="近7日出席率" value={`${data.attendanceRate}%`} />
      </div>
      <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
        <div className="font-medium mb-3">熱門課程（依開班數）</div>
        <ul className="text-sm text-gray-700 grid md:grid-cols-2 gap-y-2">
          {topCourses.map(([name,count])=> <li key={name} className="flex items-center justify-between"><span>{name}</span><Tag>{count} 班</Tag></li>)}
        </ul>
      </div>
    </div>
  );
}

// ---------- 學員頁 ----------
function MembersPage({store,setStore,query}){
  const [open,setOpen] = React.useState(false);
  const [form,setForm] = React.useState({ name:"", phone:"" });
  const filtered = store.members.filter(m=> (m.name+ (m.phone||"")).toLowerCase().includes(query.toLowerCase()));

  const add = ()=>{
    const id = uid("m");
    setStore({...store, members:[...store.members, { id, name:form.name, phone:form.phone, packages:[] }]});
    setOpen(false); setForm({name:"", phone:""});
  };
  const remove = (id)=> setStore({...store, members: store.members.filter(m=>m.id!==id)});

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="text-lg font-semibold">學員名單</div>
        <Button onClick={()=>setOpen(true)}><Plus size={16}/>新增學員</Button>
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-gray-500">
            <tr>
              <th className="text-left px-4 py-2">姓名</th>
              <th className="text-left px-4 py-2">電話</th>
              <th className="text-left px-4 py-2">課包餘額</th>
              <th className="text-right px-4 py-2">操作</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map(m=>{
              const total = m.packages.filter(p=>p.status==="active").reduce((s,p)=>s+p.balance,0);
              return (
                <tr key={m.id} className="border-t border-gray-100">
                  <td className="px-4 py-2">{m.name}</td>
                  <td className="px-4 py-2">{m.phone||""}</td>
                  <td className="px-4 py-2">{total}</td>
                  <td className="px-4 py-2 text-right flex items-center gap-2 justify-end">
                    <MemberPackageQuick m={m} store={store} setStore={setStore} />
                    <Button variant="ghost" onClick={()=>remove(m.id)}><Trash2 size={16}/>刪除</Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <Modal open={open} onClose={()=>setOpen(false)} title="新增學員">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <div className="text-xs text-gray-500 mb-1">姓名</div>
            <Input value={form.name} onChange={v=>setForm({...form,name:v})} placeholder="例：王小明"/>
          </div>
          <div>
            <div className="text-xs text-gray-500 mb-1">電話</div>
            <Input value={form.phone} onChange={v=>setForm({...form,phone:v})} placeholder="0912-xxx-xxx"/>
          </div>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={()=>setOpen(false)}>取消</Button>
          <Button onClick={add}><Save size={16}/>儲存</Button>
        </div>
      </Modal>
    </div>
  );
}

function MemberPackageQuick({m,store,setStore}){
  const [open,setOpen]=React.useState(false);
  const [type,setType]=React.useState("6");
  const [price,setPrice]=React.useState(6600);
  const addPackage=()=>{
    const pk={ id:uid("pk"), type, purchasedAt:todayISO(), balance:Number(type), price, status:"active" };
    setStore({...store, members: store.members.map(x=> x.id===m.id? {...x, packages:[...x.packages, pk]}:x)});
    setOpen(false);
  };
  return (
    <>
      <Button variant="ghost" onClick={()=>setOpen(true)}><Plus size={16}/>售課</Button>
      <Modal open={open} onClose={()=>setOpen(false)} title={`售課給：${m.name}`}>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <div className="text-xs text-gray-500 mb-1">方案</div>
            <Select value={type} onChange={setType}>
              <option value="6">6 堂</option>
              <option value="12">12 堂</option>
              <option value="20">20 堂</option>
            </Select>
          </div>
          <div>
            <div className="text-xs text-gray-500 mb-1">售價（TWD）</div>
            <Input type="number" value={price} onChange={v=>setPrice(Number(v)||0)} />
          </div>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={()=>setOpen(false)}>取消</Button>
          <Button onClick={addPackage}><Save size={16}/>確認售課</Button>
        </div>
      </Modal>
    </>
  );
}

// ---------- 課包/銷售頁 ----------
function PackagesPage({store,setStore}){
  const members = store.members;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="text-lg font-semibold">課包與銷售</div>
      </div>
      <div className="bg-white rounded-2xl border border-gray-100 p-4">
        <div className="text-sm text-gray-600 mb-3">快速檢視：有效方案與餘額</div>
        <div className="grid md:grid-cols-2 gap-3">
          {members.map(m=>{
            const active = m.packages.filter(p=>p.status==="active");
            const total = active.reduce((s,p)=>s+p.balance,0);
            return (
              <div key={m.id} className="border border-gray-100 rounded-xl p-3">
                <div className="font-medium">{m.name}</div>
                <div className="text-xs text-gray-500">共 {active.length} 個有效方案，總餘額 <b>{total}</b></div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {active.map(p=> <Tag key={p.id}>{p.type}堂｜餘{p.balance}</Tag>)}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ---------- 課表/排課頁 ----------
function SchedulePage({store,setStore}){
  const [open,setOpen] = React.useState(false);
  const [form,setForm] = React.useState({ courseId:"", teacherId:"", roomId:"", weekday:1, start:"19:00", end:"20:30", capacity:12, cycle:"weekly"});
  React.useEffect(()=>{
    if(!form.courseId && store.courses[0]) setForm(f=>({...f, courseId: store.courses[0].id }));
    if(!form.teacherId && store.teachers[0]) setForm(f=>({...f, teacherId: store.teachers[0].id }));
    if(!form.roomId && store.rooms[0]) setForm(f=>({...f, roomId: store.rooms[0].id }));
  },[store]);

  const conflicts = (cls)=>{
    return store.classes.some(c=> c.id!==cls.id && c.status==="active" && c.roomId===cls.roomId && c.weekday===cls.weekday && timeOverlap(cls.start,cls.end,c.start,c.end))
      || store.classes.some(c=> c.id!==cls.id && c.status==="active" && c.teacherId===cls.teacherId && c.weekday===cls.weekday && timeOverlap(cls.start,cls.end,c.start,c.end));
  };

  const addClass = ()=>{
    const cls = { id:uid("cls"), ...form, status:"active" };
    if(conflicts(cls)) { alert("與現有課表衝突（老師或教室）"); return; }
    setStore({...store, classes:[...store.classes, cls]});
    setOpen(false);
  };

  const weekCols = [1,2,3,4,5,6,0];
  const byWeekday = (w)=> store.classes.filter(c=>c.weekday===w && c.status==="active");

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="text-lg font-semibold">課表（週）</div>
        <Button onClick={()=>setOpen(true)}><Plus size={16}/>新增開班</Button>
      </div>

      <div className="grid md:grid-cols-7 gap-3">
        {weekCols.map(w=> (
          <div key={w} className="bg-white rounded-2xl border border-gray-100 p-3 min-h-[180px]">
            <div className="text-sm text-gray-500 mb-2">星期{weekdays[w]}</div>
            <div className="space-y-2">
              {byWeekday(w).map(cls=> <ClassCard key={cls.id} cls={cls} store={store} setStore={setStore} />)}
            </div>
          </div>
        ))}
      </div>

      <Modal open={open} onClose={()=>setOpen(false)} title="新增開班">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <div className="text-xs text-gray-500 mb-1">課程</div>
            <Select value={form.courseId} onChange={v=>setForm({...form,courseId:v})}>
              {store.courses.map(c=> <option key={c.id} value={c.id}>{c.title}</option>)}
            </Select>
          </div>
          <div>
            <div className="text-xs text-gray-500 mb-1">老師</div>
            <Select value={form.teacherId} onChange={v=>setForm({...form,teacherId:v})}>
              {store.teachers.map(t=> <option key={t.id} value={t.id}>{t.name}</option>)}
            </Select>
          </div>
          <div>
            <div className="text-xs text-gray-500 mb-1">教室</div>
            <Select value={form.roomId} onChange={v=>setForm({...form,roomId:v})}>
              {store.rooms.map(r=> <option key={r.id} value={r.id}>{r.name}</option>)}
            </Select>
          </div>
          <div>
            <div className="text-xs text-gray-500 mb-1">星期</div>
            <Select value={form.weekday} onChange={v=>setForm({...form,weekday:Number(v)})}>
              {weekdays.map((w,i)=> <option key={i} value={i}>{w}</option>)}
            </Select>
          </div>
          <div>
            <div className="text-xs text-gray-500 mb-1">時間</div>
            <div className="flex items-center gap-2">
              <Input value={form.start} onChange={v=>setForm({...form,start:v})} type="time"/>
              <span className="text-gray-400">—</span>
              <Input value={form.end} onChange={v=>setForm({...form,end:v})} type="time"/>
            </div>
          </div>
          <div>
            <div className="text-xs text-gray-500 mb-1">容量</div>
            <Input type="number" value={form.capacity} onChange={v=>setForm({...form,capacity:Number(v)||0})} />
          </div>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={()=>setOpen(false)}>取消</Button>
          <Button onClick={addClass}><Save size={16}/>新增</Button>
        </div>
      </Modal>
    </div>
  );
}

function ClassCard({cls,store,setStore}){
  const course = store.courses.find(c=>c.id===cls.courseId);
  const teacher = store.teachers.find(t=>t.id===cls.teacherId);
  const room = store.rooms.find(r=>r.id===cls.roomId);
  const [open,setOpen]=React.useState(false);
  const [cap,setCap]=React.useState(cls.capacity);
  const pause=()=> setStore({...store, classes: store.classes.map(c=> c.id===cls.id? {...c,status:"paused"}:c)});
  const resume=()=> setStore({...store, classes: store.classes.map(c=> c.id===cls.id? {...c,status:"active"}:c)});
  const remove=()=> setStore({...store, classes: store.classes.filter(c=>c.id!==cls.id)});
  const save=()=>{ setStore({...store, classes: store.classes.map(c=> c.id===cls.id? {...c,capacity:cap}:c)}); setOpen(false); };
  return (
    <div className="rounded-xl border border-gray-200 p-3">
      <div className="font-medium">{course?.title || "(未命名)"}</div>
      <div className="text-xs text-gray-500 mt-1">{teacher?.name}｜{room?.name}｜{cls.start}-{cls.end}｜{cls.cycle==="weekly"?"每週":"隔週"}</div>
      <div className="mt-2 flex items-center justify-between">
        <Tag>容量 {cls.capacity}</Tag>
        <div className="flex items-center gap-2">
          <Button variant="ghost" onClick={()=>setOpen(true)}><Edit3 size={16}/>設定</Button>
          {cls.status==="active"? <Button variant="ghost" onClick={pause}>暫停</Button> : <Button variant="ghost" onClick={resume}>啟用</Button>}
          <Button variant="ghost" onClick={remove}><Trash2 size={16}/>刪除</Button>
        </div>
      </div>
      <Modal open={open} onClose={()=>setOpen(false)} title="班級設定">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <div className="text-xs text-gray-500 mb-1">容量</div>
            <Input type="number" value={cap} onChange={v=>setCap(Number(v)||0)} />
          </div>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={()=>setOpen(false)}>取消</Button>
          <Button onClick={save}><Save size={16}/>儲存</Button>
        </div>
      </Modal>
    </div>
  );
}

// ---------- 點名/銷課頁 ----------
function AttendancePage({store,setStore}){
  const weekday = new Date().getDay();
  const todayClasses = store.classes.filter(c=>c.weekday===weekday && c.status==="active");
  const [selected,setSelected]=React.useState(null);

  const [memberId,setMemberId]=React.useState("");
  const [status,setStatus]=React.useState("present");
  const [deduct,setDeduct]=React.useState(true);

  const choose=(cls)=> setSelected(cls);

  const todayISO = () => new Date().toISOString().slice(0,10);

  const submit=()=>{
    if(!selected) return;
    const sessionId = uid("ses");
    const session = { id:sessionId, classId:selected.id, date:todayISO(), start:selected.start, end:selected.end, roomId:selected.roomId, teacherId:selected.teacherId };
    const att = { id:uid("att"), sessionId, memberId, status, deducted:deduct };
    const targetMember = store.members.find(m=>m.id===memberId);
    if(deduct && targetMember){
      const pk = [...targetMember.packages].reverse().find(p=>p.status==="active" && p.balance>0);
      if(pk){ pk.balance -= 1; }
    }
    setStore({...store,
      sessions:[...store.sessions, session],
      attendance:[...store.attendance, att],
      members: store.members.map(m=> m.id===memberId? targetMember : m),
    });
  };

  return (
    <div className="space-y-4">
      <div className="text-lg font-semibold">今日點名（星期{["日","一","二","三","四","五","六"][weekday]}）</div>
      <div className="grid md:grid-cols-3 gap-3">
        <div className="md:col-span-1 space-y-2">
          {todayClasses.length===0 && <div className="text-sm text-gray-500">今日無排課。</div>}
          {todayClasses.map(c=>{
            const course = store.courses.find(x=>x.id===c.courseId)?.title;
            const teacher = store.teachers.find(x=>x.id===c.teacherId)?.name;
            const active = selected?.id===c.id;
            return (
              <button key={c.id} onClick={()=>choose(c)} className={`w-full text-left border rounded-xl p-3 ${active?"border-black bg-black/5":"border-gray-200 bg-white hover:bg-gray-50"}`}>
                <div className="font-medium">{course}</div>
                <div className="text-xs text-gray-500">{teacher}｜{c.start}-{c.end}</div>
              </button>
            );
          })}
        </div>
        <div className="md:col-span-2">
          {!selected && <div className="text-sm text-gray-500">請先選擇左側班級。</div>}
          {selected && (
            <div className="bg-white rounded-2xl border border-gray-100 p-4 space-y-3">
              <div className="font-medium">{store.courses.find(c=>c.id===selected.courseId)?.title}｜{store.teachers.find(t=>t.id===selected.teacherId)?.name}</div>
              <div className="grid md:grid-cols-3 gap-3">
                <div>
                  <div className="text-xs text-gray-500 mb-1">選擇學員</div>
                  <Select value={memberId} onChange={setMemberId}>
                    <option value="">—</option>
                    {store.members.map(m=> <option key={m.id} value={m.id}>{m.name}</option>)}
                  </Select>
                </div>
                <div>
                  <div className="text-xs text-gray-500 mb-1">狀態</div>
                  <Select value={status} onChange={setStatus}>
                    <option value="present">到課</option>
                    <option value="late">遲到</option>
                    <option value="leave">早退</option>
                    <option value="makeup">補課</option>
                    <option value="excused">請假</option>
                    <option value="absent">缺席</option>
                  </Select>
                </div>
                <div className="flex items-end">
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={deduct} onChange={e=>setDeduct(e.target.checked)} /> 扣點</label>
                </div>
              </div>
              <div className="flex justify-end"><Button onClick={submit}><Save size={16}/>記錄點名</Button></div>

              <div className="pt-3 border-t border-gray-100">
                <div className="text-sm text-gray-600 mb-2">本班近紀錄</div>
                <div className="max-h-40 overflow-auto border border-gray-100 rounded-xl">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 text-gray-500"><tr><th className="text-left px-3 py-1">日期</th><th className="text-left px-3 py-1">學員</th><th className="text-left px-3 py-1">狀態</th></tr></thead>
                    <tbody>
                      {store.attendance.slice(-20).reverse().map(a=>{
                        const s = store.sessions.find(s=>s.id===a.sessionId);
                        if(!s || s.classId!==selected.id) return null;
                        const m = store.members.find(m=>m.id===a.memberId);
                        return <tr key={a.id} className="border-t"><td className="px-3 py-1">{s.date}</td><td className="px-3 py-1">{m?.name}</td><td className="px-3 py-1">{a.status}{a.deducted?"｜扣1":""}</td></tr>
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------- 課程/班級頁 ----------
function CoursesPage({store,setStore}){
  const [openCourse,setOpenCourse]=React.useState(false);
  const [courseTitle,setCourseTitle]=React.useState("");
  const [courseLevel,setCourseLevel]=React.useState("Beginner");

  const addCourse=()=>{
    setStore({...store, courses:[...store.courses, { id:uid("c"), title:courseTitle, level:courseLevel } ]});
    setOpenCourse(false); setCourseTitle("");
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="text-lg font-semibold">課程與老師/教室</div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" onClick={()=>setOpenCourse(true)}><Plus size={16}/>新增課程</Button>
        </div>
      </div>

      <div className="grid md:grid-cols-3 gap-3">
        <div className="bg-white rounded-2xl border border-gray-100 p-4">
          <div className="font-medium mb-2">課程</div>
          <ul className="space-y-2">
            {store.courses.map(c=> <li key={c.id} className="border rounded-xl p-3"><div className="font-medium">{c.title}</div><div className="text-xs text-gray-500">{c.level}</div></li>)}
          </ul>
        </div>
        <div className="bg-white rounded-2xl border border-gray-100 p-4">
          <div className="font-medium mb-2">老師</div>
          <ul className="space-y-2">
            {store.teachers.map(t=> <li key={t.id} className="border rounded-xl p-3"><div className="font-medium">{t.name}</div><div className="text-xs text-gray-500">{t.skills?.join("、")}</div></li>)}
          </ul>
        </div>
        <div className="bg-white rounded-2xl border border-gray-100 p-4">
          <div className="font-medium mb-2">教室</div>
          <ul className="space-y-2">
            {store.rooms.map(r=> <li key={r.id} className="border rounded-xl p-3"><div className="font-medium">{r.name}</div><div className="text-xs text-gray-500">容量 {r.capacity}</div></li>)}
          </ul>
        </div>
      </div>

      <Modal open={openCourse} onClose={()=>setOpenCourse(false)} title="新增課程">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <div className="text-xs text-gray-500 mb-1">課程名稱</div>
            <Input value={courseTitle} onChange={setCourseTitle} placeholder="例：K-POP 基礎"/>
          </div>
          <div>
            <div className="text-xs text-gray-500 mb-1">等級</div>
            <Select value={courseLevel} onChange={setCourseLevel}>
              <option value="Beginner">Beginner</option>
              <option value="Open">Open</option>
              <option value="Intermediate">Intermediate</option>
              <option value="Advanced">Advanced</option>
            </Select>
          </div>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={()=>setOpenCourse(false)}>取消</Button>
          <Button onClick={addCourse}><Save size={16}/>新增</Button>
        </div>
      </Modal>
    </div>
  );
}
