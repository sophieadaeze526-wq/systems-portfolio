/* SignalDesk: synthetic incidents; all data stays in this browser session. */
(() => {
  'use strict';
  const agents=['Alex · Service desk','Morgan · Applications','Riley · Workplace IT'];
  const impact=['One person','Several people','Whole team'];
  const urgency=['Can wait','Work affected','Work blocked'];
  const slas=[[15,60],[30,120],[60,240],[120,480]];
  const transitions={New:['Triaged'],Triaged:['In progress'],'In progress':['Waiting on requester','Resolved'],'Waiting on requester':['In progress'],Resolved:['In progress','Closed'],Closed:[]};
  const priorities=[[4,4,3],[4,3,2],[3,2,1]];
  const priority=(i,u)=>priorities[i]?.[u]??4;
  const seed=()=>[
    {id:'SD-101', title:'Scheduling portal unavailable', detail:'The sample operations team cannot open the scheduling portal.', requester:'Demo operations team', category:'Application', i:2,u:2, owner:'', status:'New',opened:0,response:null,resolved:null,notes:[]},
    {id:'SD-102', title:'Shared printer queue stalled', detail:'Several demo staff cannot print. A spare printer is available.', requester:'Demo reception', category:'Device', i:1,u:1,owner:agents[2],status:'In progress',opened:0,response:8,resolved:null,notes:[{type:'Handoff',text:'Spare printer available. Ask reception for the queue name before investigating.',time:8}]},
    {id:'SD-103', title:'New starter needs access', detail:'A demo starter needs standard access before orientation.', requester:'Demo onboarding',category:'Access',i:0,u:0,owner:agents[0],status:'Waiting on requester',opened:4,response:9,resolved:null,notes:[{type:'Requester update',text:'Waiting for the demo manager to confirm the access request.',time:9}]}
  ];
  const el=(tag,value,cls)=>{
    const n=document.createElement(tag);
    if(value!==undefined)n.textContent=value;
    if(cls)n.className=cls;
    return n;
  };
  const add=(n,...children)=>{n.append(...children);return n;};
  const row=(...children)=>add(el('div',undefined,'row'),...children);
  const group=(...children)=>add(el('div',undefined,'fields'),...children);
  const cap=(label,n)=>add(el('label',undefined,'stack'),el('span',label),n);
  const panel=(title,hint)=>add(el('section',undefined,'panel stack'),el('h3',title),...(hint?[el('p',hint,'muted')]:[]));
  const pill=value=>el('span',value,'pill');
  const button=(value,fn,cls='secondary',disabled=false)=>{
    const n=el('button',value,cls);n.type='button';n.disabled=disabled;n.addEventListener('click',fn);return n;
  };
  const pick=(values,value)=>{
    const n=el('select');
    for(const v of values){const [key,label]=Array.isArray(v)?v:[v,v];const o=el('option',label);o.value=key;n.append(o);}
    if(value!==undefined)n.value=value;
    return n;
  };
  const input=(placeholder,max=0,tag='input')=>{
    const n=el(tag);n.placeholder=placeholder;if(max)n.maxLength=max;return n;
  };
  const minutes=n=>{
    const h=Math.floor(n/60),m=n%60;
    return (h?h+'h ':'')+(m||!h?m+'m':'');
  };
  const stamp=n=>String(9+Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
  const sla=(due,completed,now)=>{
    if(completed!==null)return completed<=due?'Met · '+stamp(completed):'Missed · '+stamp(completed);
    return now>due?'Breached · '+minutes(now-due)+' overdue':'Due '+stamp(due)+' · '+minutes(due-now)+' left';
  };
  const isActive=t=>!['Resolved','Closed'].includes(t.status);
  function desk(root){
    let items=seed(),now=10,serial=104,selected='SD-101',query='',filter='All statuses',shown='Queue',message='Select a ticket to triage or create a new sample ticket.';
    const update=(text)=>{message=text;render();};
    function intake(){
      const p=panel('New ticket','Use fictional details only. Impact and urgency determine the ticket priority.');
      const title=input('Example: Calendar not syncing',90), requester=input('Example: Demo guest services',60),
        detail=input('What happened? Who is affected? Is there a workaround?',500,'textarea'),
        category=pick(['Application','Access','Device','Connectivity','Other']),
        i=pick(impact.map((x,n)=>[String(n),x]),'0'),u=pick(urgency.map((x,n)=>[String(n),x]),'0');
      title.required=true;requester.required=true;detail.required=true;detail.rows=3;
      const form=el('form',undefined,'stack'),submit=el('button','Create ticket','primary'),preview=el('p',undefined,'muted');
      submit.type='submit';preview.setAttribute('aria-live','polite');
      const estimate=()=>{const p=priority(Number(i.value),Number(u.value));preview.textContent='Calculated P'+p+' · First response '+minutes(slas[p-1][0])+' · Resolution '+minutes(slas[p-1][1]);};
      i.addEventListener('change',estimate);u.addEventListener('change',estimate);estimate();
      const failure=el('p','','muted');failure.setAttribute('role','alert');
      form.addEventListener('submit',event=>{
        event.preventDefault();
        const [name,person,summary]=[title.value,requester.value,detail.value].map(s=>s.trim());
        if(!name||!person||!summary){failure.textContent='Enter a title, fictional requester, and issue description.';return;}
        const id='SD-'+serial++;
        items.unshift({id,title:name,detail:summary,requester:person,category:category.value,i:Number(i.value),u:Number(u.value),owner:'',status:'New',opened:now,response:null,resolved:null,notes:[]});
        selected=id;shown='Queue';query='';filter='All statuses';update(id+' created and ready to triage.');
      });
      return add(p,add(form,group(cap('Issue title',title),cap('Fictional requester',requester),cap('Category',category),cap('Impact',i),cap('Urgency',u)),cap('Issue description',detail),preview,failure,submit));
    }
    function queue(){
      const p=panel('Ticket queue','Search by ticket, title, requester, category or owner.');
      const q=input('Search tickets…',100);q.type='search';q.value=query;
      const f=pick(['All statuses',...Object.keys(transitions)],filter), list=el('div',undefined,'stack');
      const draw=()=>{
        list.replaceChildren();
        const qText=query.toLowerCase().trim();
        const matches=items.filter(x=>(filter==='All statuses'||x.status===filter)&&
          [x.id,x.title,x.requester,x.category,x.owner].some(v=>v.toLowerCase().includes(qText)))
          .sort((a,b)=>priority(a.i,a.u)-priority(b.i,b.u)||b.opened-a.opened);
        if(!matches.length){list.append(el('p','No tickets match the current search.','muted'));return;}
        matches.forEach(t=>{
          const b=button(t.id+' · '+t.title,()=>{selected=t.id;update('Opened '+t.id+'.');},selected===t.id?'primary':'secondary');
          b.setAttribute('aria-pressed',String(selected===t.id));
          const item=add(el('article',undefined,'stack'),b,row(pill('P'+priority(t.i,t.u)),pill(t.status),el('small',t.owner||'Unassigned','muted')));
          item.style.borderBlockEnd='1px solid var(--line)';item.style.paddingBottom='.6rem';list.append(item);
        });
      };
      q.addEventListener('input',()=>{query=q.value;draw();});
      f.addEventListener('change',()=>{filter=f.value;draw();});draw();
      return add(p,group(cap('Search',q),cap('Status filter',f)),list);
    }
    function ticket(t){
      if(!t)return panel('Ticket details','Select a ticket from the queue.');
      const p=panel(t.id+' · '+t.title,t.detail);
      const priorityNumber=priority(t.i,t.u), limits=slas[priorityNumber-1];
      const set=(status,note)=>{
        if(!transitions[t.status].includes(status))return update('That transition is not available from '+t.status+'.');
        if(status==='In progress'&&!t.owner)return update('Assign the ticket before starting work.');
        if(status==='Resolved'&&!note)return update('Add a resolution note before resolving the ticket.');
        if(status==='Waiting on requester'&&!note)return update('Add a requester update explaining what is needed.');
        t.status=status;
        if(status==='Resolved'){t.resolved=now;t.notes.unshift({type:'Resolution',text:note,time:now});}
        if(status==='Waiting on requester')t.notes.unshift({type:'Requester update',text:note,time:now});
        if(status==='In progress'){t.resolved=null;if(t.response===null)t.response=now;}
        t.notes.unshift({type:'Status',text:'Moved to '+status+'.',time:now});
        update(t.id+' is now '+status.toLowerCase()+'.');
      };
      add(p,row(pill('P'+priorityNumber),pill(t.status),pill(t.category)),
        el('p',t.requester+' · Opened '+stamp(t.opened)+' · '+impact[t.i]+' / '+urgency[t.u],'muted'),
        add(el('div',undefined,'stack'),el('p','First response: '+sla(t.opened+limits[0],t.response,now)),
          el('p','Resolution: '+sla(t.opened+limits[1],t.resolved,now)),
          el('small','Targets are sample minutes from intake. Waiting does not pause the clock. Starting work counts as the first response in this demo.','muted')));
      if(t.status!=='Closed'){
        const owner=pick([['','Unassigned'],...agents],t.owner),note=input('What was checked, who owns the next step, or what fixed it?',500,'textarea');
        note.rows=3;
        const assignment=()=>{if(!agents.includes(owner.value))return update('Choose an owner before saving the assignment.');
          if(t.owner===owner.value)return update('This ticket already belongs to '+t.owner+'.');
          t.owner=owner.value;t.notes.unshift({type:'Assignment',text:'Assigned to '+t.owner+'.',time:now});update(t.id+' assigned.');};
        add(p,row(cap('Assign to',owner),button('Save assignment',assignment)),cap('Handoff or resolution note',note));
        const controls=row(...transitions[t.status].map(x=>button(x==='In progress'&&t.status==='Resolved'?'Reopen':x,()=>set(x,note.value.trim()),x==='Resolved'?'primary':'secondary')));
        controls.append(button('Save handoff',()=>{
          const val=note.value.trim();if(!val){note.focus();message='Enter a note before saving a handoff.';p.querySelector('[data-notice]').textContent=message;return;}
          t.notes.unshift({type:'Handoff',text:val,time:now});update('Handoff saved for '+t.id+'.');
        }));
        const notice=el('p','','muted');notice.setAttribute('role','status');notice.setAttribute('data-notice','true');
        add(p,controls,notice);
      }
      const history=el('ol');
      t.notes.forEach(n=>history.append(el('li',stamp(n.time)+' · '+n.type+': '+n.text)));
      return add(p,el('h4','Ticket activity'),t.notes.length?history:el('p','No activity yet.','muted'));
    }
    function render(){
      const app=el('div',undefined,'stack'), open=items.filter(isActive);
      const late=open.filter(t=>now>t.opened+slas[priority(t.i,t.u)-1][1]||(t.response===null&&now>t.opened+slas[priority(t.i,t.u)-1][0]));
      const feedback=el('p',message,'muted');feedback.setAttribute('role','status');
      add(app,add(el('header',undefined,'app-head'),el('p','IT SERVICE DESK · INTERACTIVE SIMULATION','eyebrow'),el('h2','SignalDesk'),
        el('p','Own a ticket from intake to handoff. This prototype only uses sample data and resets when you leave the demo.','muted')),
        row(button('Queue',()=>{shown='Queue';render();},shown==='Queue'?'primary':'secondary'),
          button('New ticket',()=>{shown='Intake';render();},shown==='Intake'?'primary':'secondary'),
          button('Reset',()=>{items=seed();now=10;serial=104;selected='SD-101';query='';filter='All statuses';shown='Queue';update('Sample queue reset.');})),
        add(panel('Demo clock','Advance time to see sample response and resolution targets change; no real timer runs.'),row(pill('Simulated time '+stamp(now)),pill(open.length+' active'),pill(late.length+' breached'),
          button('+15 min',()=>{now+=15;update('Simulated clock advanced 15 minutes.');},'secondary',now>=600),
          button('+60 min',()=>{now+=60;update('Simulated clock advanced 60 minutes.');},'secondary',now>=600))),
        feedback,shown==='Intake'?intake():add(el('div',undefined,'grid'),queue(),ticket(items.find(t=>t.id===selected))));
      root.replaceChildren(app);
    }
    render();
  }
  window.desk=desk;
})();
