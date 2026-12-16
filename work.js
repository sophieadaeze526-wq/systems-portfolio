(() => {
  'use strict';
  const staff=['Avery','Jordan','Riley','Morgan'], statuses=['To do','In progress','Done'];
  const initialTasks=[
    {id:'A',title:'Define service plan',owner:'Avery',days:1,deps:[],status:'Done'},
    {id:'B',title:'Confirm staff availability',owner:'Jordan',days:2,deps:['A'],status:'In progress'},
    {id:'C',title:'Write shift briefing',owner:'Riley',days:1,deps:['A'],status:'To do'},
    {id:'D',title:'Build station roster',owner:'Jordan',days:2,deps:['B'],status:'To do'},
    {id:'G',title:'Review coverage and handoffs',owner:'Morgan',days:2,deps:['C','D'],status:'To do'},
    {id:'H',title:'Publish service schedule',owner:'Avery',days:1,deps:['G'],status:'To do'}
  ];
  const reminderOptions=[['0','At event time'],['60','1 hour before'],['1440','1 day before'],['off','No reminder']];
  const dateString=d=>{
    const local=new Date(d.getTime()-d.getTimezoneOffset()*60000);
    return local.toISOString().slice(0,10);
  };
  const fromToday=days=>{const d=new Date();d.setDate(d.getDate()+days);return dateString(d);};
  const seed=()=>({tasks:initialTasks.map(t=>({...t,deps:[...t.deps]})),events:[
    {id:'E1',title:'Service planning huddle',date:fromToday(2),time:'09:30',owner:'Avery',reminder:'1440',ack:false},
    {id:'E2',title:'Weekend staff briefing',date:fromToday(5),time:'15:00',owner:'Morgan',reminder:'60',ack:false}
  ],nextTask:1,nextEvent:3});
  const key='sophia-portfolio-worksphere-v2';
  function schedule(tasks, delayId='', delay=0){
    const lookup=new Map(tasks.map(t=>[t.id,t])), active=new Set(), order=[], early=new Map(), late=new Map();
    const calc=id=>{
      if(early.has(id))return early.get(id);
      if(active.has(id))throw Error('That change creates a dependency cycle. A task cannot depend on itself through another task.');
      const t=lookup.get(id);
      if(!t)throw Error('One of the selected prerequisites no longer exists.');
      active.add(id);
      const start=Math.max(0,...t.deps.map(d=>calc(d).finish));
      const days=t.days+(id===delayId?delay:0), d={start,finish:start+days,days};
      early.set(id,d);order.push(id);active.delete(id);return d;
    };
    for(const t of tasks)calc(t.id);
    const duration=Math.max(0,...[...early.values()].map(t=>t.finish));
    for(const id of [...order].reverse()){
      const children=tasks.filter(t=>t.deps.includes(id));
      const finish=children.length?Math.min(...children.map(t=>late.get(t.id))):duration;
      late.set(id,finish-early.get(id).days);
    }
    const rows=order.map(id=>({...lookup.get(id),...early.get(id),slack:late.get(id)-early.get(id).start}));
    const critical=rows.filter(t=>t.slack===0).map(t=>t.id), criticalSet=new Set(critical);
    const tail=rows.find(t=>t.slack===0&&t.finish===duration), path=[];
    let current=tail;
    while(current){
      path.unshift(current.id);
      const predecessor=current.deps.find(id=>criticalSet.has(id)&&early.get(id).finish===current.start);
      current=predecessor?rows.find(t=>t.id===predecessor):null;
    }
    return {duration,rows,critical,path};
  }
  function restore(){
    try{
      const s=JSON.parse(localStorage.getItem(key));
      if(!s||!Array.isArray(s.tasks)||!Array.isArray(s.events)||s.tasks.length>30||s.events.length>30||
         !Number.isInteger(s.nextTask)||!Number.isInteger(s.nextEvent))return seed();
      const valid=s.tasks.every(t=>t&&typeof t.id==='string'&&typeof t.title==='string'&&staff.includes(t.owner)&&statuses.includes(t.status)&&
        Number.isInteger(t.days)&&t.days>=1&&t.days<=20&&Array.isArray(t.deps)&&t.deps.every(d=>typeof d==='string'))&&
        new Set(s.tasks.map(t=>t.id)).size===s.tasks.length&&s.events.every(e=>e&&typeof e.id==='string'&&typeof e.title==='string'&&
          /^\d{4}-\d{2}-\d{2}$/.test(e.date)&&/^\d{2}:\d{2}$/.test(e.time)&&staff.includes(e.owner)&&
          reminderOptions.some(([v])=>v===e.reminder)&&typeof e.ack==='boolean');
      if(valid){schedule(s.tasks);return s;}
    }catch{}
    return seed();
  }
  const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined&&text!==null)n.textContent=text;if(cls)n.className=cls;return n;};
  const append=(n,...children)=>{n.append(...children);return n;};
  const button=(text,fn,cls='secondary',type='button')=>{const n=node('button',text,cls);n.type=type;if(fn)n.addEventListener('click',fn);return n;};
  const input=(type,value='',required=false)=>{
    const n=node('input');n.type=type;n.value=value;n.required=required;return n;
  };
  const select=(values,selected,label)=>{
    const n=node('select');
    for(const item of values){const [v,txt]=Array.isArray(item)?item:[item,item];const o=node('option',txt);o.value=v;n.append(o);}
    if(selected!==undefined)n.value=selected;
    if(label)n.setAttribute('aria-label',label);
    return n;
  };
  const field=(name,control)=>append(node('label',null,'stack'),node('span',name),control);
  const panel=(title,...children)=>append(node('section',null,'panel stack'),node('h2',title,'ws-heading'),...children);
  const badge=(label,kind)=>node('span',label,'pill'+(kind?' ws-'+kind:''));
  const text=(label)=>node('p',label,'muted');
  const niceDate=(e)=>new Date(e.date+'T'+e.time).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
  const reminderTime=e=>new Date(new Date(e.date+'T'+e.time).getTime()-Number(e.reminder)*60000);

  function mount(root){
    let data=restore(), view='Tasks', editingTask=null, editingEvent=null, filterOwner='', filterStatus='', scenario=null, clockSim=null, confirmReset=false;
    const frame=node('section',null,'stack ws-app'), main=node('div'), nav=node('nav',null,'row ws-tabs'), message=node('p','','ws-message');
    message.setAttribute('role','status');
    nav.setAttribute('aria-label','WorkSphere views');
    const css=node('style');
    css.textContent=`
      .ws-app .ws-heading{font-size:1.3rem;margin:0}.ws-app .ws-current{background:#163953;color:white;border-color:#163953}.ws-app .ws-tabs{gap:.4rem}.ws-app .ws-message:empty{display:none}.ws-app .ws-message{padding:.65rem .8rem;border-radius:8px;background:#e5f3ec;color:#164335;font-weight:650}.ws-app .ws-message[data-error=true]{color:#702c22;background:#fbeceb}.ws-app .ws-task{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(105px,.65fr) minmax(120px,.75fr) auto;align-items:start;gap:.55rem;padding:.6rem 0;border-bottom:1px solid #d6e1e8}.ws-app .ws-task p{margin:.22rem 0;overflow-wrap:anywhere}.ws-app .ws-task label{min-width:0}.ws-app .ws-task select{width:100%}.ws-app .ws-metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:.65rem}.ws-app .ws-metric{background:#edf4f8;border-radius:12px;padding:.7rem .9rem}.ws-app .ws-metric strong{font-size:1.3rem}.ws-app .ws-critical{color:#742b24;background:#fbe4df}.ws-app .ws-blocked{color:#784112;background:#faebd8}.ws-app .ws-done{color:#145143;background:#deeee6}.ws-app .ws-prev{color:#345469;background:#eaf0f5}.ws-app fieldset{border:1px solid #abc6cb;border-radius:9px;padding:.65rem;min-width:0}.ws-app .ws-deps{display:flex;align-items:flex-start;gap:.4rem;font-weight:500}.ws-app .ws-deps input{margin-top:.35rem;flex:none}.ws-app .ws-deps span{overflow-wrap:anywhere}.ws-app .ws-wide{grid-column:1/-1}.ws-app .ws-split{display:grid;grid-template-columns:minmax(0,1.7fr) minmax(0,1fr);gap:1rem}.ws-app .ws-event{display:grid;gap:.35rem;min-width:0;overflow-wrap:anywhere;padding:.65rem 0;border-bottom:1px solid #d6e1e8}.ws-app .ws-axis,.ws-app .ws-trow{display:grid;grid-template-columns:12rem minmax(19rem,1fr) 4.4rem;gap:.55rem;align-items:center}.ws-app .ws-trow{padding:.32rem 0}.ws-app .ws-track{position:relative;height:29px;border-radius:5px;overflow:hidden;background:repeating-linear-gradient(90deg,#eef3f6,#eef3f6 calc(var(--day) - 1px),#d4e0e9 calc(var(--day) - 1px),#d4e0e9 var(--day))}.ws-app .ws-bar{display:block;position:absolute;top:4px;height:21px;border-radius:4px;background:#426c89;min-width:3px}.ws-app .ws-bar.is-critical{background:#a34132}.ws-app .ws-tiny{font-size:.82rem}.ws-app .ws-scroll{overflow:auto}.ws-app .ws-chart{min-width:39rem}.ws-app summary{cursor:pointer;font-weight:700}@media(max-width:675px){.ws-app .ws-split{grid-template-columns:1fr}.ws-app .ws-task{grid-template-columns:1fr 1fr}.ws-app .ws-task-title{grid-column:1/-1}}
    `;
    const heading=append(node('div'),node('p','Restaurant operations prototype','eyebrow'),node('h1','WorkSphere','demo-title'),text('Coordinate staff, tasks and reminders as a restaurant prepares to open for service.'));
    const header=append(node('div',null,'app-head'),heading);
    const reset=button('Reset demo',()=>{confirmReset=true;render();focus('Cancel reset');});header.append(reset);
    const resetBox=node('div');
    append(frame,css,header,resetBox,nav,message,main,text('Browser prototype of a desktop workflow. Fictional records only. Nothing is sent outside this demo; payroll, external integrations and cloud storage are out of scope.'));
    root.replaceChildren(frame);
    const save=()=>{try{localStorage.setItem(key,JSON.stringify(data));}catch{}};
    const say=(s,error=false)=>{message.textContent=s;message.dataset.error=String(error);};
    function focus(label){[...frame.querySelectorAll('button,input,select,h2')].find(e=>e.getAttribute('aria-label')===label||e.textContent===label)?.focus();}
    function prerequisites(t){return t.deps.filter(id=>data.tasks.find(x=>x.id===id)?.status!=='Done');}
    function displayTask(id){const t=data.tasks.find(x=>x.id===id);return t?t.id+' · '+t.title:id;}
    function metric(title,value,description){return append(node('div',null,'ws-metric'),node('p',title,'eyebrow'),node('strong',value),text(description));}
    function render(){
      nav.replaceChildren();
      for(const tab of ['Tasks','Timeline','Events','Reminders']){
        const b=button(tab,()=>{view=tab;editingTask=null;editingEvent=null;say('');render();focus(tab);},'secondary'+(tab===view?' ws-current':''));
        if(tab===view)b.setAttribute('aria-current','page');nav.append(b);
      }
      resetBox.replaceChildren();
      if(confirmReset)resetBox.append(append(node('div',null,'notice row'),node('p','Restore sample records and remove your demo changes?'),button('Cancel reset',()=>{confirmReset=false;render();focus('Reset demo');}),button('Restore sample records',()=>{
        data=seed();scenario=null;clockSim=null;editingTask=null;editingEvent=null;filterOwner='';filterStatus='';confirmReset=false;save();render();say('Sample records restored.');focus('Reset demo');
      },'primary')));
      if(view==='Tasks')renderTasks();
      if(view==='Timeline')renderTimeline();
      if(view==='Events')renderEvents();
      if(view==='Reminders')renderReminders();
    }
    function updateTasks(next){
      try{schedule(next);}catch(e){say(e.message,true);return false;}
      const byId=new Map(next.map(t=>[t.id,t]));
      for(const t of next){
        if(t.status!=='To do'&&t.deps.some(id=>byId.get(id)?.status!=='Done')){
          say('Move “'+t.title+'” back to To do before reopening or adding unfinished prerequisites.',true);
          return false;
        }
      }
      data.tasks=next;save();return true;
    }
    function renderTasks(){
      const plan=schedule(data.tasks);
      const done=data.tasks.filter(t=>t.status==='Done').length, blocked=data.tasks.filter(t=>t.status!=='Done'&&prerequisites(t).length).length;
      const metrics=append(node('div',null,'ws-metrics'),metric('Tasks completed',done+' / '+data.tasks.length,'Current work status'),metric('Blocked',blocked,'Waiting for another task'),metric('Planned finish',plan.duration+' days','From the first day of work'));
      const area=panel('Task board',text('Change the owner or status in place. Use Edit to adjust duration or prerequisites.'));
      const fo=select([['','All owners'],...staff],filterOwner,'Filter tasks by owner'),fs=select([['','All statuses'],...statuses,['blocked','Blocked']],filterStatus,'Filter tasks by status');
      fo.addEventListener('change',()=>{filterOwner=fo.value;renderTasks();focus('Filter tasks by owner');});
      fs.addEventListener('change',()=>{filterStatus=fs.value;renderTasks();focus('Filter tasks by status');});
      area.append(append(node('div',null,'row'),fo,fs,button('New task',()=>{editingTask='new';say('');renderTasks();focus('Task name');},'primary')));
      const list=node('div');
      for(const t of data.tasks.filter(t=>(!filterOwner||filterOwner===t.owner)&&(!filterStatus||filterStatus===t.status||(filterStatus==='blocked'&&prerequisites(t).length)))){
        const waiting=prerequisites(t), critical=plan.critical.includes(t.id);
        const owner=select(staff,t.owner,'Owner for '+t.title),state=select(statuses,t.status,'Status for '+t.title);
        state.disabled=waiting.length>0;
        owner.addEventListener('change',()=>{const v=owner.value;if(updateTasks(data.tasks.map(x=>x.id===t.id?{...x,owner:v}:x))){renderTasks();say(t.title+' assigned to '+v+'.');focus('Owner for '+t.title);}});
        state.addEventListener('change',()=>{const v=state.value;if(updateTasks(data.tasks.map(x=>x.id===t.id?{...x,status:v}:x))){renderTasks();say(t.title+' updated to '+v.toLowerCase()+'.');focus('Status for '+t.title);}else state.value=t.status;});
        const titleBlock=append(node('div',null,'ws-task-title'),node('strong',t.id+' · '+t.title),text(t.days+(t.days===1?' day':' days')+' · '+(t.deps.length?'After '+t.deps.join(', '):'No prerequisites')));
        const labels=node('div',null,'row');
        if(waiting.length)labels.append(badge('Blocked by '+waiting.join(', '),'blocked'));
        if(critical)labels.append(badge('Critical','critical'));
        if(t.status==='Done')labels.append(badge('Complete','done'));
        titleBlock.append(labels);
        const edit=button('Edit',()=>{editingTask=t.id;say('');renderTasks();focus('Task name');});edit.setAttribute('aria-label','Edit '+t.title);
        list.append(append(node('div',null,'ws-task'),titleBlock,field('Owner',owner),field('Status',state),edit));
      }
      if(!list.childElementCount)list.append(text('No tasks match these filters.'));
      area.append(list);
      if(editingTask)area.insertBefore(taskEditor(),list);
      const workload=panel('Team workload',text('Open items include blocked work. Planned effort combines all open task durations.'));
      for(const owner of staff){
        const mine=data.tasks.filter(t=>t.owner===owner&&t.status!=='Done'), load=mine.reduce((a,t)=>a+t.days,0), wait=mine.filter(t=>prerequisites(t).length).length;
        workload.append(append(node('div',null,'ws-event'),node('strong',owner),append(node('div',null,'row'),badge(mine.length+' open'),badge(load+' planned days'),...(wait?[badge(wait+' blocked','blocked')]:[]))));
      }
      main.replaceChildren(metrics,append(node('div',null,'ws-split'),area,workload)); main.className='stack';
    }
    function taskEditor(){
      const editing=data.tasks.find(t=>t.id===editingTask), form=node('form',null,'fields'), name=input('text',editing?.title||'',true);
      name.maxLength=65;name.setAttribute('aria-label','Task name');
      const days=input('number',String(editing?.days||1),true);days.min=1;days.max=20;
      const owner=select(staff,editing?.owner||staff[0]), status=select(statuses,editing?.status||statuses[0]);
      const box=append(node('fieldset',null,'ws-wide stack'),node('legend','Prerequisites'),text('Select any tasks that must finish before this task can start.'));
      const all=[];
      for(const t of data.tasks.filter(t=>t.id!==editing?.id)){
        const c=input('checkbox');c.checked=editing?.deps.includes(t.id)||false;all.push([t.id,c]);
        box.append(append(node('label',null,'ws-deps'),c,node('span',displayTask(t.id))));
      }
      const cancel=button('Cancel task edit',()=>{editingTask=null;say('');renderTasks();focus('New task');});
      const actions=append(node('div',null,'row ws-wide'),button(editing?'Save task':'Create task',null,'primary','submit'),cancel);
      if(editing&&!data.tasks.some(t=>t.deps.includes(editing.id))){
        const del=button('Remove task',()=>{
          if(updateTasks(data.tasks.filter(t=>t.id!==editing.id))){editingTask=null;if(scenario?.id===editing.id)scenario=null;renderTasks();say('Task removed from this demo.');focus('New task');}
        });actions.append(del);
      }else if(editing)actions.append(text('Remove this task from other prerequisites before deleting it.'));
      append(form,field('Task name',name),field('Estimated days',days),field('Assign to',owner),field('Status',status),box,actions);
      form.addEventListener('submit',e=>{
        e.preventDefault();if(!form.reportValidity()||!name.value.trim())return;
        if(!editing&&data.tasks.length>=30){say('The demo supports up to 30 tasks.',true);return;}
        if(!Number.isInteger(+days.value)||+days.value<1||+days.value>20){say('Use a whole number from 1 to 20 for the task duration.',true);return;}
        const t={id:editing?.id||'T'+data.nextTask,title:name.value.trim(),days:+days.value,owner:owner.value,status:status.value,deps:all.filter(([,c])=>c.checked).map(([id])=>id)};
        const next=editing?data.tasks.map(x=>x.id===t.id?t:x):[...data.tasks,t];
        if(updateTasks(next)){if(!editing){data.nextTask++;save();}editingTask=null;renderTasks();say(t.title+' saved.');focus('Edit '+t.title);}
      });
      return append(node('section',null,'notice stack'),node('h3',editing?'Edit '+displayTask(editing.id):'Create a task'),form);
    }
    function exportHandoff(base, projected){
      const plan=projected||base;
      const titleFor=id=>data.tasks.find(t=>t.id===id)?.title||id;
      const route=ids=>ids.map(titleFor).join(' → ')||'No tasks';
      const changed=projected?plan.rows.filter(r=>r.finish!==base.rows.find(t=>t.id===r.id)?.finish):[];
      const events=[...data.events].sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
      const lines=['WORKSPHERE | SERVICE OPENING HANDOFF','Fictional training scenario. This is not an approved schedule.','',
        'BASELINE: '+base.duration+' planned days','Baseline critical path: '+route(base.path)];
      if(projected){
        lines.push('SCENARIO: '+titleFor(scenario.id)+' takes '+scenario.days+' extra days',
          'Projected finish: '+plan.duration+' planned days (+'+(plan.duration-base.duration)+')',
          'Projected critical path: '+route(plan.path),
          'Changed finishes: '+(changed.map(r=>r.title+' (day '+base.rows.find(t=>t.id===r.id).finish+' → '+r.finish+')').join('; ')||'None'));
        lines.push('Decision: Confirm the revised input and notify affected owners before changing the baseline.');
      }
      lines.push('','OWNER HANDOFFS');
      for(const t of plan.rows){
        const pending=prerequisites(t);
        lines.push(t.owner+' | '+t.title+' | '+t.status+' | Days '+t.start+'–'+t.finish+(pending.length?' | Waits for: '+pending.map(titleFor).join(', '):'')+(t.slack===0?' | Critical':''));
      }
      lines.push('','CALENDAR');
      for(const e of events)lines.push(e.date+' '+e.time+' | '+e.owner+' | '+e.title+' | '+(reminderOptions.find(([r])=>r===e.reminder)?.[1]||'No reminder'));
      const url=URL.createObjectURL(new Blob([lines.join('\n')+'\n'],{type:'text/plain;charset=utf-8'}));
      const a=node('a');a.href=url;a.download='worksphere-service-opening-handoff.txt';root.append(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),1000);say('Handoff downloaded. Your plan is unchanged.');
    }
    function renderTimeline(){
      const base=schedule(data.tasks), projected=scenario?schedule(data.tasks,scenario.id,scenario.days):null;
      const visible=projected||base;
      const details=panel('Schedule and critical path',text('Red bars are critical: they have zero slack, so delaying one can push back the finish. The timeline starts on day 0.'));
      const parts=append(node('div',null,'row'),badge(base.duration+' days baseline'),badge('Baseline path: '+(base.path.join(' → ')||'No tasks'),'critical'));
      if(projected){
        const delta=projected.duration-base.duration, gained=projected.critical.filter(id=>!base.critical.includes(id)), lost=base.critical.filter(id=>!projected.critical.includes(id));
        parts.append(badge(delta?'Projected finish: '+projected.duration+' days (+'+delta+')':'Projected finish unchanged'));
        details.append(parts,append(node('div',null,'notice stack'),node('strong','Simulated path: '+(projected.path.join(' → ')||'No tasks')),text((gained.length?'Became critical: '+gained.join(', ')+'. ':'No newly critical tasks. ')+(lost.length?'Now has slack: '+lost.join(', ')+'.':'No tasks left the critical set.'))));
      }else details.append(parts);
      const chart=node('div',null,'ws-chart');
      const axis=append(node('div',null,'ws-axis ws-tiny'),node('strong','Task'),append(node('div',null,'row'),node('span','Day 0'),node('span','→ Day '+visible.duration)),node('strong','Slack'));
      chart.append(axis);
      for(const t of visible.rows){
        const track=node('div',null,'ws-track'),bar=node('span',null,'ws-bar'+(!t.slack?' is-critical':''));
        track.style.setProperty('--day',(100/Math.max(1,visible.duration))+'%');
        bar.style.left=100*t.start/Math.max(1,visible.duration)+'%';bar.style.width=100*t.days/Math.max(1,visible.duration)+'%';
        track.setAttribute('role','img');
        track.setAttribute('aria-label',t.id+' starts day '+t.start+' · finishes day '+t.finish+(!t.slack?' · critical':''));
        track.append(bar);
        chart.append(append(node('div',null,'ws-trow'),append(node('div'),node('strong',t.id+' · '+t.title),node('p','Day '+t.start+'–'+t.finish,'muted ws-tiny')),track,node('span',t.slack+' d')));
      }
      if(!visible.rows.length)chart.append(text('Add a task to build a timeline.'));
      details.append(append(node('div',null,'ws-scroll'),chart));
      const table=node('table'), h=node('tr');
      for(const k of ['Task','Prerequisites','Start','Finish','Slack']){const th=node('th',k);th.scope='col';h.append(th);}
      table.append(append(node('thead'),h));
      const body=node('tbody');
      for(const t of visible.rows)body.append(append(node('tr'),node('td',t.id+' · '+t.title),node('td',t.deps.join(', ')||'None'),node('td',t.start),node('td',t.finish),node('td',t.slack)));
      table.append(body);
      details.append(append(node('details'),node('summary','View timeline as a table'),append(node('div',null,'ws-scroll'),table)));
      const sim=panel('What-if simulator',text('Compare a supplier delay with the original opening plan without changing the task board.'));
      const caseCard=append(node('div',null,'notice stack'),node('h3','Opening-week scenario: supplier delivery slips'),
        text('The supplier cannot confirm final menu items and allergen notes on time. The shift briefing needs those details before the team can review coverage and publish the opening schedule.'));
      const preset=button('Simulate supplier delay',()=>{
        scenario={id:'C',days:5};renderTimeline();say('Supplier delay scenario calculated. Your baseline plan is unchanged.');focus('Simulate supplier delay');
      },'primary');
      preset.disabled=!data.tasks.some(t=>t.id==='C');
      caseCard.append(append(node('div',null,'row'),preset,button('Download handoff',()=>exportHandoff(base,projected))));
      sim.append(caseCard);
      if(projected){
        const shifted=projected.rows.filter(r=>r.finish!==base.rows.find(t=>t.id===r.id)?.finish);
        if(shifted.length){
          const handoff=panel('Affected handoffs',text('Confirm the new input date and notify these owners before changing the baseline.'));
          for(const t of shifted){
            const orig=base.rows.find(x=>x.id===t.id);
            handoff.append(append(node('div',null,'ws-event'),node('strong',t.title),text(t.owner+' · Finish moves from day '+orig.finish+' to '+t.finish+'.')));
          }
          details.append(handoff);
        }
      }
      const picker=select(data.tasks.map(t=>[t.id,displayTask(t.id)]),scenario?.id||(data.tasks.some(t=>t.id==='C')?'C':undefined),'Task to delay');
      const range=input('number',String(scenario?.days??5),true);range.min=1;range.max=30;
      const form=append(node('form',null,'fields'),field('Task to delay',picker),field('Extra days',range));
      const run=button('Simulate delay',null,'primary','submit');run.disabled=!data.tasks.length;
      form.append(append(node('div',null,'row ws-wide'),run,button('Clear scenario',()=>{scenario=null;renderTimeline();say('Showing the baseline plan.');focus('Simulate delay');})));
      form.addEventListener('submit',e=>{
        e.preventDefault();if(!form.reportValidity()||!picker.value||!Number.isInteger(+range.value))return;
        scenario={id:picker.value,days:+range.value};renderTimeline();say('Scenario calculated. Your baseline plan is unchanged.');focus('Simulate delay');
      });
      sim.append(form);main.replaceChildren(sim,details);main.className='stack';
    }
    function renderEvents(){
      const viewEvents=panel('Operations calendar',text('Schedule a huddle or briefing, assign a lead, and choose when its simulated reminder is due.'));
      viewEvents.append(button('New event',()=>{editingEvent='new';say('');renderEvents();focus('Event name');},'primary'));
      if(editingEvent)viewEvents.append(eventEditor());
      for(const event of [...data.events].sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time))){
        const reminder=reminderOptions.find(([r])=>r===event.reminder)?.[1];
        const actions=append(node('div',null,'row'),badge(reminder));
        const edit=button('Edit event',()=>{editingEvent=event.id;say('');renderEvents();focus('Event name');});edit.setAttribute('aria-label','Edit event '+event.title);actions.append(edit);
        viewEvents.append(append(node('div',null,'ws-event'),node('strong',event.title),text(niceDate(event)+' · Lead: '+event.owner),actions));
      }
      if(!data.events.length)viewEvents.append(text('No events scheduled.'));
      main.replaceChildren(viewEvents);main.className='stack';
    }
    function eventEditor(){
      const event=data.events.find(e=>e.id===editingEvent), form=node('form',null,'fields');
      const name=input('text',event?.title||'',true);name.maxLength=65;name.setAttribute('aria-label','Event name');
      const date=input('date',event?.date||fromToday(1),true),time=input('time',event?.time||'09:00',true);
      const owner=select(staff,event?.owner||staff[0]), reminder=select(reminderOptions,event?.reminder||'1440');
      const cancel=button('Cancel event edit',()=>{editingEvent=null;say('');renderEvents();focus('New event');});
      const actions=append(node('div',null,'ws-wide row'),button(event?'Save event':'Create event',null,'primary','submit'),cancel);
      if(event)actions.append(button('Remove event',()=>{data.events=data.events.filter(e=>e.id!==event.id);editingEvent=null;save();renderEvents();say('Event removed.');focus('New event');}));
      append(form,field('Event name',name),field('Date',date),field('Start time',time),field('Event lead',owner),field('Reminder timing',reminder),actions);
      form.addEventListener('submit',e=>{
        e.preventDefault();if(!form.reportValidity()||!name.value.trim())return;
        if(!event&&data.events.length>=30){say('The demo supports up to 30 events.',true);return;}
        const record={id:event?.id||'E'+data.nextEvent,title:name.value.trim(),date:date.value,time:time.value,owner:owner.value,reminder:reminder.value,ack:false};
        if(event)data.events=data.events.map(e=>e.id===event.id?record:e);else{data.events.push(record);data.nextEvent++;}
        editingEvent=null;save();renderEvents();say(record.title+' saved.');focus('Edit event '+record.title);
      });
      return append(node('section',null,'notice stack'),node('h3',event?'Edit event':'Create an event'),form);
    }
    function renderReminders(){
      const now=clockSim||new Date(), settings=panel('Reminder centre',text('Simulate a future time to see which reminders become due. Acknowledgements are recorded only in this browser.'));
      settings.append(text((clockSim?'Simulated clock: ':'Using your current local time: ')+now.toLocaleString()));
      const date=input('date',dateString(now),true), time=input('time',now.toTimeString().slice(0,5),true);
      const form=append(node('form',null,'fields'),field('Simulated date',date),field('Simulated time',time));
      const quick=button('Jump to next reminder',()=>{
        const next=[...data.events].filter(e=>e.reminder!=='off'&&!e.ack&&reminderTime(e)>now).map(reminderTime).sort((a,b)=>a-b)[0];
        if(!next){say('There are no later pending reminders.');return;}clockSim=next;renderReminders();say('Clock advanced to the next reminder.');focus('Jump to next reminder');
      });
      form.append(append(node('div',null,'row ws-wide'),button('Simulate time',null,'primary','submit'),quick,button('Use current time',()=>{clockSim=null;renderReminders();say('Using your current local time.');focus('Use current time');})));
      form.addEventListener('submit',e=>{e.preventDefault();if(!form.reportValidity())return;clockSim=new Date(date.value+'T'+time.value);renderReminders();say('Simulated clock updated.');focus('Simulate time');});
      settings.append(form);
      const log=panel('Reminder queue');const list=data.events.filter(e=>e.reminder!=='off').sort((a,b)=>reminderTime(a)-reminderTime(b));
      for(const event of list){
        const due=reminderTime(event), isDue=due<=now, label=event.ack?'Acknowledged':isDue?'Due now':'Scheduled';
        const action=button(event.ack?'Restore reminder':'Acknowledge',()=>{event.ack=!event.ack;save();renderReminders();say(event.ack?'Reminder acknowledged.':'Reminder restored.');});
        action.setAttribute('aria-label',(event.ack?'Restore reminder for ':'Acknowledge ')+event.title);
        action.disabled=!event.ack&&!isDue;
        log.append(append(node('div',null,'ws-event'),node('strong',event.title),text('Due '+due.toLocaleString()+' · Lead: '+event.owner),append(node('div',null,'row'),badge(label,event.ack?'done':isDue?'blocked':'prev'),action)));
      }
      if(!list.length)log.append(text('Create an event with a reminder to populate the queue.'));
      main.replaceChildren(settings,log);main.className='stack';
    }
    render();
  }
  window.work=mount;
})();
