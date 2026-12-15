(() => {
  'use strict';
  window.smart = function smart(root) {
    const dates = ['2027-06-14','2027-06-15','2027-06-16','2027-06-17','2027-06-18','2027-06-19','2027-06-20'];
    const people = { maya: 'Maya Chen', jordan: 'Jordan Reed', sam: 'Sam Park' };
    const seed = [
      ['S1', 0, '09:00', '13:00', 'maya'], ['S2', 1, '12:00', '16:00', 'jordan'],
      ['S3', 2, '10:00', '14:00', 'maya'], ['S4', 2, '13:00', '17:00', 'sam'],
      ['S5', 3, '09:00', '13:00', 'sam'], ['S6', 4, '13:00', '17:00', 'jordan'],
      ['S7', 5, '10:00', '14:00', 'maya']
    ];
    const day = iso => new Intl.DateTimeFormat('en-CA',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'}).format(new Date(iso+'T12:00:00Z'));
    const dayShift = s => day(s.date)+' · '+s.start+'–'+s.end;
    const labelFor = owner => people[owner] || 'Open for coverage';
    const minutes = hhmm => Number(hhmm.slice(0,2))*60+Number(hhmm.slice(3));
    const record = (actor, message) => log.unshift({actor,message});
    const nameOf = r => r.type==='time off' ? 'Time off' : 'Shift swap';
    const isActive = r => r.status==='Pending' || r.status==='Awaiting coworker';
    const updated = (s, ref) => !s || s.date!==ref.date || s.start!==ref.start || s.end!==ref.end || s.owner!==ref.owner;
    const overlap = (a,b) => a.date === b.date && a.start < b.end && b.start < a.end;
    let shifts, availability, requests, role, person, feedback, sequence, shiftSeq, log, editing, view, guided;
    function init() {
      shifts=seed.map(([id,d,start,end,owner])=>({id,date:dates[d],start,end,owner}));
      availability={maya:{},jordan:{},sam:{}};
      requests=[]; role='employee'; person='maya'; feedback=''; sequence=1; shiftSeq=8;
      log=[]; editing=null; view=''; guided=false;
    }
    init();

    function h(tag, attrs = {}, ...kids) {
      const node = document.createElement(tag);
      for (const [k,v] of Object.entries(attrs)) {
        if (k.startsWith('on')) node.addEventListener(k.slice(2),v);
        else if (v !== false && v != null) node.setAttribute(k,v === true ? '' : v);
      }
      for (const k of kids.flat(Infinity)) if (k != null) node.append(k);
      return node;
    }
    const heading = (name, text) => h('section',{class:'panel'},h('h3',{},name),h('p',{class:'muted'},text));
    const btn = (text, callback, cls='secondary', attrs={}) => h('button',{type:'button',class:cls,onclick:callback,...attrs},text);
    const field = (label, input) => h('label',{},h('span',{},label),input);
    const pill = text => h('span',{class:'pill'},text);
    const select = (options,val,attrs={}) => {
      const node = h('select',attrs,options.map(([k,v])=>h('option',{value:k},v)));
      if (val != null) node.value=val;
      return node;
    };
    const datesField = () => select(dates.map(x=>[x,day(x)]));
    const form = (submit,fields) => h('form',{class:'stack',onsubmit:e=>{e.preventDefault();submit();}},...fields);
    const submit = text => h('button',{type:'submit',class:'primary'},text);
    function announce(message, focusId) {
      feedback=message; render();
      const target=focusId && root.querySelector('#'+focusId);
      (target || root.querySelector('#smart-feedback')).focus();
    }

    function approvedOff(owner,date) {
      return requests.some(r=>r.type==='time off' && r.owner===owner && r.date===date && r.status==='Approved');
    }
    function checkShift(person, s, oldIds) {
      if (approvedOff(person,s.date)) return people[person]+' has approved time off on '+day(s.date)+'.';
      const entry=availability[person][s.date];
      if (entry && (entry.unavailable || entry.start > s.start || entry.end < s.end)) return people[person]+' is not available for the full shift on '+day(s.date)+'.';
      if (shifts.some(t=>t.owner===person && !oldIds.includes(t.id) && overlap(t,s))) return people[person]+' has an overlapping shift.';
      return '';
    }
    function assess(r) {
      if (r.type==='time off') {
        const covered = shifts.filter(s=>s.owner===r.owner && s.date===r.date);
        return covered.length ? 'The assigned shift will become open for coverage if approved.' : '';
      }
      const one=shifts.find(s=>s.id===r.one), two=shifts.find(s=>s.id===r.two);
      if (updated(one,r.originalOne) || updated(two,r.originalTwo)) return 'The roster changed after this request was sent. Ask the employee to start a new swap.';
      return checkShift(r.owner,two,[one.id,two.id]) || checkShift(r.other,one,[one.id,two.id]);
    }
    function request(payload) {
      const swap=payload.type==='shift swap';
      const status=swap?'Awaiting coworker':'Pending';
      const r={...payload,id:sequence++,status};
      requests.push(r);
      record(people[r.owner],nameOf(r)+' request #'+r.id+' created');
      announce(swap?'Swap sent to '+people[r.other]+' for consent. Use the employee selector to switch to them.':'Request sent to the manager. No schedule changes yet.');
    }
    function review(r,approve,note) {
      if (r.status!=='Pending') return;
      if (approve) {
        const conflict=assess(r);
        if (r.type==='shift swap' && conflict) {
          announce('Cannot approve: '+conflict,'smart-approve-'+r.id);
          return;
        }
        if (r.type==='time off') shifts.forEach(s=>{if(s.owner===r.owner && s.date===r.date)s.owner=null;});
        else {
          shifts.find(s=>s.id===r.one).owner=r.other;
          shifts.find(s=>s.id===r.two).owner=r.owner;
        }
      }
      r.status=approve?'Approved':'Denied'; r.note=note.trim();
      record('Manager',r.status+' '+nameOf(r).toLowerCase()+' request #'+r.id);
      announce(r.status+' request #'+r.id+'. '+(approve ? 'The schedule reflects the decision.' : 'The schedule did not change.'));
    }

    function shiftEditor() {
      const current=shifts.find(s=>s.id===editing), panel=heading(current?'Edit shift '+current.id:'Add a shift','Assign an employee or leave the shift open for coverage.');
      const date=select(dates.map(x=>[x,day(x)]),current?.date);
      const assignee=select([['','Open for coverage'],...Object.entries(people)],current?.owner || '');
      const start=h('input',{type:'time',value:current?.start || '09:00',required:true});
      const end=h('input',{type:'time',value:current?.end || '13:00',required:true});
      const save=()=>{
        start.setCustomValidity(''); assignee.setCustomValidity('');
        if(start.value>=end.value){start.setCustomValidity('Start time must come before end time.');start.reportValidity();return;}
        const next={id:current?.id || 'S'+shiftSeq,date:date.value,start:start.value,end:end.value,owner:assignee.value || null};
        const conflict=next.owner && checkShift(next.owner,next,[next.id]);
        if(conflict){assignee.setCustomValidity(conflict);assignee.reportValidity();error.textContent=conflict;return;}
        if (current) Object.assign(current,next);
        else {shifts.push(next);shiftSeq++;}
        record('Manager',(current?'Edited':'Added')+' '+next.id+' · '+dayShift(next)+' · '+labelFor(next.owner));
        editing=null;
        announce('Saved '+next.id+'. '+labelFor(next.owner)+'.');
      };
      const error=h('p',{role:'alert',class:'muted'});
      [date,start,end,assignee].forEach(n=>n.addEventListener('input',()=>{start.setCustomValidity('');assignee.setCustomValidity('');error.textContent='';}));
      panel.append(form(save,[h('div',{class:'fields'},field('Roster day',date),field('Shift starts',start),field('Shift ends',end),field('Assign to',assignee)),error, h('div',{class:'row'},submit(current?'Save shift':'Add shift'),current?btn('Cancel edit',()=>{editing=null;announce('Edit canceled.');}):null)]));
      if(current){
        const confirm=h('div',{class:'row'});
        confirm.append(btn('Remove shift',()=>confirm.replaceChildren(
          h('span',{},'Remove this shift from the sample roster?'),
          btn('Yes, remove shift',()=>{
            shifts=shifts.filter(s=>s.id!==current.id);
            record('Manager','Removed '+current.id+' · '+dayShift(current));
            editing=null;announce('Removed shift '+current.id+'.');
          }),
          btn('Keep shift',()=>{announce('Shift kept.');})
        )));
        panel.append(confirm);
      }
      return panel;
    }
    function schedule() {
      const panel=heading('Weekly roster','June 14–20, 2027 · Toronto time');
      const open=shifts.filter(s=>!s.owner).length;
      const coverageFilter=select([['','All shifts'],['open','Open coverage only'],...Object.entries(people)],view,{id:'smart-roster-filter',onchange:e=>{view=e.target.value;announce('Showing '+e.target.selectedOptions[0].textContent.toLowerCase()+'.','smart-roster-filter');}});
      panel.append(h('div',{class:'row'},pill(shifts.length+' shifts'),pill(open+' open'),...Object.entries(people).map(([key,name])=>pill(name.split(' ')[0]+' · '+(shifts.filter(s=>s.owner===key).reduce((n,s)=>n+minutes(s.end)-minutes(s.start),0)/60)+' hr'))),field('Filter weekly roster',coverageFilter));
      const table=h('table',{class:'smart-roster-table'},h('thead',{},h('tr',{},...['Day','Time','Coverage',...(role==='manager'?['Edit']:[])].map(x=>h('th',{scope:'col'},x)))));
      const tbody=h('tbody');
      for(const date of dates) {
        const dayRows=shifts.filter(s=>s.date===date && (!view || (view==='open'?!s.owner:s.owner===view))).sort((a,b)=>a.start.localeCompare(b.start));
        if(!dayRows.length && view) continue;
        if(!dayRows.length)tbody.append(h('tr',{},h('th',{scope:'row'},day(date)),h('td',{colspan:role==='manager'?3:2,class:'muted'},'No shifts')));
        for(const s of dayRows){
          const conflict=s.owner && checkShift(s.owner,s,[s.id]);
          tbody.append(h('tr',{},h('th',{scope:'row'},day(date)),h('td',{},s.start+'–'+s.end),h('td',{},labelFor(s.owner)+(s.owner===person && role==='employee'?' (you)':''),conflict?h('small',{class:'muted'},' · Availability conflict'):null),
            role==='manager'?h('td',{},btn(s.owner?'Edit':'Assign',()=>{editing=s.id;announce('Editing '+s.id+' · '+dayShift(s)+'.');root.querySelector('#smart-roster-editor')?.scrollIntoView({block:'nearest'});},'secondary',{'aria-label':(s.owner?'Edit ':'Assign ')+s.id})):null));
        }
      }
      table.append(tbody);panel.append(h('div',{style:'overflow-x:auto'},table));
      if(!tbody.children.length)panel.append(h('p',{class:'muted'},'No shifts match this filter.'));
      if (role==='manager') panel.append(h('div',{class:'row'},btn('Download roster handoff CSV',()=>{
        const ordered=[...shifts].sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start));
        window.portfolioCsv('smartshyft-roster.csv', [['Shift','Date','Start','End','Assigned employee','Coverage state'],...ordered.map(x=>[x.id,x.date,x.start,x.end,x.owner?labelFor(x.owner):'',!x.owner?'Open':checkShift(x.owner,x,[x.id])?'Needs review':'Covered'])]);
      })));

      return panel;
    }
    function history() {
      const panel=heading('Activity history','A running record of changes in this browser session.');
      panel.append(log.length?h('ol',{class:'stack',reversed:true},log.map(e=>h('li',{},h('strong',{},e.actor+': '),e.message))):h('p',{class:'muted'},'No recorded activity yet.'));
      return panel;
    }
    function scenario() {
      const section=heading('Try a guided scenario','Follow an approved absence through to finding replacement coverage.');
      section.append(btn(guided?'Restart walkthrough':'Start walkthrough',()=>{
        if(log.length&&!guided){
          const paused=root.querySelector('#smart-scenario-confirm');
          paused.replaceChildren(h('span',{},'This resets your current demo changes. '),btn('Reset and start',startGuide),btn('Keep my changes',()=>paused.replaceChildren()));
          return;
        }
        startGuide();
      }),h('div',{id:'smart-scenario-confirm',class:'row'}));
      if(guided){
        const demo=requests.find(r=>r.type==='time off'&&r.owner==='maya'&&r.date===dates[2]&&r.status!=='Denied'&&r.status!=='Withdrawn');
        const slot=shifts.find(s=>s.id==='S3');
        const steps=[
          [!!demo,'As Maya, request Wednesday, June 16 off.'],
          [demo?.status==='Approved','Switch to Manager view and approve Maya’s request. Wednesday’s 10:00–14:00 shift becomes open.'],
          [demo?.status==='Approved'&&slot?.owner==='jordan','In the roster, select Assign on that shift and save Jordan as coverage.']
        ];
        section.append(h('ol',{},steps.map(([complete,label])=>h('li',{},(complete?'Completed: ':'')+label))));
        if(steps.every(([complete])=>complete))section.append(h('p',{role:'status'},'Walkthrough complete. The roster shows Jordan as coverage and the history records the change.'));
      }
      return section;
    }
    function startGuide(){init();guided=true;announce('Walkthrough started. Request Wednesday off as Maya.');}

    function employeeForms() {
      const ap=heading('Set availability','Add hours for a day or mark it unavailable. This won’t remove any existing shifts.');
      const aDate=datesField();
      const aMode=select([['available','Available'],['unavailable','Unavailable'],['clear','Clear preference']],null,{onchange:sync});
      const start=h('input',{type:'time',value:'09:00',required:true}), end=h('input',{type:'time',value:'17:00',required:true});
      function sync() { start.disabled=end.disabled=aMode.value!=='available'; }
      ap.append(form(()=>{
        const key=aDate.value;
        if (aMode.value==='available' && start.value>=end.value) {
          start.setCustomValidity('Start time must come before end time.');start.reportValidity();return;
        }
        if(aMode.value==='clear')delete availability[person][key];
        else availability[person][key]={unavailable:aMode.value==='unavailable',start:start.value,end:end.value};
        record(people[person],(aMode.value==='clear'?'Cleared':'Updated')+' availability for '+day(key));
        const conflicting=shifts.some(s=>s.owner===person && s.date===key && checkShift(person,s,[s.id]));
        announce('Saved availability for '+day(key)+'.'+(conflicting?' Your existing shift is still assigned.':''));
      },[h('div',{class:'fields'},field('Day',aDate),field('Preference',aMode),field('From',start),field('To',end)),submit('Save availability')]));
      [start,end].forEach(n=>n.addEventListener('input',()=>start.setCustomValidity('')));
      aMode.addEventListener('change',()=>start.setCustomValidity(''));
      const avRows=dates.filter(d=>availability[person][d]).map(date=>{
        const a=availability[person][date];
        return h('li',{},day(date)+' · '+(a.unavailable?'Unavailable':a.start+'–'+a.end));
      });
      if(avRows.length) ap.append(h('ul',{},avRows));

      const tp=heading('Request time off','Send a full-day request for the manager to review.');
      const toDate=guided && person==='maya'?select(dates.map(x=>[x,day(x)]),dates[2]):datesField(), details=h('input',{type:'text',maxlength:'90',placeholder:'Optional · use sample details only'});
      tp.append(form(()=>{
        if(requests.some(r=>r.owner===person && r.type==='time off' && r.date===toDate.value && (isActive(r)||r.status==='Approved'))) return announce('You already have a pending or approved request for that date.');
        request({type:'time off',owner:person,date:toDate.value,details:details.value.trim()});
      },[h('div',{class:'fields'},field('Day',toDate),field('Note',details)),submit('Request time off')]));

      const sp=heading('Propose a shift swap','Choose one of your shifts and a coworker’s shift. Your coworker accepts first. The manager checks availability and overlap before approving.');
      const mine=shifts.filter(s=>s.owner===person), other=shifts.filter(s=>s.owner && s.owner!==person);
      if (!mine.length || !other.length) { sp.append(h('p',{class:'muted'},'No eligible pairs in this sample schedule.')); }
      else {
        const own=select(mine.map(s=>[s.id,dayShift(s)]));
        const target=select(other.map(s=>[s.id,people[s.owner]+' · '+dayShift(s)]));
        sp.append(form(()=>{
          const counterpart=other.find(s=>s.id===target.value);
          if (!counterpart) return;
          if(requests.some(r=>isActive(r) && r.type==='shift swap' && ((r.one===own.value && r.two===target.value)||(r.two===own.value && r.one===target.value)))) return announce('A pending request already covers this pair.');
          request({type:'shift swap',owner:person,other:counterpart.owner,one:own.value,two:target.value,originalOne:{...mine.find(s=>s.id===own.value)},originalTwo:{...counterpart}});
        },[h('div',{class:'fields'},field('Your shift',own),field('Coworker shift',target)),submit('Request swap')]));
      }
      return h('div',{class:'grid'},ap,tp,sp);
    }

    function requestList() {
      const panel=heading(role==='manager'?'Manager request queue':'My requests',role==='manager'?'Review requests and record a decision.':'Check the status of requests you sent or swaps that involve you.');
      const visible=requests.filter(r=>role==='manager'||r.owner===person||r.other===person).slice().reverse();
      if(!visible.length) {panel.append(h('p',{class:'muted'},'No requests yet.'));return panel;}
      for(const r of visible) {
        const isSwap=r.type==='shift swap';
        const summary=isSwap ? dayShift(r.originalOne)+' ↔ '+people[r.other]+' · '+dayShift(r.originalTwo) : day(r.date);
        const item=h('article',{class:'stack'},h('div',{class:'row'},h('strong',{},'#'+r.id+' '+(isSwap?'Shift swap':'Time off')+' · '+people[r.owner]),pill(r.status)),h('p',{},summary));
        if(r.details)item.append(h('p',{},'Employee note: '+r.details));
        if(r.note)item.append(h('p',{},'Manager note: '+r.note));
        if(role==='employee' && r.status==='Awaiting coworker' && r.other===person){
          const decide = accept=>{
            r.status=accept?'Pending':'Declined by coworker';
            record(people[person],(accept?'Accepted':'Declined')+' swap request #'+r.id);
            announce(accept?'Accepted. The manager can now review the request.':'Declined. The schedule did not change.');
          };
          item.append(h('div',{class:'row'},btn('Accept swap',()=>decide(true),'primary'),btn('Decline swap',()=>decide(false))));
        }
        if(role==='employee'&&r.owner===person&&isActive(r))item.append(btn('Withdraw request',()=>{
          r.status='Withdrawn'; record(people[person],'Withdrew request #'+r.id); announce('Request withdrawn. The schedule did not change.');
        }));
        if(role==='manager'&&r.status==='Awaiting coworker')item.append(h('p',{class:'muted'},'Waiting for '+people[r.other]+' to accept before manager review.'));
        if(role==='manager' && r.status==='Pending') {
          const warning=assess(r); if(warning)item.append(h('p',{class:'muted'},warning));
          const note=h('input',{type:'text',maxlength:'90',placeholder:'Optional · use sample details only'});
          item.append(h('div',{class:'fields'},field('Decision note for request '+r.id,note)),h('div',{class:'row'},btn('Approve',()=>review(r,true,note.value),'primary',{id:'smart-approve-'+r.id,'aria-label':'Approve request '+r.id}),btn('Deny',()=>review(r,false,note.value),'secondary',{'aria-label':'Deny request '+r.id})));
        }
        panel.append(item);
      }
      return panel;
    }

    function render() {
      root.replaceChildren(h('div',{class:'stack smart-app'},
        h('style',{},'.smart-app .smart-roster-table{width:100%;border-collapse:collapse;margin-top:.55rem;font-size:.9rem}.smart-app .smart-roster-table th,.smart-app .smart-roster-table td{padding:.5rem .35rem;text-align:left;vertical-align:middle;border-bottom:1px solid var(--line,#d6e1e8)}.smart-app .smart-roster-table th[scope=row]{font-weight:600}.smart-app article+article{border-top:1px solid var(--line,#d6e1e8);margin-top:.8rem;padding-top:.8rem}.smart-app #smart-feedback:empty{display:none}'),
        h('header',{class:'app-head'},h('p',{class:'eyebrow'},'Systems Analysis & Design · Interactive prototype'),h('h2',{},'SmartShyft'),h('p',{},'Set availability, request time off or swap a shift, and see how manager decisions update the schedule.'),
          h('p',{class:'muted'},'A recreation of a Trent University team design. Sophia contributed to risk analysis, the responsibility matrix and staff instructions for availability, time off and swaps. This demo uses fictional employees. Its role switch simulates different users; it is not a sign-in. Changes are temporary.')),
        h('div',{class:'row'},btn('Employee view',()=>{role='employee';announce('Employee view.','smart-employee');},role==='employee'?'primary':'secondary',{id:'smart-employee','aria-pressed':String(role==='employee')}),btn('Manager view',()=>{role='manager';announce('Manager view.','smart-manager');},role==='manager'?'primary':'secondary',{id:'smart-manager','aria-pressed':String(role==='manager')}),btn('Reset demo',()=>{init();announce('Demo reset.','smart-reset');},'secondary',{id:'smart-reset'})),
        h('p',{id:'smart-feedback',role:'status','aria-live':'polite',tabindex:'-1',class:'muted'},feedback),
        role==='employee'?h('div',{class:'fields'},field('Employee',select(Object.entries(people),person,{id:'smart-person',onchange:e=>{person=e.target.value;announce('Showing '+people[person]+'’s employee view.','smart-person');}}))):null,
        scenario(),role==='employee'?employeeForms():null,
        h('div',{class:'grid'},requestList(),schedule()),
        role==='manager'?h('div',{id:'smart-roster-editor'},shiftEditor()):null,
        role==='manager'?history():null));
    }
    render();
  };
})();
