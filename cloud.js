/* CloudHelix: standalone, synthetic, browser-only demonstration. */
(() => {
  'use strict';
  const startDay='2027-07-16';
  const nextDay = (date) => {
    const n=new Date(date+'T12:00:00Z');
    if (!Number.isFinite(n.getTime())) return '';
    n.setUTCDate(n.getUTCDate()+1);
    return n.toISOString().slice(0,10);
  };
  const validDate = d => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
    const n=new Date(d+'T12:00:00Z');
    return Number.isFinite(n.getTime()) && n.toISOString().slice(0,10)===d;
  };
  const overlap = (a,b,c,d) => a<d && c<b;
  const initial = () => ({
    today:startDay,
    guide:false,
    serial: 103,
    rooms: [{ id:'101', type:'Garden queen', hold:'' },{ id:'102', type:'Garden queen', hold:'' },{ id:'204', type:'Lakeside suite', hold:'' },{ id:'205', type:'Lakeside suite', hold:'Maintenance' }],
    stays: [
      { id:'CH-101', guest:'Demo guest A', arrival:'2027-07-16', departure:'2027-07-18', room:'101', origin:'Advance booking', payment:'Pending', status:'Reserved' },
      { id:'CH-102', guest:'Demo guest B', arrival:'2027-07-15', departure:'2027-07-16', room:'204', origin:'Walk-in', payment:'Membership verified', status:'Checked in' }
    ],
    slots: [
      { id:'S1', service:'Spa', time:'10:00', guest:'Demo guest C' },
      { id:'S2', service:'Spa', time:'14:00', guest:'Demo guest D' },
      { id:'S3', service:'Lake excursion', time:'15:30', guest:'' }
    ],
    team: [{ role:'Front desk', name:'Demo staff A', day:startDay, preferred:'Morning', shift:'Morning' }],
    notices:['Demo guest D is eligible for an earlier spa slot when one opens.'],
    log:['Demo workspace opened. All records are fictional.']
  });
  const e = (tag, content, css) => {
    const node = document.createElement(tag);
    if (css) node.className=css;
    if (content !== undefined) node.textContent=content;
    return node;
  };
  const append = (parent,...children) => { parent.append(...children); return parent; };
  const button = (label, action, css='secondary', disabled=false) => {
    const b=e('button',label,css); b.type='button'; b.disabled=disabled;
    b.addEventListener('click',action); return b;
  };
  const select = (items) => {
    const out=e('select'); for (const [key,label] of items) {
      const option=e('option',label); option.value=key; out.append(option);
    } return out;
  };
  const field = (title,input) => append(e('label',undefined,'stack'),e('span',title),input);
  function demo(root) {
    let state=initial(), view='Front desk', info='Choose a workflow to get started.';
    const active = x => x.status==='Reserved' || x.status==='Checked in';
    const physical = id => state.stays.find(x=>x.room===id && x.status==='Checked in');
    const conflict = (id,a,d,except) => state.stays.find(x=>{
      if (x.id===except || x.room!==id || !active(x)) return false;
      // An overdue stay still occupies the physical room. Don't promise it until checkout.
      if (x.status==='Checked in' && x.departure<=state.today) return d>state.today;
      return overlap(a,d,x.arrival,x.departure);
    });
    const available = (r,a=state.today,d=nextDay(a)) => !r.hold && !conflict(r.id,a,d);
    const dateField = (value,min=state.today) => {
      const input=e('input'); input.type='date'; input.value=value; input.min=min; input.max='2027-12-31'; input.required=true; return input;
    };
    const verified = x => x.payment==='Payment verified' || x.payment==='Membership verified';
    const fmtDates = (a,d) => `${a} → ${d}`;
    const commit = (message) => {
      info=message;
      state.log.unshift(`${state.today} · ${message}`);
      render();
    };
    const reject = (message) => { info=message; render(); };
    const panel = (title,note) => {
      const p=e('section',undefined,'panel stack');
      return append(p,e('h3',title),...(note?[e('p',note,'muted')]:[]));
    };
    function frontDesk() {
      const p=panel('New reservation','Inventory is checked for every night. Departure day is not a booked night. Use a fictional alias only.');
      const alias=e('input'); alias.placeholder='Example: Demo guest E'; alias.maxLength=50; alias.required=true;
      const arrival=dateField(state.today), departure=dateField(nextDay(state.today),nextDay(state.today));
      const origin=select([['Advance booking','Advance booking'],['Walk-in','Walk-in']]);
      const room=select([]);
      const detail=e('p',undefined,'muted'); detail.setAttribute('aria-live','polite');
      const f=e('form',undefined,'stack');
      const submit=e('button','Create reservation','primary'); submit.type='submit';
      const goodDates = () => validDate(arrival.value) && validDate(departure.value) &&
        arrival.value>=state.today && departure.value>arrival.value && departure.value<='2027-12-31' &&
        (origin.value!=='Walk-in'||arrival.value===state.today);
      const refresh = () => {
        const prior=room.value;
        const found=goodDates()?state.rooms.filter(r=>available(r,arrival.value,departure.value)):[];
        room.replaceChildren(...found.map(r=>{const opt=e('option',`${r.id} · ${r.type}`); opt.value=r.id; return opt;}));
        if (found.some(r=>r.id===prior)) room.value=prior;
        room.disabled=!found.length; submit.disabled=!found.length;
        detail.textContent=!goodDates()?'Choose a valid date range. Walk-ins must arrive on the simulated date.':found.length?`${found.length} room(s) available for all requested nights.`:'No rooms available for this date range.';
      };
      [arrival, departure].forEach(x=>x.addEventListener('change',refresh));
      origin.addEventListener('change',()=>{
        const walk=origin.value==='Walk-in';
        arrival.readOnly=walk;
        if(walk){arrival.value=state.today; if(departure.value<=state.today) departure.value=nextDay(state.today);}
        refresh();
      });
      refresh();
      append(f,append(e('div',undefined,'fields'),field('Guest alias',alias),field('Arrival type',origin),field('Arrival date',arrival),field('Departure date',departure),field('Available room',room)),detail,submit);
      f.addEventListener('submit',event=>{
        event.preventDefault();
        const name=alias.value.trim().replace(/\s+/g,' '), selected=state.rooms.find(x=>x.id===room.value);
        if (!name) {detail.textContent='Enter a fictional guest alias.'; return;}
        if (!goodDates() || !selected || !available(selected,arrival.value,departure.value)) {detail.textContent='Choose a valid date range and an available room.';return;}
        const id='CH-'+state.serial++;
        state.stays.unshift({id,guest:name,room:selected.id,arrival:arrival.value,departure:departure.value,origin:origin.value,payment:'Pending',status:'Reserved'});
        commit(`${id}: Room ${selected.id} reserved for ${fmtDates(arrival.value,departure.value)}.`);
      });
      p.append(f);
      const list=panel('Stay register','Verification is simulated. No money is charged. A reserved stay can check in only during its booked dates.');
      for (const stay of state.stays) {
        const item=e('article',undefined,'stack');
        item.style.borderBlockStart='1px solid currentColor'; item.style.paddingBlockStart='.75rem';
        const status=stay.status==='Checked in'&&stay.departure<=state.today?'Departure due':stay.status;
        append(item,append(e('div',undefined,'row'),e('strong',stay.guest),e('span',status,'pill')),
          e('p',`${stay.id} · Room ${stay.room} · ${stay.origin} · ${fmtDates(stay.arrival,stay.departure)} · ${stay.payment}`,'muted'));
        const actions=e('div',undefined,'row'); actions.style.flexWrap='wrap';
        if (stay.status==='Reserved') {
          const r=state.rooms.find(x=>x.id===stay.room);
          const blocked=()=>state.today<stay.arrival?'Check-in opens on the arrival date.':
            state.today>=stay.departure?'The reservation dates have passed.':
            r.hold?`Room ${r.id} is held for ${r.hold.toLowerCase()}.`:
            physical(r.id)?'Another guest is still checked in to this room.':
            !verified(stay)?'Verify demo payment or membership first.':'';
          if (!verified(stay)) {
            const result=select([['Payment verified','Approved demo payment'],['Membership verified','Valid demo membership'],['Verification failed','Declined demo verification']]);
            actions.append(field('Simulated result',result),button('Run verification',()=>{
              if (stay.status!=='Reserved' || verified(stay)) return reject('Verification is no longer available.');
              stay.payment=result.value;
              commit(`${stay.id}: ${stay.payment}. ${verified(stay)?'No charge was made.':'Check-in is blocked; try another demo result.'}`);
            }));
          }
          actions.append(button('Check in',()=>{
            if(stay.status!=='Reserved'||blocked()) return reject(blocked()||'Only a reservation can check in.');
            stay.status='Checked in'; commit(`${stay.id}: Checked in to room ${stay.room}.`);
          },'primary',Boolean(blocked())),button('Cancel reservation',()=>{
            if (stay.status!=='Reserved') return reject('Only unoccupied reservations can be cancelled.');
            stay.status='Cancelled';
            const message=`${stay.id}: Reservation cancelled. Room ${stay.room} dates released.`;
            state.notices.unshift(message);
            commit(message);
          }));
          if(blocked()) item.append(e('small',blocked(),'muted'));
        } else if (stay.status==='Checked in') {
          actions.append(button('Check out',()=>{
            if (stay.status!=='Checked in') return reject('Only active stays can check out.');
            stay.status='Checked out'; stay.checkedOut=state.today;
            state.rooms.find(x=>x.id===stay.room).hold='Housekeeping';
            commit(`${stay.id}: Checked out. Room ${stay.room} is held for housekeeping until released.`);
          }));
        }
        item.append(actions); list.append(item);
      }
      return append(e('div',undefined,'grid'),p,list);
    }
    function roomBoard() {
      const p=panel('Room availability','Check inventory across a date range. Maintenance and housekeeping holds prevent new reservations until released.');
      const range=e('div',undefined,'fields'),a=dateField(state.today),d=dateField(nextDay(state.today));
      append(range,field('From',a),field('Through departure',d));
      p.append(range);
      const rows=e('div',undefined,'stack'); p.append(rows);
      const draw=()=>{
        rows.replaceChildren();
        if(!validDate(a.value)||!validDate(d.value)||a.value<state.today||d.value<=a.value||d.value>'2027-12-31') {
          rows.append(e('p','Choose a valid date range starting on or after the simulated date.','muted')); return;
        }
        for(const r of state.rooms){
          const stay=conflict(r.id,a.value,d.value);
          const status=r.hold?`Held · ${r.hold}`:stay?`${stay.status==='Checked in'?'Occupied':'Reserved'} · ${stay.id}`:'Available';
          const canHold=!state.stays.some(x=>x.room===r.id&&active(x)&& (x.status==='Checked in'||x.departure>state.today));
          rows.append(append(e('div',undefined,'row'),e('strong',`${r.id} · ${r.type}`),e('span',status,'pill'),
            button(r.hold?'Release room':'Hold for maintenance',()=>{
              if(!r.hold&&!canHold) return reject('A live reservation or stay prevents a maintenance hold.');
              r.hold=r.hold?'':'Maintenance';
              commit(`Room ${r.id}: ${r.hold?'held out of service.':'released and available subject to reservations.'}`);
            },'secondary',!r.hold&&!canHold)));
        }
      };
      a.addEventListener('change',draw); d.addEventListener('change',draw); draw();
      return p;
    }
    function services() {
      const p=panel('Special services','Cancel the 10:00 spa booking to see an earlier-slot alert for the later reservation.');
      const n=panel('Availability alerts','These are simulated in-app notices. No external messages are sent.');
      for(const slot of state.slots) {
        const row=e('div',undefined,'stack');
        row.append(append(e('div',undefined,'row'),e('strong',`${slot.time} · ${slot.service}`),e('span',slot.guest?'Booked':'Available','pill')));
        if(slot.guest){
          row.append(e('p',slot.guest,'muted'),button('Cancel service',()=>{
            if(!slot.guest) return reject('This service slot is already available.');
            const name=slot.guest; slot.guest='';
            const candidate=state.slots.find(x=>x.service===slot.service && x.time>slot.time && x.guest);
            if(candidate) state.notices.unshift(`${candidate.guest}: An earlier ${slot.service.toLowerCase()} slot is available at ${slot.time}.`);
            commit(`${slot.time} ${slot.service}: Booking for ${name} cancelled and slot released.`);
          }));
        } else {
          const name=e('input'); name.maxLength=50; name.placeholder='Fictional guest alias';
          row.append(field('Guest alias',name),button('Book service',()=>{
            if(slot.guest) return reject('This service slot is no longer available.');
            if(!name.value.trim()) return reject('Enter a fictional guest alias.');
            slot.guest=name.value.trim(); commit(`${slot.time} ${slot.service}: Booked for ${slot.guest}.`);
          },'primary'));
        }
        p.append(row);
      }
      for(const notice of state.notices) n.append(e('p',notice));
      return append(e('div',undefined,'grid'),p,n);
    }
    function teamBoard(){
      const p=panel('Staff shift preferences','Management records an alias, role, and preference. The demo assigns a slot only if the role and shift are free on the selected date.');
      const t=panel('Staff roster','One person per role per shift per day in this small example.');
      const name=e('input'); name.placeholder='Example: Demo staff B'; name.maxLength=40;
      const role=select([['Front desk','Front desk'],['Housekeeping','Housekeeping'],['Maintenance','Maintenance']]);
      const shift=select([['Morning','Morning'],['Afternoon','Afternoon'],['Evening','Evening']]);
      const day=dateField(state.today);
      p.append(append(e('div',undefined,'fields'),field('Staff alias',name),field('Role',role),field('Shift date',day),field('Preferred shift',shift)));
      p.append(button('Add staff',()=>{
        const alias=name.value.trim();
        if(!alias) return reject('Enter a fictional staff alias.');
        if(!validDate(day.value)||day.value<state.today||day.value>'2027-12-31') return reject('Choose a valid shift date.');
        if(state.team.some(x=>x.day===day.value&&x.name.toLowerCase()===alias.toLowerCase())) return reject('This staff alias is already on the roster for that day.');
        const busy=state.team.some(x=>x.day===day.value && x.shift===shift.value && x.role===role.value);
        state.team.push({name:alias,role:role.value,day:day.value,preferred:shift.value,shift:busy?'Unassigned':shift.value});
        commit(`${alias}: ${busy?'Preference recorded; role and shift already covered.':'Assigned to the preferred shift.'}`);
      },'primary'));
      for (const x of state.team) t.append(append(e('div',undefined,'stack'),e('strong',x.name),e('span',`${x.day} · ${x.role} · Prefers ${x.preferred}`,'muted'),e('span',x.shift,'pill')));
      return append(e('div',undefined,'grid'),p,t);
    }
    function render(){
      const app=e('div',undefined,'stack');
      const head=append(e('header',undefined,'app-head'),e('p','COIS 3030 · SOFTWARE SPECIFICATIONS AND DEVELOPMENT','eyebrow'),
        e('h2','CloudHelix Resort Information System'),
        e('p','Interactive prototype inspired by the team’s resort requirements. Fictional data only. This demo does not process payments and resets when you leave or reload.','muted'));
      const nav=e('nav',undefined,'row'); nav.style.flexWrap='wrap'; nav.setAttribute('aria-label','CloudHelix workflows');
      for(const name of ['Front desk','Rooms','Services','Staff','Handoff','Activity']){
        const b=button(name,()=>{view=name; const focusName=name; render(); [...root.querySelectorAll('nav button')].find(x=>x.textContent===focusName)?.focus();},view===name?'primary':'secondary');
        b.setAttribute('aria-pressed',String(view===name)); nav.append(b);
      }
      nav.append(button(state.guide?'Hide walk-through':'Show walk-through',()=>{state.guide=!state.guide;render();}));
      nav.append(button('Reset demo',()=>{state=initial(); view='Front desk'; info='Demo reset to the original records.'; render();}));
      const status=e('p',info,'muted'); status.setAttribute('role','status'); status.setAttribute('aria-live','polite');
      append(app,head,nav,append(e('div',undefined,'row'),e('span',`${state.rooms.filter(r=>available(r)).length} rooms available`,'pill'),e('span',`${state.stays.filter(x=>x.status==='Checked in').length} occupied`,'pill'),e('span',`${state.slots.filter(x=>!x.guest).length} service slots open`,'pill')),status);
      const date=panel('Simulated operating date','Move forward to test future arrivals. Reset the demo to start over.');
      const dateInput=dateField(state.today);
      append(date,append(e('div',undefined,'row'),field('Operating date',dateInput),button('Set date',()=>{
        if(!validDate(dateInput.value)||dateInput.value<state.today||dateInput.value>'2027-12-30')return reject('Choose a date from the current simulated date through 2027-12-30.');
        if(dateInput.value===state.today)return;
        state.today=dateInput.value; commit(`Simulated operating date set to ${state.today}.`);
      })));
      app.append(date);
      if(state.guide){
        const walkthrough=panel('Walk-through: a busy arrival day','Use the preloaded records to try a complete shift.');
        const steps=e('ol');
        [
          'Find CH-101 at the front desk. Try a declined verification, then approve a demo payment and check in on July 16.',
          'Check out CH-102, then release room 204 from housekeeping in Rooms. Try a two-night reservation.',
          'Cancel the 10:00 spa appointment in Services. Notice the earlier-slot alert for the later guest.',
          'Enter a staff preference in Staff. Try Front desk / Morning on July 16, then try an open slot.',
          'Review Activity for the dated event trail.'
        ].forEach(x=>steps.append(e('li',x)));
        walkthrough.append(steps); app.append(walkthrough);
      }
      let content;
      if(view==='Front desk') content=frontDesk();
      else if(view==='Rooms') content=roomBoard();
      else if(view==='Services') content=services();
      else if(view==='Staff') content=teamBoard();
      else if(view==='Handoff') {
        const label = x => !verified(x)?'Verification pending':state.rooms.find(r=>r.id===x.room)?.hold?'Room on hold':physical(x.room)?'Room occupied':x.departure<=state.today?'Arrival overdue':'Ready for check-in';
        const due=state.stays.filter(x=>x.status==='Reserved' && x.arrival<=state.today);
        const departures=state.stays.filter(x=>x.status==='Checked in' && x.departure<=state.today);
        const rows=[...due.map(x=>[x.id,x.room,'Arrival',label(x)]),...departures.map(x=>[x.id,x.room,'Departure','Checkout due']),...state.rooms.filter(r=>r.hold).map(r=>['',r.id,'Room hold',r.hold])];
        content=panel('Front-desk handoff','Share what the next shift needs to act on, without guest names or payment data.');
        if (!rows.length) content.append(e('p','No arrivals, due departures or room holds.'));
        else {
          const list=e('ul',undefined,'stack');
          for (const [ref,room,type,reason] of rows) list.append(e('li',`${type} · Room ${room}${ref?' · '+ref:''} · ${reason}`));
          content.append(list, button('Download desk handoff CSV',()=>window.portfolioCsv('cloudhelix-handoff.csv',[['Date','Reference','Room','Category','Action'],...rows.map(r=>[state.today,...r])])));
        }
      }
      else {
        content=panel('Activity log','A record of simulated changes in this session.');
        const entries=e('ol'); state.log.slice(0,20).forEach(x=>entries.append(e('li',x))); content.append(entries);
      }
      app.append(content);
      root.replaceChildren(app);
    }
    render();
  }
  window.cloud=demo;
})();
