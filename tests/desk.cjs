const assert=require('node:assert/strict');
class Node {
  constructor(tag){Object.assign(this,{tag,textContent:'',children:[],handlers:{},style:{},value:tag==='select'?undefined:''});}
  append(...c){this.children.push(...c);if(this.tag==='select'&&this.value===undefined&&c.length)this.value=c[0].value;}
  replaceChildren(...c){this.children=[];if(this.tag==='select')this.value=undefined;this.append(...c);}
  setAttribute(k,v){this[k]=v;}
  get options(){return this.children;}
  addEventListener(k,fn){this.handlers[k]=fn;}
  focus(){}
  querySelector(q){const key=q.slice(1,-1);return list(this).find(x=>Object.hasOwn(x,key));}
}
const list=n=>[n,...n.children.flatMap(list)];
global.window={};global.document={createElement:t=>new Node(t)};
require('../dist/desk.js');
const root=new Node('root');
window.desk(root);
const view=()=>list(root);
const find=(t,tag='button')=>view().find(n=>n.tag===tag&&n.textContent===t);
const click=t=>{const n=find(t);assert.ok(n&&!n.disabled,t);n.handlers.click({preventDefault(){}});};
const field=t=>view().find(n=>n.tag==='label'&&n.children[0].textContent===t).children[1];
const fill=(t,v)=>{const n=field(t);n.value=v;n.handlers.input?.();n.handlers.change?.();};
const has=t=>assert.ok(view().some(n=>n.textContent.includes(t)),t);
const absent=t=>assert.ok(!view().some(n=>n.textContent.includes(t)),t);
has('0 breached'); click('+15 min'); has('1 breached'); has('10m overdue');
click('Triaged');click('In progress');has('Assign the ticket before starting work.');
fill('Assign to','Morgan · Applications');click('Save assignment');click('In progress');has('First response: Missed');
click('Resolved');has('Add a resolution note');
fill('Handoff or resolution note','Restored service in demo.');click('Resolved');has('Resolution: Met');has('Restored service in demo.');
click('Reopen');click('Waiting on requester');has('Add a requester update');
fill('Handoff or resolution note','Please confirm the sample display.');click('Waiting on requester');has('Please confirm the sample display.');
fill('Handoff or resolution note','Queue owner should follow up.');click('Save handoff');has('Handoff: Queue owner should follow up.');
fill('Search','no such item');has('No tickets match');fill('Search','SD-102');has('SD-102 · Shared printer queue stalled');absent('SD-103 · New starter needs access');
click('New ticket');fill('Impact','2');fill('Urgency','2');has('Calculated P1');
fill('Issue title','Demo <em>calendar</em>');fill('Fictional requester','Demo desk');fill('Issue description','No calendar loaded.');
view().find(n=>n.tag==='form').handlers.submit({preventDefault(){}});has('SD-104 created');has('Demo <em>calendar</em>');assert.equal(view().filter(n=>n.tag==='em').length,0);
click('Reset');absent('SD-104');has('Simulated time 09:10');
console.log('SignalDesk assertions passed: queue, SLA, triage, ownership, resolution, requester update, handoff, search, priority, intake, inert markup and reset.');
