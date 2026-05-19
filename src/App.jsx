import React, { useEffect, useMemo, useState } from 'react'
import { CalendarDays, CheckCircle, Clock, Download, Edit3, Eye, Folder, GanttChart, List, Plus, Trash2, X } from 'lucide-react'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'

const PRIORITY_COLORS = ['#ef4444', '#f59e0b', '#3b82f6', '#8b5cf6', '#64748b']
const PRIORITY_LABELS = ['Crítica', 'Alta', 'Média', 'Baixa', 'Mínima']
const uid = () => crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`
const todayISO = () => new Date().toISOString().slice(0, 10)
const plusDays = days => { const d = new Date(); d.setDate(d.getDate() + days); return d.toISOString().slice(0, 10) }
const toDate = s => { const d = new Date(s); d.setHours(0, 0, 0, 0); return d }
const diffDays = (a, b) => Math.round((toDate(b) - toDate(a)) / 86400000)
const fmt = s => new Date(s).toLocaleDateString('pt-PT', { day: '2-digit', month: '2-digit', year: 'numeric' })

function useLocalStorage(key, initialValue) {
  const [value, setValue] = useState(() => {
    try { return JSON.parse(localStorage.getItem(key)) ?? initialValue } catch { return initialValue }
  })
  useEffect(() => localStorage.setItem(key, JSON.stringify(value)), [key, value])
  return [value, setValue]
}

export default function App() {
  const [page, setPage] = useState('tasks')
  const [projects, setProjects] = useLocalStorage('pt_projects', [])
  const [tasks, setTasks] = useLocalStorage('pt_tasks', [])
  const [logs, setLogs] = useLocalStorage('pt_logs', [])
  const [filterStart, setFilterStart] = useState(todayISO())
  const [filterEnd, setFilterEnd] = useState(plusDays(14))
  const [projectFilter, setProjectFilter] = useState('')
  const [fullscreen, setFullscreen] = useState(false)
  const [editingTask, setEditingTask] = useState(null)
  const [editingProject, setEditingProject] = useState(null)
  const [newTask, setNewTask] = useState({ title: '', projectId: '', start: todayISO(), end: plusDays(7), priority: 3, totalHours: 8, parentId: '' })
  const [newProject, setNewProject] = useState({ title: '', description: '', color: '#3b82f6' })
  const [newLog, setNewLog] = useState({ taskId: '', person: '', hours: 1 })

  const parentTasks = useMemo(() => tasks.filter(t => !t.parentId), [tasks])
  const sortedParentTasks = useMemo(() => sortTasks(parentTasks).filter(t => !projectFilter || t.projectId === projectFilter), [parentTasks, projectFilter])
  const completedMain = parentTasks.filter(t => t.completed).length
  const globalProgress = parentTasks.length ? Math.round((completedMain / parentTasks.length) * 100) : 0

  function sortTasks(items) {
    return [...items].sort((a, b) => {
      if (!!a.completed !== !!b.completed) return a.completed ? 1 : -1
      if (+a.priority !== +b.priority) return +a.priority - +b.priority
      return toDate(a.start) - toDate(b.start)
    })
  }

  function subtasksOf(parentId) { return sortTasks(tasks.filter(t => t.parentId === parentId)) }
  function projectById(id) { return projects.find(p => p.id === id) }
  function taskById(id) { return tasks.find(t => t.id === id) }
  function loggedHours(taskId) { return logs.filter(l => l.taskId === taskId).reduce((s, l) => s + Number(l.hours || 0), 0) }
  function progressOf(task) {
    const subs = subtasksOf(task.id)
    if (subs.length) return Math.round((subs.filter(s => s.completed).length / subs.length) * 100)
    if (task.completed) return 100
    return Math.min(100, Math.round((loggedHours(task.id) / Math.max(1, Number(task.totalHours || 1))) * 100))
  }

  function addTask(e) {
    e.preventDefault()
    if (!newTask.title.trim()) return
    if (toDate(newTask.end) < toDate(newTask.start)) return alert('A data de fim não pode ser anterior à data de início.')
    setTasks([...tasks, { id: uid(), title: newTask.title.trim(), projectId: newTask.projectId, start: newTask.start, end: newTask.end, priority: Number(newTask.priority), totalHours: Number(newTask.totalHours || 0), completed: false, parentId: newTask.parentId || '' }])
    setNewTask({ title: '', projectId: '', start: todayISO(), end: plusDays(7), priority: 3, totalHours: 8, parentId: '' })
  }

  function addSubtask(parent) {
    const title = prompt('Título da subtarefa:')
    if (!title?.trim()) return
    setTasks([...tasks, { id: uid(), title: title.trim(), projectId: parent.projectId, start: parent.start, end: parent.end, priority: parent.priority, totalHours: 0, completed: false, parentId: parent.id }])
  }

  function saveTask(task) {
    if (toDate(task.end) < toDate(task.start)) return alert('A data de fim não pode ser anterior à data de início.')
    setTasks(tasks.map(t => t.id === task.id ? { ...task, priority: Number(task.priority), totalHours: Number(task.totalHours || 0) } : t))
    setEditingTask(null)
  }

  function toggleDone(task) {
    setTasks(prev => prev.map(t => t.id === task.id ? { ...t, completed: !t.completed } : t))
  }

  function deleteTask(task) {
    if (!confirm('Eliminar esta tarefa?')) return
    const ids = [task.id, ...subtasksOf(task.id).map(s => s.id)]
    setTasks(tasks.filter(t => !ids.includes(t.id)))
    setLogs(logs.filter(l => !ids.includes(l.taskId)))
  }

  function addProject(e) {
    e.preventDefault()
    if (!newProject.title.trim()) return
    setProjects([...projects, { id: uid(), title: newProject.title.trim(), description: newProject.description.trim(), color: newProject.color }])
    setNewProject({ title: '', description: '', color: '#3b82f6' })
  }

  function deleteProject(project) {
    if (!confirm('Eliminar projecto? As tarefas ficam sem projecto associado.')) return
    setProjects(projects.filter(p => p.id !== project.id))
    setTasks(tasks.map(t => t.projectId === project.id ? { ...t, projectId: '' } : t))
  }

  function addLog(e) {
    e.preventDefault()
    if (!newLog.taskId || !newLog.person.trim()) return
    setLogs([{ id: uid(), ...newLog, hours: Number(newLog.hours), date: new Date().toISOString() }, ...logs])
    setNewLog({ taskId: '', person: '', hours: 1 })
  }

  function exportPDF() {
    const doc = new jsPDF({ orientation: 'landscape' })
    doc.setFontSize(16)
    doc.text('TASKY', 14, 16)
    autoTable(doc, {
      startY: 24,
      head: [['Tarefa', 'Projecto', 'Início', 'Fim', 'Prioridade', 'Horas', 'Progresso', 'Estado']],
      body: tasks.map(t => [
        `${t.parentId ? '↳ ' : ''}${t.title}`,
        projectById(t.projectId)?.title || '',
        fmt(t.start), fmt(t.end), `${t.priority} - ${PRIORITY_LABELS[t.priority - 1]}`,
        `${loggedHours(t.id)}/${t.totalHours || 0}h`, `${progressOf(t)}%`, t.completed ? 'Concluída' : 'Em curso'
      ])
    })
    doc.save('plano-de-trabalhos.pdf')
  }

  const rows = sortedParentTasks.flatMap(t => [t, ...subtasksOf(t.id)])

  return <div className="min-h-screen">
    <Header page={page} setPage={setPage} progress={globalProgress} completed={completedMain} total={parentTasks.length} exportPDF={exportPDF} />

    {page === 'tasks' && <main className="mx-auto max-w-6xl px-4 py-6 sm:px-8">
      <TaskForm value={newTask} setValue={setNewTask} projects={projects} onSubmit={addTask} />
      <Filters filterStart={filterStart} setFilterStart={setFilterStart} filterEnd={filterEnd} setFilterEnd={setFilterEnd} projectFilter={projectFilter} setProjectFilter={setProjectFilter} projects={projects} onFullscreen={() => setFullscreen(true)} />
      <Gantt rows={rows} filterStart={filterStart} filterEnd={filterEnd} projectById={projectById} loggedHours={loggedHours} progressOf={progressOf} onDone={toggleDone} onEdit={setEditingTask} onDelete={deleteTask} onAddSub={addSubtask} />
    </main>}

    {page === 'projects' && <main className="mx-auto max-w-6xl px-4 py-6 sm:px-8">
      <BackButton onClick={() => setPage('tasks')} />
      <ProjectForm value={newProject} setValue={setNewProject} onSubmit={addProject} />
      <ProjectGrid projects={projects} tasks={tasks} onEdit={setEditingProject} onDelete={deleteProject} onView={p => { setProjectFilter(p.id); setPage('tasks') }} />
    </main>}

    {page === 'hours' && <main className="mx-auto max-w-6xl px-4 py-6 sm:px-8">
      <BackButton onClick={() => setPage('tasks')} />
      <HoursForm value={newLog} setValue={setNewLog} tasks={tasks} onSubmit={addLog} />
      <HoursTable logs={logs} tasks={tasks} loggedHours={loggedHours} onDelete={log => setLogs(logs.filter(l => l.id !== log.id))} />
    </main>}

    {editingTask && <TaskModal task={editingTask} projects={projects} onClose={() => setEditingTask(null)} onSave={saveTask} />}
    {editingProject && <ProjectModal project={editingProject} onClose={() => setEditingProject(null)} onSave={p => { setProjects(projects.map(x => x.id === p.id ? p : x)); setEditingProject(null) }} />}
    {fullscreen && <FullscreenGantt rows={rows} filterStart={filterStart} filterEnd={filterEnd} projectById={projectById} loggedHours={loggedHours} progressOf={progressOf} onClose={() => setFullscreen(false)} />}
  </div>
}

function Header({ page, setPage, progress, completed, total, exportPDF }) {
  return <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/80 px-4 py-5 backdrop-blur-xl sm:px-8">
    <div className="mx-auto flex max-w-6xl flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div><h1 className="text-3xl font-black tracking-tight text-slate-900">
  TASKY
</h1>
<p className="mt-2 opacity-75">Diagrama de Gantt · Gestão diária por prioridade e projecto</p></div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <button onClick={exportPDF} className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-800 px-4 py-2 text-sm font-semibold text-white hover:brightness-110"><Download size={16}/>Exportar PDF</button>
        <div className="flex min-w-[260px] items-center gap-3"><span className="font-bold">Progresso</span><div className="h-7 flex-1 overflow-hidden rounded-full bg-slate-300"><div className="h-full rounded-full bg-emerald-400 transition-all" style={{ width: `${progress}%` }} /></div><b className="min-w-12 text-right text-emerald-500">{progress}%</b></div>
      </div>
    </div>
    <div className="mx-auto mt-4 flex max-w-6xl gap-2">
      <Tab active={page==='tasks'} onClick={() => setPage('tasks')} icon={<GanttChart size={15}/>} label="Tarefas" />
      <Tab active={page==='projects'} onClick={() => setPage('projects')} icon={<Folder size={15}/>} label="Projectos" />
      <Tab active={page==='hours'} onClick={() => setPage('hours')} icon={<Clock size={15}/>} label="Horas" />
      <span className="ml-auto text-sm font-semibold text-slate-500">{completed}/{total} concluídas</span>
    </div>
  </header>
}
function Tab({active,onClick,icon,label}) { return <button onClick={onClick} className={`inline-flex items-center gap-1.5 rounded-lg px-5 py-2 text-sm font-semibold ${active ? 'bg-orange-300 text-slate-900' : 'text-slate-500 hover:bg-slate-200'}`}>{icon}{label}</button> }
function BackButton({onClick}) { return <button onClick={onClick} className="mb-4 rounded-lg bg-slate-700 px-4 py-2 text-sm font-semibold text-white">Voltar</button> }

function TaskForm({ value, setValue, projects, onSubmit }) { return <form onSubmit={onSubmit} className="mb-8 rounded-xl border border-slate-300 bg-white/45 p-6"><div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
  <Field label="Tarefa" className="sm:col-span-3"><input required value={value.title} onChange={e=>setValue({...value,title:e.target.value})} className="input" /></Field>
  <Field label="Projecto" className="sm:col-span-2"><select value={value.projectId} onChange={e=>setValue({...value,projectId:e.target.value})} className="input"><option value="">— Sem projecto —</option>{projects.map(p=><option key={p.id} value={p.id}>{p.title}</option>)}</select></Field>
  <Field label="Início" className="sm:col-span-2"><input type="date" required value={value.start} onChange={e=>setValue({...value,start:e.target.value})} className="input" /></Field>
  <Field label="Fim" className="sm:col-span-2"><input type="date" required value={value.end} onChange={e=>setValue({...value,end:e.target.value})} className="input" /></Field>
  <Field label="Prioridade" className="sm:col-span-1"><select value={value.priority} onChange={e=>setValue({...value,priority:e.target.value})} className="input">{[1,2,3,4,5].map(n=><option key={n}>{n}</option>)}</select></Field>
  <Field label="Horas" className="sm:col-span-1"><input type="number" min="0" value={value.totalHours} onChange={e=>setValue({...value,totalHours:e.target.value})} className="input" /></Field>
  <button className="self-end rounded-lg bg-orange-300 px-4 py-3 font-semibold text-slate-900 hover:brightness-105 sm:col-span-1"><Plus className="mx-auto" size={18}/></button>
</div></form> }
function Field({ label, className='', children }) { return <label className={`block ${className}`}><span className="mb-2 block text-sm font-semibold">{label}</span>{children}</label> }

function Filters(props) { return <div className="mb-4 flex flex-wrap items-center gap-3"><span className="text-sm font-semibold">Intervalo visível:</span><input type="date" value={props.filterStart} onChange={e=>props.setFilterStart(e.target.value)} className="input-sm"/><span>→</span><input type="date" value={props.filterEnd} onChange={e=>props.setFilterEnd(e.target.value)} className="input-sm"/><select value={props.projectFilter} onChange={e=>props.setProjectFilter(e.target.value)} className="input-sm ml-auto"><option value="">Todos os projectos</option>{props.projects.map(p=><option key={p.id} value={p.id}>{p.title}</option>)}</select><button onClick={props.onFullscreen} className="inline-flex items-center gap-1 rounded bg-blue-600 px-3 py-2 text-xs font-semibold text-white"><List size={14}/>Gantt Completo</button></div> }

function Gantt({ rows, filterStart, filterEnd, projectById, loggedHours, progressOf, onDone, onEdit, onDelete, onAddSub }) {
  const totalDays = Math.max(1, diffDays(filterStart, filterEnd) + 1)
  const days = Array.from({length: totalDays}, (_,i) => { const d = toDate(filterStart); d.setDate(d.getDate()+i); return d })
  return <div className="overflow-hidden rounded-xl border border-amber-200 bg-amber-50/80">
    <div className="flex overflow-x-auto border-b border-amber-200 text-sm font-bold text-amber-900"><div className="w-[270px] shrink-0 border-r border-amber-200 px-4 py-3">Tarefa</div><div className="flex flex-1">{days.map(d=><div key={d.toISOString()} className="min-w-[42px] flex-1 border-r border-amber-100 py-3 text-center text-[11px]">{d.toLocaleDateString('pt-PT',{day:'2-digit',month:'short'})}</div>)}</div></div>
    {!rows.length && <div className="py-16 text-center text-sm opacity-60">Nenhuma tarefa criada.</div>}
    {rows.map(t => <GanttRow key={t.id} task={t} totalDays={totalDays} filterStart={filterStart} project={projectById(t.projectId)} logged={loggedHours(t.id)} progress={progressOf(t)} onDone={onDone} onEdit={onEdit} onDelete={onDelete} onAddSub={onAddSub}/>) }
  </div>
}
function GanttRow({ task, totalDays, filterStart, project, logged, progress, onDone, onEdit, onDelete, onAddSub }) {
  const left = Math.max(0, diffDays(filterStart, task.start)) / totalDays * 100
  const endDay = Math.min(totalDays, Math.max(0, diffDays(filterStart, task.end)+1))
  const width = Math.max(0, endDay - Math.max(0, diffDays(filterStart, task.start))) / totalDays * 100
  const color = task.completed ? '#10b981' : (task.parentId ? '#8b5cf6' : PRIORITY_COLORS[task.priority-1])
  const overdue = !task.completed && toDate(task.end) < toDate(todayISO())
  return <div className={`task-row flex items-stretch border-b border-amber-100 ${task.parentId ? 'subtask-row' : ''}`}>
    <div className={`w-[270px] shrink-0 border-r border-amber-100 px-4 py-3 ${task.parentId ? 'pl-8' : ''} ${task.completed ? 'opacity-50' : ''}`}>
      <div className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{background: color}}/><b className="truncate text-sm text-amber-950">{task.parentId ? '↳ ' : ''}{task.title}</b></div>
      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-amber-700"><span>{PRIORITY_LABELS[task.priority-1]}</span><span>·</span><span>{fmt(task.start)} – {fmt(task.end)}</span>{project && <span className="rounded px-1.5 py-0.5" style={{background: `${project.color}22`, color: project.color}}>{project.title}</span>}<span>{logged}/{task.totalHours || 0}h</span></div>
      {overdue && <div className="mt-1 text-xs font-bold text-red-500">Em atraso</div>}
      <div className="mt-2 flex flex-wrap gap-1.5"><button onClick={()=>onDone(task)} className="btn-mini bg-emerald-100 text-emerald-700">{task.completed ? 'Reverter' : '✓'}</button><button onClick={()=>onEdit(task)} className="btn-mini bg-blue-100 text-blue-700"><Edit3 size={12}/></button><button onClick={()=>onDelete(task)} className="btn-mini bg-red-100 text-red-700"><Trash2 size={12}/></button>{!task.parentId && <button onClick={()=>onAddSub(task)} className="btn-mini bg-violet-100 text-violet-700">Sub</button>}</div>
    </div>
    <div className="relative flex-1 py-3"><div className="absolute inset-0 flex">{Array.from({length: totalDays}).map((_,i)=><div key={i} className="flex-1 border-r border-amber-100/60" />)}</div><div className={`gantt-bar ${task.parentId ? 'is-subtask' : ''} absolute bottom-3 top-3 flex items-center overflow-hidden rounded-md px-2`} style={{left:`${left}%`, width:`${width}%`, background: `${color}cc`}}><div className="absolute inset-y-0 left-0 bg-white/25" style={{width:`${progress}%`}}/><span className="relative text-xs font-bold text-white drop-shadow">{progress}%</span></div></div>
  </div>
}

function ProjectForm({ value, setValue, onSubmit }) { return <form onSubmit={onSubmit} className="mb-8 rounded-xl border border-slate-300 bg-white/45 p-6"><div className="grid grid-cols-1 gap-4 sm:grid-cols-12"><Field label="Nome do projecto" className="sm:col-span-4"><input required className="input" value={value.title} onChange={e=>setValue({...value,title:e.target.value})}/></Field><Field label="Descrição" className="sm:col-span-5"><input className="input" value={value.description} onChange={e=>setValue({...value,description:e.target.value})}/></Field><Field label="Cor" className="sm:col-span-1"><input type="color" className="h-[50px] w-full rounded-lg" value={value.color} onChange={e=>setValue({...value,color:e.target.value})}/></Field><button className="self-end rounded-lg bg-orange-300 px-4 py-3 font-semibold sm:col-span-2">Criar projecto</button></div></form> }
function ProjectGrid({ projects, tasks, onEdit, onDelete, onView }) { return <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">{projects.map(p=>{ const mine=tasks.filter(t=>t.projectId===p.id && !t.parentId); const done=mine.filter(t=>t.completed).length; return <div key={p.id} className="rounded-xl border border-slate-300 bg-white/50 p-5 shadow-sm"><div className="mb-3 flex items-center gap-3"><span className="h-4 w-4 rounded-full" style={{background:p.color}}/><h3 className="font-bold">{p.title}</h3></div><p className="mb-3 text-sm text-slate-500">{p.description}</p><div className="mb-3 text-xs font-bold text-slate-500">{mine.length} tarefas · {done} concluídas</div><div className="mb-4 h-2 overflow-hidden rounded-full bg-slate-200"><div className="h-full" style={{width:`${mine.length ? Math.round(done/mine.length*100):0}%`, background:p.color}}/></div><div className="flex gap-2"><button onClick={()=>onEdit(p)} className="btn-mini bg-blue-100 text-blue-700"><Edit3 size={12}/>Editar</button><button onClick={()=>onDelete(p)} className="btn-mini bg-red-100 text-red-700"><Trash2 size={12}/>Eliminar</button><button onClick={()=>onView(p)} className="btn-mini ml-auto bg-amber-100 text-amber-700"><Eye size={12}/>Ver</button></div></div>})}</div> }

function HoursForm({ value, setValue, tasks, onSubmit }) { return <form onSubmit={onSubmit} className="mb-8 rounded-xl border border-slate-300 bg-white/45 p-6"><h2 className="font-heading mb-4 text-xl font-bold">Registar Horas</h2><div className="grid grid-cols-1 gap-4 sm:grid-cols-12"><Field label="Tarefa" className="sm:col-span-5"><select required className="input" value={value.taskId} onChange={e=>setValue({...value,taskId:e.target.value})}><option value="">— Seleccionar tarefa —</option>{tasks.map(t=><option key={t.id} value={t.id}>{t.parentId ? '↳ ' : ''}{t.title}</option>)}</select></Field><Field label="Responsável" className="sm:col-span-4"><input required className="input" value={value.person} onChange={e=>setValue({...value,person:e.target.value})}/></Field><Field label="Horas" className="sm:col-span-1"><input type="number" min="0.25" step="0.25" required className="input" value={value.hours} onChange={e=>setValue({...value,hours:e.target.value})}/></Field><button className="self-end rounded-lg bg-orange-300 px-4 py-3 font-semibold sm:col-span-2">Registar</button></div></form> }
function HoursTable({ logs, tasks, loggedHours, onDelete }) { return <div className="overflow-hidden rounded-xl border border-slate-300 bg-white/35"><table className="w-full text-sm"><thead><tr className="border-b"><th className="p-3 text-left">Tarefa</th><th className="p-3 text-left">Responsável</th><th className="p-3 text-left">Horas</th><th className="p-3 text-left">Data</th><th /></tr></thead><tbody>{logs.map(l=>{const t=tasks.find(x=>x.id===l.taskId); return <tr key={l.id} className="border-b"><td className="p-3 font-bold">{t?.title || '(eliminada)'}</td><td className="p-3">{l.person}</td><td className="p-3 font-bold">{l.hours}h</td><td className="p-3">{new Date(l.date).toLocaleString('pt-PT')}</td><td className="p-3 text-right"><button onClick={()=>onDelete(l)} className="btn-mini bg-red-100 text-red-700"><Trash2 size={12}/></button></td></tr>})}</tbody></table>{!logs.length && <div className="py-12 text-center text-sm opacity-60">Nenhuma hora registada.</div>}</div> }

function TaskModal({ task, projects, onClose, onSave }) { const [draft,setDraft]=useState(task); return <Modal title="Editar tarefa" onClose={onClose}><div className="space-y-3"><Field label="Título"><input className="input" value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})}/></Field><Field label="Projecto"><select className="input" value={draft.projectId} onChange={e=>setDraft({...draft,projectId:e.target.value})}><option value="">— Sem projecto —</option>{projects.map(p=><option key={p.id} value={p.id}>{p.title}</option>)}</select></Field><Field label="Início"><input type="date" className="input" value={draft.start} onChange={e=>setDraft({...draft,start:e.target.value})}/></Field><Field label="Fim"><input type="date" className="input" value={draft.end} onChange={e=>setDraft({...draft,end:e.target.value})}/></Field><Field label="Prioridade"><select className="input" value={draft.priority} onChange={e=>setDraft({...draft,priority:e.target.value})}>{[1,2,3,4,5].map(n=><option key={n} value={n}>{n} — {PRIORITY_LABELS[n-1]}</option>)}</select></Field><Field label="Horas totais"><input type="number" className="input" value={draft.totalHours} onChange={e=>setDraft({...draft,totalHours:e.target.value})}/></Field><button onClick={()=>onSave(draft)} className="w-full rounded-lg bg-orange-300 py-3 font-semibold">Validar</button></div></Modal> }
function ProjectModal({ project, onClose, onSave }) { const [draft,setDraft]=useState(project); return <Modal title="Editar projecto" onClose={onClose}><div className="space-y-3"><Field label="Nome"><input className="input" value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})}/></Field><Field label="Descrição"><input className="input" value={draft.description} onChange={e=>setDraft({...draft,description:e.target.value})}/></Field><Field label="Cor"><input type="color" className="h-12 w-full rounded-lg" value={draft.color} onChange={e=>setDraft({...draft,color:e.target.value})}/></Field><button onClick={()=>onSave(draft)} className="w-full rounded-lg bg-orange-300 py-3 font-semibold">Validar</button></div></Modal> }
function Modal({ title, children, onClose }) { return <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"><div className="w-full max-w-md rounded-xl bg-slate-800 p-6 text-white shadow-xl"><div className="mb-4 flex items-center justify-between"><h2 className="font-heading text-xl font-bold">{title}</h2><button onClick={onClose}><X /></button></div>{children}</div></div> }
function FullscreenGantt({ onClose, ...props }) { return <div className="fixed inset-0 z-50 flex flex-col bg-amber-50 p-4"><div className="mb-4 flex items-center justify-between"><h2 className="font-heading text-2xl font-bold text-amber-950">Diagrama de Gantt — Vista Completa</h2><button onClick={onClose} className="text-amber-900"><X size={30}/></button></div><div className="flex-1 overflow-auto"><Gantt {...props}/></div></div> }
