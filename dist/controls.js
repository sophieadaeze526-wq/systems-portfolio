(() => {
  'use strict';
  const SAMPLE = {
    payments: 'reference,amount\nDEMO-1001,62.10\nDEMO-1002,19.25\nDEMO-1003,31.50\nDEMO-1004,50.00\nDEMO-1005,12.40',
    settlements: 'reference,amount\nDEMO-1001,62.10\nDEMO-1002,19.00\nDEMO-1004,50.00\nDEMO-1004,50.00\nDEMO-1005,12.40\nDEMO-1006,15.00'
  };
  function readCSV(input) {
    if (input.length > 200000) throw Error('Use fewer than 200,000 characters per CSV.');
    const value=input.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
    const result=[];
    let row=[], cell='', quoted=false, closed=false;
    const put=()=>{row.push(cell.trim());cell='';closed=false;};
    const flush=()=>{put();if(row.some(Boolean))result.push(row);row=[];};
    for(let i=0;i<value.length;i++){
      const ch=value[i];
      if(quoted){if(ch==='"' && value[i+1]==='"'){cell+='"';i++;}else if(ch==='"'){quoted=false;closed=true;}else cell+=ch;}
      else if(ch===',')put();
      else if(ch==='\n')flush();
      else if(closed){if(!/\s/.test(ch))throw Error('Unexpected text after a quoted field.');}
      else if(ch==='"'){if(cell.trim())throw Error('Unexpected quote inside an unquoted field.');quoted=true;cell='';}
      else cell+=ch;
    }
    if(quoted)throw Error('Unclosed quoted field.');
    flush();
    const names=result.shift();
    if(!names || names.length!==2 || names[0].toLowerCase()!=='reference' || names[1].toLowerCase()!=='amount') throw Error('Expected the header reference,amount.');
    if(!result.length || result.length>1000)throw Error('Include between 1 and 1,000 data rows.');
    return result.map(([reference,amount,...extra],i)=>{
      if(extra.length || !/^[A-Z0-9][A-Z0-9_-]{0,39}$/i.test(reference || ''))throw Error('Data row '+(i+1)+': use an artificial reference with letters, digits, hyphens or underscores.');
      if(!/^\d{1,7}(\.\d{1,2})?$/.test(amount || ''))throw Error('Data row '+(i+1)+': use a positive amount (or zero), like 49.25, without a currency symbol.');
      const [major,minor='']=amount.split('.');
      return {reference,cents:Number(major)*100+Number(minor.padEnd(2,'0'))};
    });
  }
  const cad = n => n==null?'—':new Intl.NumberFormat('en-CA',{style:'currency',currency:'CAD'}).format(n/100);
  function reconcile(left,right) {
    const group=(rows)=>{
      const index=new Map();
      for(const {reference,cents} of rows){
        const entry=index.get(reference)||{count:0,cents:0};
        entry.count++;entry.cents+=cents;index.set(reference,entry);
      }
      return index;
    };
    const a=group(left),b=group(right);
    return [...new Set([...a.keys(),...b.keys()])].sort().map(reference=>{
      const payment=a.get(reference),settlement=b.get(reference), flags=[];
      if(!payment)flags.push('Missing payment');
      if(!settlement)flags.push('Missing settlement');
      if(payment?.count>1)flags.push('Duplicate payment');
      if(settlement?.count>1)flags.push('Duplicate settlement');
      if(payment?.count===1 && settlement?.count===1 && payment.cents!==settlement.cents)flags.push('Amount mismatch');
      return {reference,payment,settlement,flags,decision:'Unreviewed',note:''};
    });
  }
  const quote = value => {
    const text=String(value??'');
    const safe=/^[\s\uFEFF]*[=+@-]/.test(text) || /^[\t\r\n]/.test(text) ? "'"+text : text;
    return '"'+safe.replaceAll('"','""')+'"';
  };
  const h=(tag,props={},...children)=>{
    const n=document.createElement(tag);
    Object.entries(props).forEach(([k,v])=>{
      if(k.startsWith('on'))n.addEventListener(k.slice(2),v);
      else if(v!=null)n.setAttribute(k,v);
    });
    for(const c of children.flat(Infinity))if(c!=null)n.append(c);
    return n;
  };
  const button=(label,click,cls='secondary',props={})=>h('button',{type:'button',class:cls,onclick:click,...props},label);
  const pill=text=>h('span',{class:'pill'},text);
  const heading=(name,desc)=>h('section',{class:'panel stack'},h('h3',{},name),h('p',{class:'muted'},desc));
  const label=(name,control)=>h('label',{},h('span',{},name),control);
  const dropdown=(options,val,props={})=>{
    const select=h('select',props,options.map(x=>h('option',{value:x},x)));
    select.value=val;return select;
  };

  window.controls=function controls(root){
    let inputs={payments:'',settlements:''}, rows=null, filter='Exceptions', active=null, message='', failure=false, incoming=false;
    let generation=0;
    function show(text,{error=false,focus='controls-feedback'}={}){
      message=text;failure=error;render();root.querySelector('#'+focus)?.focus();
    }
    function run(){
      let payment,settlement;
      try{payment=readCSV(inputs.payments);}catch(err){return show('Payments: '+err.message,{error:true,focus:'controls-payments'});}
      try{settlement=readCSV(inputs.settlements);}catch(err){return show('Settlements: '+err.message,{error:true,focus:'controls-settlements'});}
      const previous=new Map((rows||[]).map(r=>[r.reference,r]));
      const signature=r=>JSON.stringify([r.payment,r.settlement,r.flags]);
      rows=reconcile(payment,settlement);
      for(const row of rows){
        const old=previous.get(row.reference);
        if(old && signature(old)===signature(row)){row.decision=old.decision;row.note=old.note;}
      }
      filter='Exceptions';active=null;incoming=false;
      show('Reconciled '+rows.length+' references. '+rows.filter(x=>x.flags.length).length+' exceptions found.');
    }
    function sample(){
      generation++;inputs={...SAMPLE};rows=null;active=null;run();
    }
    function importFile(kind,file){
      if(!file)return;
      const ticket=generation, prev=inputs[kind];
      if(file.size>200000)return show('That file is too large. Choose a CSV no larger than 200 KB.',{error:true});
      file.text().then(text=>{
        if(ticket!==generation || inputs[kind]!==prev)return;
        inputs[kind]=text;incoming=!!rows;show('Loaded the '+kind+' CSV. Select Reconcile to compare the two files.');
      },()=>{if(ticket===generation)show('Could not read the '+kind+' CSV.',{error:true});});
    }
    function exportRows(){
      if(!rows)return;
      const header=['Reference','Payment rows','Payment total CAD','Settlement rows','Settlement total CAD','Exception','Decision','Note'];
      const numeric = x => x==null?'':(x/100).toFixed(2);
      const csv=[header,...rows.map(r=>[r.reference,r.payment?.count??0,numeric(r.payment?.cents),r.settlement?.count??0,numeric(r.settlement?.cents),r.flags.join('; '),r.flags.length?r.decision:'Matched',r.note])].map(row=>row.map(quote).join(',')).join('\r\n');
      const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
      const a=h('a',{href:url,download:'payout-reconciliation-demo.csv'});
      document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
      show('Exported the results and saved review decisions.');
    }
    function inputsPanel(){
      const panel=heading('1. Add two CSVs','Use synthetic data only. Your CSVs stay in this tab. Both files need the header reference,amount. References match exactly, including case. Amounts are in CAD. Reviews carry forward only for unchanged results.');
      panel.append(h('div',{class:'grid'},['payments','settlements'].map(kind=>{
        const name=kind[0].toUpperCase()+kind.slice(1);
        const text=h('textarea',{id:'controls-'+kind,rows:'7',maxlength:'200000',placeholder:'reference,amount\nDEMO-1001,62.10',oninput:e=>{
          inputs[kind]=e.target.value;incoming=!!rows;
          const status=root.querySelector('#controls-snapshot');
          if(status)status.textContent='Inputs changed. Results below still show the last run.';
        }});
        text.value=inputs[kind];
        const file=h('input',{type:'file',accept:'.csv,text/csv',onchange:e=>importFile(kind,e.target.files[0])});
        return h('div',{class:'stack'},label(name+' CSV text',text),label('Import '+kind+' CSV file',file));
      })),h('div',{class:'row'},button('Reconcile',run,'primary'),button('Run sample',sample),button('Reset',()=>{generation++;inputs={payments:'',settlements:''};rows=null;active=null;incoming=false;show('Demo cleared.');})));
      return panel;
    }
    function reviewPanel(){
      const r=rows.find(x=>x.reference===active);
      if(!r)return null;
      const section=heading('3. Review '+r.reference,r.flags.join(' · '));
      const decision=dropdown(['Unreviewed','Investigate','Resolved','Accepted difference'],r.decision);
      const note=h('textarea',{rows:'4',maxlength:'400',placeholder:'Use a fictional explanation only.'});note.value=r.note;
      const error=h('p',{role:'alert'});
      const form=h('form',{class:'stack',onsubmit:e=>{
        e.preventDefault();
        if(decision.value!=='Unreviewed'&&!note.value.trim()){error.textContent='Add a note explaining your decision.';note.focus();return;}
        r.decision=decision.value;r.note=note.value.trim();active=null;
        show('Saved '+r.reference+' as '+r.decision.toLowerCase()+'.');
      }},label('Decision',decision),label('Review note',note),error,h('div',{class:'row'},h('button',{type:'submit',class:'primary'},'Save review'),button('Cancel',()=>{active=null;show('Review closed without saving.');})));
      section.append(form);return section;
    }
    function resultsPanel(){
      if(!rows)return null;
      const exceptions=rows.filter(x=>x.flags.length);
      const panel=heading('2. Review results','Duplicates are exceptions, even if the totals agree. Amount differences are checked for one-to-one references only; duplicates need review before comparing.');
      panel.append(h('p',{id:'controls-snapshot',class:'muted'},incoming?'Inputs changed. Results below still show the last run.':''),h('div',{class:'row'},pill((rows.length-exceptions.length)+' matched'),pill(exceptions.length+' exceptions'),pill(exceptions.filter(x=>x.decision!=='Unreviewed').length+' reviewed'),button('Export results CSV',exportRows)));
      const options=['Exceptions','Unreviewed exceptions','All references','Matched'];
      panel.append(label('Filter results',dropdown(options,filter,{id:'controls-filter',onchange:e=>{filter=e.target.value;active=null;show('Showing '+filter.toLowerCase()+'.',{focus:'controls-filter'});}})));
      const shown=rows.filter(x=>filter==='All references'||(filter==='Matched'?!x.flags.length:x.flags.length && (filter!=='Unreviewed exceptions'||x.decision==='Unreviewed')));
      if(!shown.length)panel.append(h('p',{class:'muted'},'No references match this view.'));
      else{
        const table=h('table',{},h('thead',{},h('tr',{},['Reference','Payments','Settlements','Result','Review'].map(t=>h('th',{scope:'col'},t)))));
        table.append(h('tbody',{},shown.map(r=>h('tr',{},h('th',{scope:'row'},r.reference),h('td',{},cad(r.payment?.cents)+(r.payment?.count>1?' ('+r.payment.count+' rows)':'')),h('td',{},cad(r.settlement?.cents)+(r.settlement?.count>1?' ('+r.settlement.count+' rows)':'')),h('td',{},r.flags.join('; ')||'Matched'),h('td',{},r.flags.length ? [h('span',{},r.decision+' '),button('Review',()=>{active=r.reference;show('Reviewing '+r.reference+'.',{focus:'controls-review'});},'secondary',{'aria-label':'Review '+r.reference})]: '—')))));
        panel.append(h('div',{style:'overflow-x:auto'},table));
      }
      return panel;
    }
    function render(){
      root.replaceChildren(h('div',{class:'stack payout-controls'},
        h('style',{},'.payout-controls table{width:100%;border-collapse:collapse;font-size:.9rem}.payout-controls th,.payout-controls td{padding:.55rem;text-align:left;border-bottom:1px solid var(--line,#d6e1e8)}.payout-controls textarea{width:100%;resize:vertical}.payout-controls #controls-feedback:empty,.payout-controls #controls-snapshot:empty{display:none}'),
        h('header',{class:'app-head'},h('p',{class:'eyebrow'},'Operations controls · Independent practice project'),h('h2',{},'Payout Reconciliation Lab'),h('p',{},'Compare expected payments against settlement records, then document how each exception should be handled.'),h('p',{class:'muted'},'Inspired by Sophia’s night-audit work, but not a recreation of any employer’s data, software or process. Use the sample data or import fictional records. Refreshing clears the session.')),
        h('p',{id:'controls-feedback',role:failure?'alert':'status',tabindex:'-1',class:'muted'},message),inputsPanel(),resultsPanel(),active?h('div',{id:'controls-review',tabindex:'-1'},reviewPanel()):null));
    }
    render();
  };
})();
