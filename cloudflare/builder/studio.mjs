import {SETTINGS_CSS,SETTINGS_SCRIPT} from "./site-settings-studio.mjs";
import {INTERACTION_SCRIPT} from "./interactions.mjs";
import {CANVAS_STUDIO_CSS,CANVAS_STUDIO_SCRIPT} from "./canvas-studio.mjs";
// The inspector and preview use the same validated form model. Preview never executes page scripts.
export const STUDIO_CSS=CANVAS_STUDIO_CSS+SETTINGS_CSS+`.ss-main:has(#studio-form){padding-inline:clamp(10px,1.5vw,25px)}.studio.focus-canvas{grid-template-columns:minmax(0,1fr) 300px}.studio.focus-canvas>.studio-layers{display:none}.studio.focus-canvas>.canvas{grid-column:1;grid-row:1}.studio.focus-canvas>.inspector{grid-column:2;grid-row:1}.free-editor details summary{padding:6px 0;cursor:pointer}.free-editor details:not([open]){background:#f8fafc}.free-editor [data-layer-search]{margin:6px 0}.studio .free-editor [data-canvas-tree]{max-height:220px}.studio .free-editor h4{font-size:14px}.studio [data-variant-canvas]{margin-top:16px;border-top:2px solid #d8e4f4;padding-top:10px}.studio [data-variant-canvas] h3{font-size:15px;margin:0 0 6px}@media(max-width:760px){.studio.focus-canvas{grid-template-columns:1fr}.studio.focus-canvas>.canvas,.studio.focus-canvas>.inspector{grid-column:1;grid-row:auto}} 
.studio{display:grid;grid-template-columns:minmax(160px,205px) minmax(0,1fr) minmax(250px,304px);gap:12px;align-items:start;min-width:0}
.studio>aside,.studio .inspector{min-width:0;background:#fff;border:1px solid #dce3ed;border-radius:12px;overflow:hidden}.studio-layers,.studio .inspector,.studio .canvas{position:sticky;top:var(--studio-offset,146px);max-height:calc(100vh - var(--studio-offset,146px) - 18px);overflow:auto}
.layer-heading,.inspector-head{padding:13px 12px;border-bottom:1px solid #dce3ed;position:sticky;top:0;z-index:3;background:#fff}.layer-fixed{padding:9px}.ss-main .layer-fixed button[data-select-node],.ss-main .layer-row button{display:block;background:transparent;color:#30425c;border:1px solid transparent;padding:9px 8px;text-align:left;width:100%;font-size:13px;border-radius:7px;white-space:normal;overflow-wrap:anywhere}.ss-main .layer-fixed button:hover,.ss-main .layer-row button:hover{background:#edf3fc}.ss-main .layer-fixed button[aria-current=true]{background:#dceafe;color:#164b98;border-color:#b1cef6}.layer-row{display:flex;align-items:center;gap:4px;margin:3px 0;border-radius:8px}.layer-row .handle{cursor:grab;color:#8694a6;padding:4px;font-size:14px}.layer-row.dragging{opacity:.45}.layer-row.drop-target{border-top:2px solid #3478ed}.layer-row button small{display:block;font-size:10px;color:#64748b}.component-library{border-top:1px solid #dce3ed;margin-top:14px;padding-top:10px}.component-library label{font-size:12px;margin:3px 0}.ss-main .component-library select{font-size:12px;padding:8px}.component-library small{display:block;font-size:11px;color:#62738a;padding:6px 0}.ss-main #add-block{width:100%;padding:9px;font-size:13px}.global-link{display:block;padding:10px 4px;font-size:12px}
.studio .inspector{padding:0}.studio .inspector section,.studio .inspector details{margin:0;border:none;border-radius:0;box-shadow:none;padding:14px}.studio .inspector section h3{font-size:15px;margin:0 0 12px}.studio .inspector details>summary{font-size:14px;cursor:default;list-style:none;margin-bottom:12px}.studio .inspector label{font-size:12px;font-weight:600;margin:10px 0}.studio .inspector input,.studio .inspector select,.studio .inspector textarea{font-size:13px!important;padding:9px!important}.studio .inspector fieldset{padding:10px;min-width:0;margin:8px 0}.studio .inspector .grid{grid-template-columns:1fr;gap:0}.inspector-tabs{display:flex;margin-top:8px;gap:5px}.ss-main .inspector-tabs button{flex:1;background:#edf2f8;color:#405573;padding:7px;font-size:12px}.ss-main .inspector-tabs button[aria-pressed=true]{background:#215dc2;color:white}.style-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}.property-group{margin:10px 0 16px}.property-group h4,.studio .inspector h4{font-size:12px;margin:5px 0;color:#475a72}.studio .block-tools{display:grid;grid-template-columns:1fr 1fr;gap:5px;margin:0 0 10px}.ss-main .block-tools button{font-size:11px;padding:7px 5px}.studio [data-block][hidden],.studio [data-inspector][hidden],.studio [data-tab-panel][hidden],.studio [data-for-types][hidden]{display:none!important}
.studio .canvas{border:1px solid #d3dae5;border-radius:12px;background:#e8edf3;min-height:460px;max-height:none}.canvas-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;background:white;padding:10px;border-bottom:1px solid #d3dae5}.canvas-head .row{gap:4px}.ss-main .canvas-head button{background:#eef2f8;color:#243653;padding:7px 8px;font-size:11px}.ss-main .canvas-head button[aria-pressed=true]{background:#215dc2;color:white}.canvas-head small{font-size:11px;color:#64748b}.canvas-stage{padding:14px;display:flex;justify-content:center;align-items:flex-start;overflow:auto;min-height:420px;max-height:72vh;background-color:#e8edf3;background-image:radial-gradient(#c9d1dd 1px,transparent 1px);background-size:13px 13px}.canvas-stage.manual{justify-content:flex-start}.canvas-viewport{flex:none;overflow:hidden;border-radius:5px;background:white;box-shadow:0 4px 15px #24365326}.canvas iframe{display:block;border:0;background:white;transform-origin:top left}.canvas-foot{padding:8px 12px;border-top:1px solid #d3dae5;background:#fff;font-size:11px;color:#62738a;display:flex;justify-content:space-between;gap:8px}.studio-history{display:flex;gap:4px}.ss-main .studio-history button{padding:7px 11px;font-size:16px;line-height:1}.editorbar .status{font-size:12px;color:#566781;flex:1;min-width:130px}.ss-main .editorbar{z-index:15;top:60px}.ss-main .studio .canvas{top:132px}
@media(max-width:1300px){.studio{grid-template-columns:155px minmax(0,1fr) 255px}}
@media(max-width:1080px){.studio{display:grid;grid-template-columns:170px minmax(0,1fr);align-items:start}.studio .canvas{grid-column:2;grid-row:1;position:static}.studio-layers{grid-column:1;grid-row:1/3;position:sticky}.studio .inspector{grid-column:2;grid-row:2;position:static;max-height:none}.studio .inspector .grid{grid-template-columns:1fr 1fr}}
@media(max-width:760px){.studio{grid-template-columns:1fr}.studio-layers,.studio .canvas,.studio .inspector{grid-column:1;grid-row:auto;position:static;max-height:none}.studio .canvas{min-height:330px}.canvas-stage{min-height:330px;max-height:55vh}.layer-fixed{display:flex;flex-wrap:wrap;gap:4px}.ss-main .layer-fixed>button{width:auto}.layer-fixed #studio-layers{width:100%;max-height:160px;overflow:auto}.component-library{width:100%}.studio .inspector .grid{grid-template-columns:1fr}.ss-main .editorbar{position:static}.studio .inspector section{padding:14px}}

/* Simple mode keeps the same model and tools, but gives the live page more space. */
.studio.studio-simple:not(.site-settings):not(.focus-canvas){grid-template-columns:minmax(0,1fr) minmax(300px,390px);grid-template-rows:auto 1fr;gap:14px}
.studio.studio-simple:not(.site-settings):not(.focus-canvas)>.canvas{grid-column:1;grid-row:1/3;position:sticky;top:var(--studio-offset,146px)}
.studio.studio-simple:not(.site-settings):not(.focus-canvas)>.studio-layers{grid-column:2;grid-row:1;position:static;max-height:none}
.studio.studio-simple:not(.site-settings):not(.focus-canvas)>.inspector{grid-column:2;grid-row:2;position:static;max-height:none;overflow:visible}
.studio.studio-simple .layer-heading b{font-size:15px}.studio.studio-simple #studio-layers{max-height:195px;overflow:auto}
.studio.studio-simple .inspector-head{position:static}.studio.studio-simple .inspector section,.studio.studio-simple .inspector details[data-block]{padding:16px}
.studio.studio-simple .component-library{border-top:1px solid #dce3ed;margin-top:8px;padding-top:9px}
.studio.studio-simple .inspector label{font-size:14px}.studio.studio-simple .inspector input,.studio.studio-simple .inspector textarea,.studio.studio-simple .inspector select{font-size:14px!important}.studio.studio-simple .canvas-head:before{content:"Pratinjau langsung";font-size:13px;font-weight:700;color:#243653;flex-basis:100%}
.studio .editor-help{font-size:13px;color:#64748b;margin:8px 0 0}.studio-simple .studio-optional{border:1px solid #e0e6ee!important;border-radius:8px!important;padding:10px!important;margin:12px 0!important}.studio-optional summary{font-weight:600;cursor:pointer!important}
@media(max-width:1050px){.studio.studio-simple:not(.site-settings):not(.focus-canvas){grid-template-columns:1fr}.studio.studio-simple:not(.site-settings):not(.focus-canvas)>.studio-layers{grid-column:1;grid-row:1}.studio.studio-simple:not(.site-settings):not(.focus-canvas)>.canvas{grid-column:1;grid-row:2;position:static}.studio.studio-simple:not(.site-settings):not(.focus-canvas)>.inspector{grid-column:1;grid-row:3}.studio.studio-simple #studio-layers{max-height:165px}}

`;
export const STUDIO_SCRIPT=String.raw`
(()=>{
 const form=document.querySelector('#studio-form'),preview=document.querySelector('#studio-preview');if(!form||!preview)return;
 if(location.hash==='#site-menu'){window.history.replaceState(null,'',location.pathname+location.search);window.scrollTo(0,0)}
 const topbar=form.querySelector('.editorbar'),globalNav=form.querySelector('.site-settings .studio-layers');const setOffset=()=>{const offset=topbar.getBoundingClientRect().height+74;form.style.setProperty('--studio-offset',offset+'px');form.style.setProperty('--settings-offset',(offset+(globalNav?.getBoundingClientRect().height||0)+14)+'px')};const offsetObserver=new ResizeObserver(setOffset);offsetObserver.observe(topbar);if(globalNav)offsetObserver.observe(globalNav);setOffset();
 const status=document.querySelector('#studio-status'),previewStatus=document.querySelector('#preview-status'),stage=document.querySelector('.canvas-stage'),viewport=document.querySelector('.canvas-viewport');
 const blocks=document.querySelector('#studio-blocks'),layerList=document.querySelector('#studio-layers'),template=document.querySelector('#studio-block-template'),kind=document.querySelector('#component-type'),limit=24,undo=document.querySelector('#studio-undo'),redo=document.querySelector('#studio-redo');
 const labels={text:'Teks & judul',image:'Gambar',split:'Teks + gambar',cta:'Call to action',cards:'Kartu layanan',faq:'FAQ',gallery:'Galeri',stats:'Statistik',quote:'Kutipan',divider:'Pemisah',canvas:'Kanvas bebas'};
 const descriptions={text:'Paragraf dan tombol opsional',image:'Foto besar dan keterangan',split:'Dua kolom teks dan gambar',cta:'Tombol konversi',cards:'Grid 1–3 kartu',faq:'Pertanyaan dan jawaban',gallery:'Grid foto',stats:'Angka dan metrik',quote:'Testimoni atau kutipan',divider:'Garis pemisah',canvas:'Layer bebas, grup bersarang, animasi keyframe'};
 const fixedLabels={page:'Halaman & SEO',hero:'Hero / banner',identity:'Identitas / tema',menu:'Menu navigasi',footer:'Footer',tokens:'Token desain global',symbols:'Pustaka komponen global'};
 const studioMode=form.querySelector('.studio'),modeToggle=document.querySelector('#studio-simple-toggle');let advanced=!studioMode.classList.contains('studio-simple');
 const setMode=(value)=>{advanced=value;studioMode.classList.toggle('studio-simple',!value);modeToggle.textContent=value?'Editor sederhana':'Editor lanjutan';modeToggle.setAttribute('aria-pressed',String(value));const u=new URL(location.href);if(value)u.searchParams.set('advanced','1');else u.searchParams.delete('advanced');if(!blocks&&u.searchParams.get('section')==='hero')u.searchParams.set('advanced','1');window.history.replaceState(null,'',u);fit();};
 modeToggle?.addEventListener('click',()=>setMode(!advanced));
 let selected=form.dataset.initial||'page',tab='content',dirty=false,busy=false,timer,request,historyTimer,dragged=null,history=[],future=[],baseline='',zoom='fit';
 const cards=()=>blocks?[...blocks.querySelectorAll('[data-block]')]:[];
 const blockType=c=>c.querySelector('select[name$="_type"]').value;
 const nodeId=()=>typeof selected==="string"?selected:'block-'+cards().indexOf(selected);
 function fit(){
  const width=canvasStudio.viewportWidth();
  const actual=zoom==='fit'?Math.min(1,Math.max(1,stage.clientWidth-28)/width):zoom;
  const height=Math.round(Math.max(330,Math.min(window.innerHeight*.62,820))/actual);
  preview.style.width=width+'px';preview.style.height=height+'px';preview.style.transform='scale('+actual+')';
  viewport.style.width=Math.floor(width*actual)+'px';viewport.style.height=Math.floor(height*actual)+'px';
  stage.classList.toggle('manual',zoom!=='fit');document.querySelector('#zoom-label').textContent=Math.round(actual*100)+'% · '+width+' px';
 }
 function framePicked(){
  try{const doc=preview.contentDocument;if(!doc)return;for(const el of doc.querySelectorAll('[data-studio-node]'))el.classList.toggle('studio-picked',el.dataset.studioNode===nodeId())}catch{}
 }
 function paintInspector(){
  const current=typeof selected==='string'?form.querySelector('[data-inspector="'+selected+'"]'):selected;
  for(const panel of form.querySelectorAll('[data-inspector]'))panel.hidden=panel!==current;
  if(current){if(current.tagName==='DETAILS')current.open=true;
   const hasTabs=Boolean(current.querySelector('[data-tab-panel]'));
   if(!hasTabs)tab='content';
   for(const b of form.querySelectorAll('[data-inspector-tab]')){b.hidden=!hasTabs;b.setAttribute('aria-pressed',String(b.dataset.inspectorTab===tab))}
   for(const p of current.querySelectorAll('[data-tab-panel]'))p.hidden=p.dataset.tabPanel!==tab;
  }
  document.querySelector('#inspector-title').textContent=typeof selected==='string'?(fixedLabels[selected]||'Properti'):(labels[blockType(selected)]||'Komponen');
  for(const b of form.querySelectorAll('[data-select-node]'))b.setAttribute('aria-current',String(b.dataset.selectNode===nodeId()));
  framePicked();navSettings.paint();canvasStudio.paint();fit();
 }
 function choose(node,scroll=false){
  const was=selected;
  if(node==='header')node=blocks?'page':'identity';
  if(node==='menu'&&blocks){previewStatus.textContent='Ubah menu melalui Menu & navigasi di sidebar';return}
  if(node==='footer'&&blocks){previewStatus.textContent='Footer diedit melalui Desain global';return}
  if(/^block-\d+$/.test(node)){const c=cards()[Number(node.slice(6))];if(!c)return;selected=c}else if(fixedLabels[node])selected=node;else return;
  tab='content';paintInspector();if(was!==selected){document.querySelector('.inspector').scrollTop=0;if(!blocks){const target=new URL(location.href);target.searchParams.set('section',selected);if(selected==='hero')target.searchParams.set('advanced','1');target.hash='';window.history.replaceState(null,'',target);const heading=document.querySelector('#workspace h1');if(heading)heading.textContent=({identity:'Desain & pengaturan',menu:'Menu & navigasi',footer:'Footer',hero:'Hero / banner',tokens:'Token desain',symbols:'Pustaka komponen'})[selected]||'Desain & pengaturan';const sidebar=[...document.querySelectorAll('[data-cms-sidebar] a.ss-menu')];for(const link of sidebar){const u=new URL(link.href);const section=u.searchParams.get('section')||'identity',active=u.searchParams.get('key')==='site'&&(section===selected||selected==='hero'&&section==='identity');link.classList.toggle('ss-active',active);if(active)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current')}if(!scroll)window.scrollTo({top:0,behavior:'instant'})}}if(was!==selected&&(was==='symbols'||selected==='symbols'))update();
  if(scroll&&window.innerWidth<=1080)document.querySelector('.inspector').scrollIntoView({block:'start',behavior:'smooth'});
 }
 function refresh(){
  if(!blocks){paintInspector();return}
  const list=cards();
  for(let i=0;i<list.length;i++){
   const c=list[i],type=blockType(c),title=c.querySelector('input[name$="_title"]').value.trim();
   for(const f of c.querySelectorAll('[name]'))f.name=f.name.replace(/^block\d+_/,'block'+i+'_');
   c.querySelector('summary').textContent=(i+1)+'. '+(labels[type]||'Komponen')+(title?' · '+title:'');
   c.querySelector('[data-move="up"]').disabled=i===0;c.querySelector('[data-move="down"]').disabled=i===list.length-1;
   c.querySelector('[data-duplicate]').disabled=list.length>=limit;
   for(const p of c.querySelectorAll('[data-for-types]'))p.hidden=!p.dataset.forTypes.split(' ').includes(type);
  }
  if(typeof selected!=='string'&&!list.includes(selected))selected=list[0]||'page';
  layerList.replaceChildren();
  list.forEach((c,i)=>{
   const row=document.createElement('div');row.className='layer-row';row.dataset.layerIndex=String(i);row.draggable=true;
   const grip=document.createElement('span');grip.className='handle';grip.textContent='⠿';grip.setAttribute('aria-hidden','true');
   const button=document.createElement('button');button.type='button';button.dataset.selectNode='block-'+i;const title=c.querySelector('input[name$="_title"]').value.trim();button.textContent=title||labels[blockType(c)]||'Komponen';
   const label=document.createElement('small');label.textContent=(i+1)+' · '+(labels[blockType(c)]||'Blok');button.append(label);row.append(grip,button);layerList.append(row);
  });
  document.querySelector('#block-count').textContent=list.length+' / '+limit+' blok';document.querySelector('#add-block').disabled=list.length>=limit;paintInspector();
 }
 const capture=()=>new URLSearchParams(new FormData(form)).toString();
 const historyButtons=()=>{undo.disabled=history.length<2;redo.disabled=!future.length};
 function record(){clearTimeout(historyTimer);const value=capture();if(history.at(-1)!==value){history.push(value);if(history.length>55)history.shift();future=[]}historyButtons()}
 function dirtyState(){dirty=capture()!==baseline;status.textContent=dirty?'Perubahan belum disimpan':'Draft tersimpan'}
 function changed(structural=false){
  refresh();dirtyState();clearTimeout(timer);timer=setTimeout(update,650);clearTimeout(historyTimer);
  if(structural)record();else historyTimer=setTimeout(record,500);
 }
 function setField(field,value){
  if(field.tagName==="SELECT"&&value&&!Array.from(field.options).some(o=>o.value===value)&&/^\/(?:cms-media|migrated-media)\/[a-zA-Z0-9_.-]{1,240}$/.test(value)){const o=document.createElement("option");o.value=value;o.textContent="Gambar tersimpan";field.append(o)}
  field.value=value;
 }
 function makeCard(type){const card=template.content.firstElementChild.cloneNode(true);card.querySelector('select[name$="_type"]').value=type;return card;}
 function restore(snapshot){
  clearTimeout(historyTimer);const params=new URLSearchParams(snapshot);
  if(blocks){blocks.replaceChildren();for(let i=0;i<limit;i++){const type=params.get('block'+i+'_type');if(!type)continue;const card=makeCard(type);for(const f of card.querySelectorAll('[name]'))f.name=f.name.replace(/^block\d+_/,'block'+i+'_');blocks.append(card)}selected='page'}
  for(const f of form.querySelectorAll('[name]'))if(params.has(f.name))setField(f,params.get(f.name));
  refresh();document.dispatchEvent(new Event('visual-media-refresh'));dirtyState();historyButtons();clearTimeout(timer);update();
 }
 undo.addEventListener('click',()=>{record();if(history.length<2)return;future.push(history.pop());restore(history.at(-1))});
 redo.addEventListener('click',()=>{if(!future.length)return;history.push(future.pop());restore(history.at(-1))});
 async function update(){
  clearTimeout(timer);request?.abort();const controller=new AbortController();request=controller;previewStatus.textContent='Memperbarui…';
  try{
   const response=await fetch(form.dataset.preview,{method:'POST',credentials:'same-origin',body:canvasStudio.previewBody(),signal:controller.signal,redirect:'error'});
   if(!response.ok)throw Error(await response.text());const html=await response.text();if(request!==controller)return;
   preview.srcdoc=html;previewStatus.textContent='Pratinjau draft · belum terbit';
  }catch(e){if(e.name!=='AbortError'&&request===controller)previewStatus.textContent='Preview gagal: '+String(e.message).slice(0,120)}
 }
 preview.addEventListener('load',()=>{
  try{
   const doc=preview.contentDocument;if(!doc)return;
   doc.addEventListener('click',e=>{const node=e.target.closest('[data-studio-node]');if(preview.dataset.interactionTest==='1'){if(e.target.closest('a'))e.preventDefault();return}if(e.target.closest('[data-canvas-node]')){e.preventDefault();return}if(node&&!e.target.closest("[contenteditable=true]")){e.preventDefault();e.stopPropagation();choose(node.dataset.studioNode)}else if(e.target.closest('a,button'))e.preventDefault()},true);
   doc.addEventListener('submit',e=>e.preventDefault(),true);
   doc.addEventListener('dblclick',e=>{
    const target=e.target.closest('[data-studio-field]'),node=e.target.closest('[data-studio-node]');if(!target||!node)return;
    const id=node.dataset.studioNode,name=target.dataset.studioField;let field;
    if(id==='hero')field=form.elements['hero_'+name];else if(/^block-\d+$/.test(id))field=form.elements['block'+id.slice(6)+'_'+name];
    if(!field||field.readOnly||form.querySelector('button[type=submit]')?.disabled)return;
    e.preventDefault();e.stopPropagation();choose(id);record();clearTimeout(timer);request?.abort();
    const original=field.value;target.contentEditable='true';target.focus();
    const selection=doc.getSelection(),range=doc.createRange();range.selectNodeContents(target);selection.removeAllRanges();selection.addRange(range);
    const changeText=()=>{field.value=(name==='title'?target.textContent:target.innerText).slice(0,name==='title'?160:6000);dirtyState()};
    const paste=event=>{event.preventDefault();doc.execCommand('insertText',false,event.clipboardData.getData('text/plain'))};
    const key=event=>{if(event.key==='Escape'){event.preventDefault();field.value=original;target.blur()}else if(event.key==='Enter'&&name==='title'){event.preventDefault();target.blur()}};
    const finish=()=>{target.removeAttribute('contenteditable');target.removeEventListener('input',changeText);target.removeEventListener('paste',paste);target.removeEventListener('keydown',key);changed(true)};
    target.addEventListener('input',changeText);target.addEventListener('paste',paste);target.addEventListener('keydown',key);target.addEventListener('blur',finish,{once:true});
   },true);canvasStudio.connect(doc);framePicked();canvasStudio.picked();
  }catch{previewStatus.textContent='Preview dibatasi oleh browser'}
 });
 form.addEventListener('click',e=>{
  const select=e.target.closest('[data-select-node]');if(select){choose(select.dataset.selectNode);return}
  const mode=e.target.closest('[data-inspector-tab]');if(mode){tab=mode.dataset.inspectorTab;paintInspector();return}
  const card=e.target.closest('[data-block]');if(!card)return;
  const move=e.target.closest('[data-move]');
  if(move){record();if(move.dataset.move==='up'&&card.previousElementSibling)blocks.insertBefore(card,card.previousElementSibling);else if(move.dataset.move==='down'&&card.nextElementSibling)blocks.insertBefore(card.nextElementSibling,card);selected=card;changed(true)}
  if(e.target.closest('[data-duplicate]')&&cards().length<limit){record();const clone=makeCard(blockType(card));const old=[...card.querySelectorAll('[name]')],fields=[...clone.querySelectorAll('[name]')];fields.forEach((f,i)=>setField(f,old[i].value));card.after(clone);selected=clone;changed(true)}
  if(e.target.closest('[data-remove]')){if(!confirm('Hapus komponen ini dari draft? Anda dapat menekan Urungkan.'))return;record();const next=card.nextElementSibling||card.previousElementSibling;card.remove();selected=next||'page';changed(true)}
 });
 form.addEventListener('input',e=>{if(e.target.name)changed()});form.addEventListener('change',e=>{if(e.target.name)changed()});
 if(blocks){
  kind.addEventListener('change',()=>{document.querySelector('#component-description').textContent=descriptions[kind.value]||''});
  document.querySelector('#add-block').addEventListener('click',()=>{if(cards().length>=limit)return;record();const card=makeCard(kind.value);if(typeof selected!=='string'&&blocks.contains(selected))selected.after(card);else blocks.append(card);selected=card;tab='content';changed(true)});
  layerList.addEventListener('dragstart',e=>{const row=e.target.closest('[data-layer-index]');if(!row)return;dragged=cards()[Number(row.dataset.layerIndex)];row.classList.add('dragging');e.dataTransfer.setData('text/plain','block');e.dataTransfer.effectAllowed='move'});
  layerList.addEventListener('dragover',e=>{if(!dragged)return;e.preventDefault();e.dataTransfer.dropEffect='move';for(const r of layerList.children)r.classList.toggle('drop-target',r===e.target.closest('[data-layer-index]'))});
  layerList.addEventListener('drop',e=>{if(!dragged)return;e.preventDefault();const row=e.target.closest('[data-layer-index]');const target=row&&cards()[Number(row.dataset.layerIndex)];if(target&&target!==dragged){record();const b=row.getBoundingClientRect();blocks.insertBefore(dragged,e.clientY>b.top+b.height/2?target.nextElementSibling:target);selected=dragged;changed(true)}dragged=null;refresh()});
  layerList.addEventListener('dragend',()=>{dragged=null;refresh()});
 }
 for(const btn of document.querySelectorAll('[data-device]'))btn.addEventListener('click',()=>{preview.dataset.size=btn.dataset.device;for(const b of document.querySelectorAll('[data-device]'))b.setAttribute('aria-pressed',String(b===btn));zoom='fit';fit();canvasStudio.paint()});
 document.querySelector('#zoom-fit').addEventListener('click',()=>{zoom='fit';fit()});
 document.querySelector('#zoom-in').addEventListener('click',()=>{zoom=Math.min(1.25,(zoom==='fit'?Number(preview.style.width?viewport.style.width.replace('px','')/preview.style.width.replace('px',''):1):zoom)+.15);fit()});
 document.querySelector('#zoom-out').addEventListener('click',()=>{zoom=Math.max(.2,(zoom==='fit'?Number(preview.style.width?viewport.style.width.replace('px','')/preview.style.width.replace('px',''):1):zoom)-.15);fit()});
 document.querySelector('#refresh-preview').addEventListener('click',update);const focus=document.querySelector('#studio-focus');focus?.addEventListener('click',()=>{const on=form.querySelector('.studio').classList.toggle('focus-canvas');focus.setAttribute('aria-pressed',String(on));focus.textContent=on?'Tampilkan layer':'Fokus kanvas';fit()});
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(busy)return;const intent=e.submitter?.value||'draft';
  if(intent==='publish'&&!confirm('Terbitkan perubahan ini ke website publik? Versi terbit sebelumnya tetap tersimpan dalam riwayat.'))return;
  busy=true;clearTimeout(timer);request?.abort();status.textContent=intent==='publish'?'Menerbitkan…':'Menyimpan…';
  const fd=new FormData(form);fd.set('intent',intent);const buttons=[...form.querySelectorAll('button[type=submit]')];buttons.forEach(b=>b.disabled=true);
  try{const response=await fetch(form.action,{method:'POST',credentials:'same-origin',body:new URLSearchParams(fd)});if(!response.ok)throw Error(await response.text());if(!response.redirected||!response.url.startsWith(location.origin+'/admin/cms/builder/edit?'))throw Error('Sesi atau hasil penyimpanan tidak dapat dipastikan.');dirty=false;const target=new URL(response.url);if(!blocks)target.searchParams.set('section',selected);if(advanced||(!blocks&&selected==='hero'))target.searchParams.set('advanced','1');else target.searchParams.delete('advanced');location.assign(target.href)}
  catch(e){status.textContent='Gagal: '+String(e.message).slice(0,200);buttons.forEach(b=>b.disabled=false);busy=false}
 });
 for(const other of document.querySelectorAll('form.inline'))other.addEventListener('submit',e=>{if(dirty&&!confirm('Perubahan belum tersimpan. Lanjutkan dengan versi tersimpan?')){e.preventDefault();return}if(other.action.endsWith('/unpublish')&&!confirm('Tarik halaman ini dari website publik?')){e.preventDefault();return}if(other.action.endsWith('/restore')&&!confirm('Pulihkan versi ini sebagai draft?')){e.preventDefault();return}dirty=false});
 window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=true}});
 ${INTERACTION_SCRIPT}
 ${CANVAS_STUDIO_SCRIPT}
 ${SETTINGS_SCRIPT}
 refresh();baseline=capture();history=[baseline];historyButtons();fit();new ResizeObserver(fit).observe(stage);window.addEventListener('resize',fit);update();
})();
`;
export function studioCanvas(){
 return '<aside class="canvas" aria-label="Kanvas visual"><div class="canvas-head"><div class="row"><button type="button" data-device="desktop" aria-pressed="true">Desktop</button><button type="button" data-device="tablet" aria-pressed="false">Tablet</button><button type="button" data-device="phone" aria-pressed="false">Ponsel</button></div><div class="row"><button type="button" id="zoom-out" aria-label="Perkecil">−</button><button type="button" id="zoom-fit">Pas</button><button type="button" id="zoom-in" aria-label="Perbesar">+</button><button type="button" id="studio-focus" aria-pressed="false">Fokus kanvas</button><button type="button" id="refresh-preview" aria-label="Perbarui preview">↻</button></div><small id="preview-status" role="status">Memuat…</small></div><div class="canvas-stage"><div class="canvas-viewport"><iframe id="studio-preview" title="Pratinjau draft" sandbox="allow-same-origin" referrerpolicy="no-referrer" data-size="desktop"></iframe></div></div><div class="canvas-foot"><span id="zoom-label"></span><span>Klik layer · klik ganda judul/teks</span></div></aside>';
}
