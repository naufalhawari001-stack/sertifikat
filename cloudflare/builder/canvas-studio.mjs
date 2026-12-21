export const CANVAS_STUDIO_CSS=`
.free-editor{border-top:1px solid #dce3ed;margin-top:16px;padding-top:12px}.free-editor h4{margin:12px 0 6px}.free-editor .free-row{display:flex;gap:6px;flex-wrap:wrap;align-items:center}.free-editor .free-row>*{flex:1;min-width:0}.free-editor .free-grid{display:grid;grid-template-columns:1fr 1fr;gap:6px}.free-editor .free-grid label{min-width:0}.free-editor input,.free-editor select,.free-editor textarea{width:100%;min-width:0}.free-editor .free-tree{display:grid;gap:3px;max-height:220px;overflow:auto;margin:8px 0}.free-editor .free-tree button{text-align:left;white-space:normal;background:#f3f6fa;color:#243247;border:1px solid #e3e9f1;min-height:32px}.free-editor .free-tree button[aria-current=true]{background:#e0eaff;border-color:#6097ec;color:#184fb6}.free-editor button{font-size:12px}.free-editor details{border:1px solid #e1e7ef;padding:8px;border-radius:8px;margin:10px 0}.free-editor .free-frame{border-bottom:1px solid #dce3ed;padding:6px 0}.free-editor .free-frame label{font-size:11px}.free-editor [hidden]{display:none!important}
.free-ruler{font-size:10px;display:flex;justify-content:space-between;margin:5px 0;color:#5c6c82}.free-track{display:grid;grid-template-columns:minmax(45px,35%) minmax(0,1fr);align-items:center;gap:4px;margin:4px 0}.free-track>button{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left;padding:5px;font-size:11px}.free-tracktime{height:24px;background:#e7edf5;position:relative;overflow:visible;border-radius:5px}.free-clip{position:absolute;top:5px;bottom:5px;background:#7698cf;border-radius:4px}.free-marker{position:absolute;top:6px;width:12px;height:12px;min-width:0!important;padding:0!important;border-radius:2px!important;background:#173b7a;transform:translateX(-50%) rotate(45deg);cursor:ew-resize;touch-action:none;z-index:2}.free-editor input[type=range]{padding:0;accent-color:#245df0}.free-editor .free-pill{background:#e7edf5;border-radius:4px;padding:4px 6px;color:#243247;font-size:11px}
`;
export const CANVAS_STUDIO_SCRIPT=String.raw`
 const canvasStudio=(()=>{
  const state=new WeakMap();
  const devices=['desktop','tablet','phone'],names={group:'Grup',text:'Teks',image:'Gambar',button:'Tombol',shape:'Bentuk',collection:'Koleksi CMS',instance:'Instans global'};
  const empty=()=>({height:{desktop:480,tablet:480,phone:560},nodes:[],breakpoints:{tablet:1024,phone:680},layouts:layoutSet()});
  const neutral=at=>({at,x:0,y:0,scale:1,rotate:0,opacity:1});
  const defaultMotion=()=>({trigger:'none',duration:800,delay:0,iterations:1,easing:'ease-out',direction:'normal',frames:[neutral(0),neutral(100)]});
  const field=c=>c===virtualCard?virtualField:c.querySelector('input[name$="_canvas"]');
  const device=()=>preview.dataset.size||'desktop';
  const inherited=(n,d)=>d==='desktop'?n.desktop:d==='tablet'?n.tablet||n.desktop:n.phone||n.tablet||n.desktop;
  const clamp=(v,min,max)=>Math.max(min,Math.min(max,Math.round(v*100)/100));
  let virtualCard=null,virtualField=null,symbolData=[];const current=()=>selected==='symbols'&&virtualCard?.isConnected?virtualCard:typeof selected==='string'||blockType(selected)!=='canvas'?null:selected;
  const canvasNodeId=()=>current()===virtualCard&&virtualCard?'block-0':nodeId();
  const limitFor=c=>c===virtualCard?12:32;
  function get(c){const f=field(c);let s=state.get(c);if(!s||s.raw!==f.value){let data;try{data=JSON.parse(f.value)||empty()}catch{data=empty()}if(!data.height||!Array.isArray(data.nodes))data=empty();s={raw:f.value,data,id:s?.id||'',device:device()};state.set(c,s)}return s}
  function commit(c,s,structural=true){field(c).value=JSON.stringify(s.data);s.raw=field(c).value;
   if(c===virtualCard){const v=symbolData.find(x=>x.id===activeSymbol)?.variants.find(x=>x.id===activeVariant);if(!v)return;v.nodes=s.data.nodes;v.height=s.data.height;v.layouts=s.data.layouts;form.elements.site_symbols.value=JSON.stringify(symbolData);symbolRaw=form.elements.site_symbols.value;const count=document.querySelector('[data-symbol-layer-count]');if(count)count.textContent=v.nodes.length+' layer · diperbarui setelah publikasi';}
   if(!structural)s.signature=s.raw+'|'+s.id+'|'+s.device;changed(structural)}
  function el(tag,props={},content=''){const e=document.createElement(tag);for(const [k,v] of Object.entries(props)){if(k==='class')e.className=v;else if(k==='value')e.value=v;else e.setAttribute(k,String(v))}if(content)e.textContent=content;return e}
  function button(label,fn,props={}){const b=el('button',{type:'button',class:'sub',...props},label);b.addEventListener('click',fn);return b}
  function row(...children){const d=el('div',{class:'free-row'});d.append(...children);return d}
  function grid(...children){const d=el('div',{class:'free-grid'});d.append(...children);return d}
  function input(label,value,opts,fn){const l=el('label',{},label),i=el('input',opts);i.value=value??'';i.addEventListener(opts.type==='number'||opts.type==='color'?'change':'input',()=>{if(opts.type==='number'){if(!i.checkValidity()){i.reportValidity();i.value=value;return}fn(Number(i.value))}else fn(i.value)});l.append(i);return l}
  function selectField(label,choices,value,fn,attr={}){const l=el('label',{},label),i=el('select',attr);for(const [v,t] of choices)i.append(el('option',{value:v},t));i.value=String(value??'');i.addEventListener('change',()=>fn(i.value));l.append(i);return l}
  function section(label,...children){const d=el('details',{open:''});d.append(el('summary',{},label),...children);return d}
  function descendants(data,id){const ids=new Set([id]);let more=true;while(more){more=false;for(const n of data.nodes){if(ids.has(n.parent)&&!ids.has(n.id)){ids.add(n.id);more=true}}}return ids}
  function depth(data,id){let d=0;while(id&&d<=32){d++;id=data.nodes.find(n=>n.id===id)?.parent||''}return d}
  function repaint(c){const s=get(c);s.signature='';paint()}
  function mutate(c,s,fn,structural=true){if(structural)record();fn();s.signature='';commit(c,s,structural)}
  const blankLayout=()=>({mode:'free',gap:12,padding:0,columns:3,align:'start',justify:'start',wrap:false,tokenGap:false});
  const layoutSet=()=>({desktop:blankLayout(),tablet:null,phone:null});
  const inheritedLayout=(target,d)=>{const l=target.layouts||layoutSet();return d==='desktop'?l.desktop||blankLayout():d==='tablet'?l.tablet||l.desktop||blankLayout():l.phone||l.tablet||l.desktop||blankLayout()};
  const id=(p='n')=>p+crypto.randomUUID().replace(/-/g,'').slice(0,16);
  const catalog=()=>{try{return JSON.parse(document.querySelector('#cms-binding-catalog')?.value||'{}')}catch{return {}}};
  const sourceNames={news:'Artikel',services:'Layanan',promos:'Promo',pages:'Halaman'};
  const sourceFields=(type)=>Object.entries(sourceNames).flatMap(([k,label])=>(type==='text'?['title','description','category','date']:type==='image'?['image']:['href']).map(f=>[k+'.'+f,label+' · '+({title:'Judul',description:'Deskripsi',category:'Kategori / periode',date:'Tanggal',image:'Gambar',href:'Tautan'}[f])]));
  const library=()=>{try{return JSON.parse(document.querySelector('#published-symbols')?.value||'[]')}catch{return []}};
  const copyKey='solusi-builder-component-v1';
  let activeSymbol='',activeVariant='',symbolRaw='',symbolSelection='';
  function getCopied(){try{const a=JSON.parse(sessionStorage.getItem(copyKey)||'null');return a&&Array.isArray(a.nodes)&&a.nodes.length>0&&a.nodes.length<=12&&!a.nodes.some(n=>n.type==='instance')?a:null}catch{return null}}
  function copyToLibrary(data,n){
   const nodes=data.nodes.filter(x=>descendants(data,n.id).has(x.id));
   if(nodes.length>12||nodes.some(x=>x.type==='instance')){alert('Komponen reusable maksimal 12 layer, tanpa instans komponen lain. Lepaskan instans terlebih dahulu.');return}
   const copy=JSON.parse(JSON.stringify(nodes));const root=copy.find(x=>x.id===n.id);root.parent='';root.desktop={x:0,y:0,w:100,h:100};root.tablet=null;root.phone=null;
   try{sessionStorage.setItem(copyKey,JSON.stringify({name:n.name,nodes:copy}));previewStatus.textContent='Layer tersalin. Impor di Pustaka komponen global.'}catch{alert('Penyimpanan browser tidak tersedia.')}
  }
  function canInsert(c,s){return s.data.nodes.length<32&&s.data.nodes.filter(x=>x.type==='instance').length<8}
  function insertInstance(c,s,symbol,variant){
   if(!canInsert(c,s)||!symbol||!variant)return;
   const parentNode=s.data.nodes.find(x=>x.id===s.id),parent=parentNode?.type==='group'&&depth(s.data,parentNode.id)<=4?parentNode.id:parentNode?.parent||'';
   const d={id:id(),type:'instance',parent,name:symbol.name+' · '+variant.name,text:'',image:'',href:'',desktop:{x:5,y:5,w:75,h:65},tablet:null,phone:null,background:'#ffffff',transparent:true,color:'#172b52',font:24,weight:600,align:'left',radius:0,rotation:0,opacity:1,motion:defaultMotion(),component:symbol.id,variant:variant.id,snapshot:JSON.parse(JSON.stringify(variant.nodes)),snapshotLayout:variant.layouts||layoutSet()};
   mutate(c,s,()=>{s.data.nodes.push(d);s.id=d.id});
  }
  function cloneNodesInto(c,s,copied,parent=''){
   if(!copied||s.data.nodes.length+copied.nodes.length>limitFor(c))return alert('Batas layer kanvas tercapai.');
   const temp={nodes:copied.nodes};if(Math.max(...temp.nodes.map(n=>depth(temp,n.id)))+depth(s.data,parent)>5)return alert('Batas nesting tercapai.');
   const map=new Map(copied.nodes.map(n=>[n.id,id()]));
   const inserted=JSON.parse(JSON.stringify(copied.nodes)).map(n=>({...n,id:map.get(n.id),parent:map.get(n.parent)||parent,interaction:n.interaction?{...n.interaction,target:map.get(n.interaction.target)||''}:undefined}));
   mutate(c,s,()=>{s.data.nodes.push(...inserted);s.id=inserted.find(n=>n.parent===parent)?.id||''})
  }
  function layoutControls(c,s,target,d,label){
   const l=inheritedLayout(target,d),change=(k,v)=>mutate(c,s,()=>{target.layouts=target.layouts||layoutSet();target.layouts[d]={...inheritedLayout(target,d),[k]:v}},k==='mode');
   const num=(label,k,min,max)=>input(label,l[k],{type:'number',min,max,step:1,'data-layout-field':k},v=>change(k,v));
   const panel=section(label,selectField('Mode layout',[['free','Posisi bebas'],['row','Flex horizontal'],['column','Flex vertikal'],['grid','CSS Grid']],l.mode,v=>change('mode',v),{'data-layout-mode':''}));
   if(l.mode!=='free')panel.append(grid(num('Gap (px)','gap',0,80),num('Padding (px)','padding',0,80)),selectField('Gap memakai token',[['false','Tidak'],['true','Ya']],String(l.tokenGap),v=>change('tokenGap',v==='true')));
   if(l.mode==='grid')panel.append(num('Kolom','columns',1,6));
   if(l.mode==='row'||l.mode==='column')panel.append(selectField('Wrap',[['false','Tidak'],['true','Ya']],String(l.wrap),v=>change('wrap',v==='true')),selectField('Distribusi',[['start','Awal'],['center','Tengah'],['end','Akhir'],['between','Space between']],l.justify,v=>change('justify',v)));
   if(l.mode!=='free')panel.append(selectField('Alignment',[['start','Awal'],['center','Tengah'],['end','Akhir'],['stretch','Stretch']],l.align,v=>change('align',v)));
   if(d!=='desktop')panel.append(button('Reset layout breakpoint',()=>mutate(c,s,()=>{target.layouts=target.layouts||layoutSet();target.layouts[d]=null})));
   panel.dataset.layoutEditor=target===s.data?'root':'group';return panel;
  }
  function globalPaint(){
   const root=document.querySelector('#global-symbol-editor'),f=form.elements.site_symbols;if(!root||!f)return;
   const selection=activeSymbol+'|'+activeVariant;
   if(symbolRaw===f.value&&symbolSelection===selection)return;
   symbolRaw=f.value;symbolSelection=selection;let data;try{data=JSON.parse(f.value)}catch{data=[]}symbolData=data;virtualCard=null;virtualField=null;
   const selected=data.find(x=>x.id===activeSymbol),variant=selected?.variants.find(x=>x.id===activeVariant);
   const save=(repaint=true)=>{record();f.value=JSON.stringify(data);if(repaint)symbolRaw='';else symbolRaw=f.value;changed(true)};
   const copied=getCopied();
   const importNew=()=>{const copied=getCopied();if(!copied){alert('Salin layer dari halaman kanvas terlebih dahulu.');return}if(data.length>=12){alert('Pustaka penuh (maksimal 12 komponen).');return}const x={id:id('c'),name:copied.name||'Komponen',archived:false,variants:[{id:id('v'),name:'Default',nodes:copied.nodes}]};data.push(x);activeSymbol=x.id;activeVariant=x.variants[0].id;save()};
   const createNew=()=>{if(data.length>=12)return alert('Maksimal 12 komponen global.');const group={id:id(),type:'group',parent:'',name:'Frame',desktop:{x:0,y:0,w:100,h:100},tablet:null,phone:null,text:'',background:'#ffffff',transparent:true,color:'#172b52',radius:0,font:24,weight:600,align:'left',opacity:1,rotation:0,motion:defaultMotion(),layouts:layoutSet(),tokens:{},binding:{},interaction:{event:'none',target:'',action:'play'}};const x={id:id('c'),name:'Komponen baru',archived:false,variants:[{id:id('v'),name:'Default',nodes:[group],height:{desktop:480,tablet:480,phone:560},layouts:layoutSet()}]};data.push(x);activeSymbol=x.id;activeVariant=x.variants[0].id;save()};
   root.replaceChildren(button('+ Komponen baru',createNew,{'data-symbol-create':''}),button('Impor layer sebagai komponen' ,importNew,{'data-symbol-import':''}),el('small',{},copied?'Layer tersalin: '+copied.name:'Salin layer pada editor halaman terlebih dahulu.'));
   const list=el('div',{class:'free-tree'});
   for(const x of data)list.append(button(x.name+(x.archived?' · Arsip':''),()=>{activeSymbol=x.id;activeVariant=x.variants[0].id;globalPaint();paint();update()},{'data-symbol-id':x.id,'aria-current':String(x.id===activeSymbol)}));
   root.append(list);if(!selected)return;
   root.append(input('Nama komponen',selected.name,{maxlength:80,'data-symbol-name':''},v=>{selected.name=v;save(false);const b=list.querySelector('[data-symbol-id="'+selected.id+'"]');if(b)b.textContent=v+(selected.archived?' · Arsip':'')}),selectField('Status pustaka',[['false','Aktif'],['true','Arsip (instans lama tetap ada)']],String(selected.archived),v=>{selected.archived=v==='true';save()}),selectField('Varian',selected.variants.map(v=>[v.id,v.name]),activeVariant,v=>{activeVariant=v;globalPaint();paint();update()},{'data-symbol-variant':''}));
   if(!variant)return;
   root.append(input('Nama varian',variant.name,{maxlength:60,'data-variant-name':''},v=>{variant.name=v;save(false)}),el('small',{'data-symbol-layer-count':''},variant.nodes.length+' layer · perubahan berlaku pada instans setelah diterbitkan.'));
   root.append(row(button('Duplikat varian',()=>{if(selected.variants.length>=4){alert('Maksimal 4 varian.');return}const v={...JSON.parse(JSON.stringify(variant)),id:id('v'),name:variant.name+' salinan'};selected.variants.push(v);activeVariant=v.id;save()},{'data-symbol-duplicate':''}),button('Impor varian baru',()=>{const cp=getCopied();if(!cp||selected.variants.length>=4){alert('Salin layer atau kurangi jumlah varian.');return}const v={id:id('v'),name:cp.name||'Varian',nodes:cp.nodes};selected.variants.push(v);activeVariant=v.id;save()},{'data-symbol-variant-import':''})));
   root.append(button('Ganti isi varian dari layer tersalin',()=>{const cp=getCopied();if(!cp||!confirm('Ganti isi varian? Instans akan mengikuti setelah desain global diterbitkan.'))return;variant.nodes=cp.nodes;save()},{'data-symbol-replace':''}),button('Salin varian ke kanvas halaman',()=>{try{sessionStorage.setItem(copyKey,JSON.stringify({name:selected.name+' · '+variant.name,nodes:variant.nodes}));previewStatus.textContent='Varian tersalin. Gunakan Impor layer di kanvas halaman.'}catch{alert('Penyimpanan browser tidak tersedia.')}},{'data-symbol-copy':''}),button('Pratinjau varian',update,{'data-symbol-preview':''}));
   virtualCard=el('div',{'data-variant-canvas':''});virtualField=el('input',{type:'hidden'});virtualField.value=JSON.stringify({height:variant.height||{desktop:480,tablet:480,phone:560},layouts:variant.layouts||layoutSet(),nodes:variant.nodes,breakpoints:{tablet:1024,phone:680}});virtualCard.append(el('h3',{},'Editor visual · '+variant.name),el('div',{'data-canvas-editor':'',class:'free-editor'}));root.append(virtualCard);
   
  }
  function viewportWidth(){
   const defaults={desktop:1280,tablet:768,phone:390},c=current();if(!c)return defaults[device()]||1280;
   const b=get(c).data.breakpoints||{tablet:1024,phone:680};
   return device()==='desktop'?Math.max(1280,b.tablet+1):device()==='tablet'?Math.max(b.phone+1,Math.min(768,b.tablet)):Math.min(390,b.phone);
  }
  function previewBody(){const data=new URLSearchParams(new FormData(form));if(selected==='symbols'&&activeSymbol&&activeVariant)data.set('preview_symbol',activeSymbol+':'+activeVariant);return data}
  function findPreviewNode(n){try{return preview.contentDocument.querySelector('[data-studio-node="'+canvasNodeId()+'"] [data-canvas-node="'+n.id+'"]')}catch{return null}}
  function timeline(c,s){
   const data=s.data,tracks=data.nodes.filter(n=>n.motion&&n.motion.trigger!=='none'),end=Math.max(1000,...tracks.map(n=>n.motion.delay+n.motion.duration*n.motion.iterations)),panel=section('Timeline animasi');
   panel.dataset.timeline='';const ruler=el('div',{class:'free-ruler'},'0 ms'),endLabel=el('span',{},Math.round(end)+' ms');ruler.append(endLabel);panel.append(ruler);
   if(!tracks.length)panel.append(el('small',{},'Aktifkan pemicu animasi pada layer untuk membuat track.'));
   for(const n of tracks){
    const bar=el('div',{class:'free-track'}),title=button(n.name,()=>{s.id=n.id;s.signature='';paint()},{'data-track-node':n.id});
    const track=el('div',{class:'free-tracktime'}),clip=el('div',{class:'free-clip'});clip.style.left=n.motion.delay/end*100+'%';clip.style.width=n.motion.duration*n.motion.iterations/end*100+'%';
    track.append(clip);bar.append(title,track);panel.append(bar);
    for(const f of n.motion.frames||[]){
     const marker=el('button',{type:'button',class:'free-marker','aria-label':'Keyframe '+f.at+'%','data-timeline-marker':f.at});marker.style.left=(n.motion.delay+n.motion.duration*f.at/100)/end*100+'%';track.append(marker);
     marker.addEventListener('click',()=>{s.id=n.id;s.signature='';paint()});
     if(f.at===0||f.at===100)continue;
     marker.addEventListener('pointerdown',e=>{e.preventDefault();const b=track.getBoundingClientRect();if(!b.width)return;try{marker.setPointerCapture(e.pointerId)}catch{}let next=f.at;const move=e=>{next=clamp(((e.clientX-b.left)/b.width*end-n.motion.delay)/n.motion.duration*100,1,99);next=Math.round(next);marker.style.left=(n.motion.delay+n.motion.duration*next/100)/end*100+'%'};const finish=()=>{marker.removeEventListener('pointermove',move);marker.removeEventListener('pointerup',finish);marker.removeEventListener('pointercancel',finish);if(next!==f.at&&!n.motion.frames.some(x=>x!==f&&x.at===next))mutate(c,s,()=>{f.at=next;n.motion.frames.sort((a,b)=>a.at-b.at);s.id=n.id})};marker.addEventListener('pointermove',move);marker.addEventListener('pointerup',finish);marker.addEventListener('pointercancel',finish)});
    }
   }
   const scrub=el('input',{type:'range',min:0,max:end,step:10,value:0,'aria-label':'Playhead timeline','data-timeline-scrub':''}),time=el('small',{},'0 ms');
   const stop=()=>{for(const n of tracks){const node=findPreviewNode(n);if(node)node.classList.remove('motion-test')}};
   scrub.addEventListener('input',()=>{time.textContent=scrub.value+' ms';for(const n of tracks){const node=findPreviewNode(n);if(!node)continue;node.classList.add('motion-test');const motion=node.querySelector(':scope > .free-motion');for(const a of motion?.getAnimations()||[]){a.pause();a.currentTime=Number(scrub.value)}}});
   panel.append(scrub,time,row(button('▶ Putar semua',()=>{stop();for(const n of tracks){const node=findPreviewNode(n);if(node){void node.offsetWidth;node.classList.add('motion-test');for(const a of node.querySelector(':scope > .free-motion')?.getAnimations()||[])a.play()}}},{'data-timeline-play':''}),button('Reset',()=>{stop();scrub.value=0;time.textContent='0 ms'},{'data-timeline-reset':''})));return panel
  }

  function add(c,s,type){if(s.data.nodes.length>=limitFor(c)||type==='instance')return;const n=s.data.nodes.find(n=>n.id===s.id),parent=n?.type==='group'&&depth(s.data,n.id)<=4?n.id:n?.parent||'';const d={id:'n'+crypto.randomUUID().replace(/-/g,'').slice(0,16),type,parent,name:names[type],text:type==='text'?'Teks baru':type==='button'?'Tombol':'',image:'',href:'',desktop:{x:5,y:5,w:type==='group'?75:40,h:type==='group'?65:22},tablet:null,phone:null,background:'#172b52',transparent:['group','text','image'].includes(type),color:type==='button'?'#ffffff':'#172b52',font:24,weight:600,align:'left',radius:0,rotation:0,opacity:1,motion:defaultMotion(),...(type==='collection'?{collection:{limit:3,columns:2,image:true,description:true}}:{}),...(type==='group'?{layouts:layoutSet()}:{}),tokens:{},binding:{},interaction:{event:'none',action:'play',target:''},hiddenInitially:false};mutate(c,s,()=>{s.data.nodes.push(d);s.id=d.id})}
  function picked(){const c=current();try{const doc=preview.contentDocument;if(!doc)return;for(const n of doc.querySelectorAll('[data-canvas-node]')){const match=c&&n.closest('[data-studio-node]')?.dataset.studioNode===canvasNodeId()&&n.dataset.canvasNode===get(c).id;n.dataset.picked=match?'1':'0'}}catch{}}
  function paint(){
   if(selected==='symbols')globalPaint();const c=current();if(!c){picked();return}const s=get(c),root=c.querySelector('[data-canvas-editor]');if(!root)return;
   if(s.device!==device()){s.device=device();s.signature=''}
   if(!s.data.nodes.some(n=>n.id===s.id))s.id='';
   const sig=s.raw+'|'+s.id+'|'+s.device;if(s.signature===sig){picked();return}s.signature=sig;
   const data=s.data,n=data.nodes.find(n=>n.id===s.id),d=device(),num=(label,v,min,max,step,fn,attrs={})=>input(label,v,{type:'number',min,max,step,...attrs},fn);
   const type=el('select',{'data-canvas-add-type':''});for(const [v,t] of Object.entries(names).filter(([v])=>v!=='instance'))type.append(el('option',{value:v},t));type.value='text';
   const tree=el('div',{class:'free-tree','data-canvas-tree':''});
   function renderTree(parent,level){for(const node of data.nodes.filter(n=>n.parent===parent)){tree.append(button((level?'↳ '.repeat(level):'')+node.name+' · '+names[node.type],()=>{s.id=node.id;s.signature='';paint()},{'data-layer-id':node.id,'aria-current':String(node.id===s.id)}));renderTree(node.id,level+1)}}
   tree.append(button('Kanvas / root',()=>{s.id='';s.signature='';paint()},{'aria-current':String(!s.id),'data-canvas-root':''}));renderTree('',0);
   const filter=el('input',{type:'search',placeholder:'Cari layer…','aria-label':'Cari layer','data-layer-search':''});filter.addEventListener('input',()=>{const q=filter.value.toLowerCase().trim();for(const b of tree.querySelectorAll('[data-layer-id]'))b.hidden=!!q&&!b.textContent.toLowerCase().includes(q)});
   root.replaceChildren(el('h4',{},'Kanvas bebas'),el('small',{},'Pilih grup untuk menambahkan anak. Geser layer atau tarik sudut kanan bawah di pratinjau.'),row(type,button('+ Layer',()=>add(c,s,type.value),{'data-canvas-add':''})),filter,tree,el('small',{},data.nodes.length+' / '+limitFor(c)+' layer · '+({desktop:'Desktop',tablet:'Tablet',phone:'Ponsel'}[d])),num(c===virtualCard?'Tinggi pratinjau (px)':'Tinggi kanvas (px)',data.height[d],160,1800,1,v=>mutate(c,s,()=>data.height[d]=v),{'data-canvas-height':''}));
   const bp=data.breakpoints||{tablet:1024,phone:680};
   const breakPanel=section('Breakpoint kustom',grid(num('Tablet max (px)',bp.tablet,640,1600,1,v=>mutate(c,s,()=>data.breakpoints={tablet:v,phone:Math.min(bp.phone,v-40)}),{'data-breakpoint-tablet':''}),num('Ponsel max (px)',bp.phone,320,Math.min(900,bp.tablet-40),1,v=>mutate(c,s,()=>data.breakpoints={...bp,phone:v}),{'data-breakpoint-phone':''})));breakPanel.open=s.openBreakpoint===true;breakPanel.addEventListener('toggle',()=>s.openBreakpoint=breakPanel.open);if(c!==virtualCard)root.append(breakPanel);
   const global=library().filter(x=>!x.archived),opts=global.flatMap(x=>x.variants.map(v=>[x.id+':'+v.id,x.name+' · '+v.name])),insert=el('select',{'data-insert-symbol':''});for(const [v,t] of opts)insert.append(el('option',{value:v},t));
   const libPanel=section('Komponen reusable',opts.length?row(insert,button('Sisipkan',()=>{const [sid,vid]=insert.value.split(':');const a=global.find(x=>x.id===sid);insertInstance(c,s,a,a?.variants.find(v=>v.id===vid))},{'data-insert-symbol-btn':''})):el('small',{},'Belum ada komponen global yang terbit.'),button('Impor layer tersalin',()=>{const cp=getCopied();if(!cp)return alert('Tidak ada layer tersalin.');cloneNodesInto(c,s,cp,n?.type==='group'?n.id:'')},{'data-import-copied':''}),el('a',{href:'/admin/cms/builder/edit?key=site&section=symbols'},'Kelola pustaka global ↗'));libPanel.open=s.openLibrary===true;libPanel.addEventListener('toggle',()=>s.openLibrary=libPanel.open);
   if(c!==virtualCard)root.append(libPanel);
   if(!n){const l=layoutControls(c,s,data,d,'Layout kanvas');root.append(l);root.append(timeline(c,s));picked();return}

   const sub=descendants(data,n.id),parents=[['','Kanvas / root'],...data.nodes.filter(x=>x.type==='group'&&!sub.has(x.id)&&depth(data,x.id)+Math.max(...data.nodes.filter(q=>sub.has(q.id)).map(q=>depth(data,q.id)-depth(data,n.id)))<=4).map(x=>[x.id,x.name])];
   const set=(key,v)=>{mutate(c,s,()=>n[key]=v,['parent','tablet','phone'].includes(key));if(key==='name'){const b=root.querySelector('[data-layer-id="'+n.id+'"]');if(b)b.textContent='↳ '.repeat(depth(data,n.id)-1)+v+' · '+names[n.type]}},r=inherited(n,d),setRect=(k,v)=>mutate(c,s,()=>{const x={...inherited(n,d),[k]:v};x.x=clamp(x.x,0,100-x.w);x.y=clamp(x.y,0,100-x.h);n[d]=x;for(const i of root.querySelectorAll('[data-canvas-rect]'))i.value=x[i.dataset.canvasRect]},false),motion=n.motion||defaultMotion();n.motion=motion;
   root.append(input('Nama layer',n.name,{maxlength:80,'data-canvas-name':''},v=>set('name',v)),selectField('Induk',parents,n.parent,v=>set('parent',v),{'data-canvas-parent':''}));
   const move=dir=>{const sib=data.nodes.filter(q=>q.parent===n.parent),i=sib.indexOf(n),other=sib[i+dir];if(!other)return;mutate(c,s,()=>{const a=data.nodes.indexOf(n),b=data.nodes.indexOf(other);[data.nodes[a],data.nodes[b]]=[data.nodes[b],data.nodes[a]]})};
   root.append(row(button('Belakang',()=>move(-1)),button('Depan',()=>move(1))),row(button('Duplikat',()=>{if(data.nodes.length+sub.size>limitFor(c))return alert('Batas layer tercapai.');mutate(c,s,()=>{const map=new Map([...sub].map(id=>[id,'n'+crypto.randomUUID().replace(/-/g,'').slice(0,16)]));data.nodes.push(...data.nodes.filter(q=>sub.has(q.id)).map(q=>({...JSON.parse(JSON.stringify(q)),id:map.get(q.id),parent:map.get(q.parent)||q.parent,interaction:q.interaction?{...q.interaction,target:map.get(q.interaction.target)||q.interaction.target}:undefined})));s.id=map.get(n.id)})}),button('Hapus',()=>{if(c===virtualCard&&sub.size===data.nodes.length)return alert('Varian harus memiliki minimal satu layer.');if(!confirm('Hapus layer dan seluruh anaknya?'))return;mutate(c,s,()=>{data.nodes=data.nodes.filter(q=>!sub.has(q.id));s.id=n.parent})},{class:'ss-danger'})));
   const geometry=section('Posisi & ukuran (%)',grid(...[['x','X',0,98],['y','Y',0,98],['w','Lebar',2,100],['h','Tinggi',2,100]].map(([k,l,a,b])=>num(l,r[k],a,b,.01,v=>setRect(k,v),{'data-canvas-rect':k}))));
   if(d!=='desktop')geometry.append(button('Ikuti breakpoint sebelumnya',()=>set(d,null),{'data-canvas-inherit':''}));
   const parentLayout=inheritedLayout(data.nodes.find(x=>x.id===n.parent)||data,d);
   if(parentLayout.mode!=='free')geometry.append(el('small',{},'Posisi ditentukan auto layout; gunakan urutan layer dan lebar/tinggi. Grid mengisi sel secara otomatis.'));
   root.append(geometry);
   if(n.type==='group')root.append(layoutControls(c,s,n,d,'Auto layout grup'));
   if(n.type==='instance'){
    const symbol=library().find(x=>x.id===n.component),choices=(symbol?.variants||[]).map(v=>[v.id,v.name]);if(!choices.some(x=>x[0]===n.variant))choices.push([n.variant,'Varian cadangan']);
    root.append(section('Instans komponen',el('small',{},symbol?.name||'Menggunakan salinan cadangan'),selectField('Varian komponen',choices,n.variant,v=>{const a=symbol?.variants.find(x=>x.id===v);if(a)mutate(c,s,()=>{n.variant=v;n.snapshot=JSON.parse(JSON.stringify(a.nodes));n.snapshotLayout=a.layouts||layoutSet()})},{'data-instance-variant':''}),button('Lepaskan instans menjadi grup',()=>{const nodes=JSON.parse(JSON.stringify(symbol?.variants.find(v=>v.id===n.variant)?.nodes||n.snapshot)),tmp={nodes};if(data.nodes.length+nodes.length>32||Math.max(...nodes.map(x=>depth(tmp,x.id)))+depth(data,n.id)>5)return alert('Batas layer atau nesting tercapai.');mutate(c,s,()=>{const map=new Map(nodes.map(x=>[x.id,id()]));n.type='group';n.layouts=symbol?.variants.find(v=>v.id===n.variant)?.layouts||n.snapshotLayout||layoutSet();delete n.snapshotLayout;delete n.component;delete n.variant;delete n.snapshot;data.nodes.push(...nodes.map(x=>({...x,id:map.get(x.id),parent:map.get(x.parent)||n.id,interaction:x.interaction?{...x.interaction,target:map.get(x.interaction.target)||''}:undefined})))})},{'data-instance-detach':''})));
   }else if(c!==virtualCard)root.append(button('Salin layer ke pustaka global',()=>copyToLibrary(data,n),{'data-copy-symbol':''}));
   if(n.type==='collection'){
    const x={source:'news',sort:'newest',category:'',search:'',limit:3,columns:2,image:true,description:true,...n.collection},put=(k,v)=>mutate(c,s,()=>{n.collection={...x,...n.collection,[k]:v};if(k==='source')n.collection.category=''},k==='source');
    root.append(section('Koleksi CMS · konten publik',selectField('Jenis koleksi',Object.entries(sourceNames),x.source,v=>put('source',v),{'data-collection-source':''}),selectField('Urutan',[['newest','Terbaru'],['oldest','Terlama'],['title-asc','Judul A–Z'],['title-desc','Judul Z–A']],x.sort,v=>put('sort',v),{'data-collection-sort':''}),selectField('Kategori / periode',[['','Semua'],...Array.from(new Set((catalog()[x.source]||[]).map(v=>v.category).filter(Boolean))).map(v=>[v,v]),...(x.category&&!(catalog()[x.source]||[]).some(v=>v.category===x.category)?[[x.category,x.category]]:[])],x.category,v=>put('category',v),{'data-collection-category':''}),input('Filter kata kunci',x.search,{maxlength:120,'data-collection-search':''},v=>put('search',v)),grid(num('Jumlah item',x.limit,1,12,1,v=>put('limit',v),{'data-collection-limit':''}),num('Kolom',x.columns,1,3,1,v=>put('columns',v),{'data-collection-columns':''})),selectField('Gambar',[['true','Tampilkan'],['false','Sembunyikan']],String(x.image),v=>put('image',v==='true')),selectField('Ringkasan',[['true','Tampilkan'],['false','Sembunyikan']],String(x.description),v=>put('description',v==='true')),el('small',{},'Mengikuti konten terbit dari D1; draft dan data peserta tidak disertakan.')));
   }

   if(['text','button','image'].includes(n.type)){const l=el('label',{},n.type==='image'?'Teks alternatif':'Isi teks'),a=el('textarea',{rows:3,maxlength:2000,'data-canvas-text':''});a.value=n.text;a.addEventListener('input',()=>set('text',a.value));l.append(a);root.append(l)}
   if(n.type==='button')root.append(input('URL tujuan',n.href,{maxlength:500,placeholder:'/kontak atau https://…','data-canvas-href':''},v=>set('href',v)));
   if(n.type==='image'){
    const opts=[['','Tanpa gambar'],...Array.from(document.querySelector('#canvas-media-options')?.content.querySelectorAll('option')||[]).map(o=>[o.value,o.textContent])];if(n.image&&!opts.some(o=>o[0]===n.image))opts.push([n.image,'Gambar tersimpan']);root.append(selectField('Media',opts,n.image,v=>set('image',v),{'data-canvas-image':''}));
   }
   root.append(section('Gaya visual',grid(input('Warna latar',n.background,{type:'color'},v=>set('background',v)),input('Warna teks',n.color,{type:'color'},v=>set('color',v))),selectField('Latar',['true','false'].map(v=>[v,v==='true'?'Transparan':'Warna solid']),String(n.transparent),v=>set('transparent',v==='true')),grid(num('Radius (px)',n.radius,0,100,1,v=>set('radius',v)),num('Rotasi (°)',n.rotation,-180,180,1,v=>set('rotation',v)),num('Font (px)',n.font,10,96,1,v=>set('font',v)),num('Opasitas',n.opacity,0,1,.01,v=>set('opacity',v))),selectField('Ketebalan',[400,500,600,700,800].map(x=>[x,x]),n.weight,v=>set('weight',Number(v))),selectField('Perataan',[['left','Kiri'],['center','Tengah'],['right','Kanan']],n.align,v=>set('align',v))));
   const choices=[['','Manual'],['page.title','Judul halaman'],['page.description','Deskripsi halaman'],['page.hero.title','Judul hero'],['site.brand','Nama website'],['site.headerNote','Pengumuman global'],...sourceFields('text')];
   const bind=n.binding||{},setBind=(k,v)=>mutate(c,s,()=>{const old=n.binding?.[k]||'';n.binding={...(n.binding||{}),[k]:v};if(k!=='record'&&old.split('.')[0]!==v.split('.')[0])n.binding.record=''},k!=='record');
   const bindingSource=[bind.text,bind.image,bind.href].filter(Boolean).map(v=>v.split('.')[0]).find(k=>Object.hasOwn(sourceNames,k));
   if(['text','button','image'].includes(n.type)){const panel=section('Binding data CMS',selectField('Sumber teks',choices,bind.text||'',v=>setBind('text',v),{'data-bind-text':''}));if(n.type==='image')panel.append(selectField('Sumber gambar',[['','Manual'],['page.ogImage','Open Graph halaman'],['page.hero.image','Hero halaman'],['site.logo','Logo global'],...sourceFields('image')],bind.image||'',v=>setBind('image',v),{'data-bind-image':''}));if(n.type==='button')panel.append(selectField('Sumber tautan',[['','Manual'],['page.hero.button.href','Tautan hero'],['page.route','URL halaman'],...sourceFields('href')],bind.href||'',v=>setBind('href',v),{'data-bind-href':''}));if(bindingSource){const items=catalog()[bindingSource]||[],choices=[['','Otomatis · terbaru'],...items.map(x=>[x.slug,x.title])];if(bind.record&&!items.some(x=>x.slug===bind.record))choices.push([bind.record,'Record tersimpan · tidak tersedia']);panel.append(selectField('Record '+sourceNames[bindingSource],choices,bind.record||'',v=>setBind('record',v),{'data-binding-record':''}));}root.append(panel)}
   const tokenChoices=[['','Warna sendiri'],['primary','Utama'],['accent','Aksen'],['surface','Permukaan'],['ink','Teks'],['muted','Sekunder'],['highlight','Sorotan']],tk=n.tokens||{},setTk=(k,v)=>mutate(c,s,()=>n.tokens={...(n.tokens||{}),[k]:v},false);
   root.append(section('Token desain',selectField('Token warna latar',tokenChoices,tk.background||'',v=>{mutate(c,s,()=>{n.tokens={...(n.tokens||{}),background:v};if(v)n.transparent=false})},{'data-token-background':''}),selectField('Token warna teks',tokenChoices,tk.color||'',v=>setTk('color',v),{'data-token-color':''}),selectField('Token radius',[['false','Manual'],['true','Global']],String(!!tk.radius),v=>setTk('radius',v==='true')),selectField('Token ukuran font',[['false','Manual'],['true','Global']],String(!!tk.font),v=>setTk('font',v==='true'))));
   const it=n.interaction||{event:'none',action:'play',target:''},setIt=(k,v)=>mutate(c,s,()=>n.interaction={...(n.interaction||it),[k]:v},false);
   const ip=section('Interaksi antarlayer',selectField('Pemicu',[['none','Mati'],['click','Klik / Enter / Spasi'],['hover','Hover'],['focus','Fokus']],it.event,v=>setIt('event',v),{'data-interaction-event-field':''}),selectField('Target',[['','Pilih layer'],...data.nodes.filter(x=>x.id!==n.id).map(x=>[x.id,x.name])],it.target,v=>setIt('target',v),{'data-interaction-target-field':''}),selectField('Aksi',[['play','Putar animasi target'],['toggle','Tukar tampil/sembunyi'],['show','Tampilkan'],['hide','Sembunyikan']],it.action,v=>setIt('action',v),{'data-interaction-action-field':''}),selectField('Awalnya tersembunyi',[['false','Tidak'],['true','Ya (publik)']],String(!!n.hiddenInitially),v=>set('hiddenInitially',v==='true'),{'data-hidden-field':''}),button('Uji interaksi',()=>{const source=findPreviewNode(n);if(source){const scope=source.closest('.free-canvas');if(scope&&!scope.dataset.interactionReady){scope.querySelectorAll('[data-start-hidden="1"]').forEach(x=>x.hidden=true);scope.dataset.interactionReady='1'}if(!applyCanvasInteraction(source))previewStatus.textContent='Pilih pemicu dan target yang valid.'}},{'data-interaction-test':''}),button('Tampilkan semua untuk edit',()=>{try{preview.contentDocument.querySelectorAll('.free-node').forEach(x=>{x.hidden=false;x.classList.remove('motion-test')});preview.contentDocument.querySelectorAll('.free-canvas').forEach(x=>delete x.dataset.interactionReady)}catch{}},{'data-interaction-reset':''}));root.append(ip);
   const sm=(k,v)=>{mutate(c,s,()=>motion[k]=v,false);const old=root.querySelector('[data-timeline]');if(old)old.replaceWith(timeline(c,s))};
   const anim=section('Animasi & keyframes',selectField('Pemicu',[['none','Mati'],['load','Saat dimuat'],['hover','Saat hover / fokus'],['scroll','Saat terlihat'],['interaction','Dipicu layer lain']],motion.trigger,v=>sm('trigger',v),{'data-canvas-trigger':''}),grid(num('Durasi (ms)',motion.duration,100,10000,1,v=>sm('duration',v)),num('Delay (ms)',motion.delay,0,5000,1,v=>sm('delay',v)),num('Pengulangan',motion.iterations,1,10,1,v=>sm('iterations',v))),selectField('Easing',['linear','ease','ease-in','ease-out','ease-in-out','cubic-bezier(0.22,1,0.36,1)'].map(v=>[v,v]),motion.easing,v=>sm('easing',v)),selectField('Arah',['normal','alternate','reverse','alternate-reverse'].map(v=>[v,v]),motion.direction,v=>sm('direction',v)));
   const preset=(kind)=>mutate(c,s,()=>{motion.trigger='load';motion.frames=kind==='fade'?[{...neutral(0),opacity:0,y:30},neutral(100)]:kind==='bounce'?[{...neutral(0),scale:.5,opacity:0},{...neutral(65),scale:1.15},neutral(100)]:[neutral(0),{...neutral(50),rotate:10,y:-20},neutral(100)]});
   anim.append(row(button('Fade',()=>preset('fade')),button('Pop',()=>preset('bounce')),button('Float',()=>preset('float'))));
   const frames=motion.frames||[neutral(0),neutral(100)];motion.frames=frames;
   frames.sort((a,b)=>a.at-b.at).forEach((f,i)=>{
    const box=el('div',{class:'free-frame','data-keyframe':i});const edit=(k,v)=>mutate(c,s,()=>{if(k==='at'&&frames.some(x=>x!==f&&x.at===v))return;f[k]=v},k==='at');
    box.append(grid(num('Waktu (%)',f.at,0,100,1,v=>edit('at',v),{...(f.at===0||f.at===100?{disabled:''}:{}),'data-keyframe-time':''}),num('Opasitas',f.opacity,0,1,.01,v=>edit('opacity',v)),num('Geser X (px)',f.x,-300,300,1,v=>edit('x',v)),num('Geser Y (px)',f.y,-300,300,1,v=>edit('y',v)),num('Skala',f.scale,.1,3,.01,v=>edit('scale',v)),num('Rotasi (°)',f.rotate,-720,720,1,v=>edit('rotate',v))));if(f.at!==0&&f.at!==100)box.append(button('Hapus keyframe',()=>mutate(c,s,()=>motion.frames=frames.filter(x=>x!==f))));anim.append(box)
   });
   anim.append(row(button('+ Keyframe',()=>{if(frames.length>=8)return;let at=50;while(frames.some(x=>x.at===at)&&at<100)at++;if(at<100)mutate(c,s,()=>frames.push(neutral(at)))},{'data-canvas-keyframe':''}),button('▶ Putar',()=>{try{const node=preview.contentDocument.querySelector('[data-studio-node="'+canvasNodeId()+'"] [data-canvas-node="'+n.id+'"]');if(node){node.classList.remove('motion-test');void node.offsetWidth;node.classList.add('motion-test')}}catch{}},{'data-canvas-play':''})));
   root.append(anim,timeline(c,s));picked()
  }
  function connect(doc){
   doc.addEventListener('pointerdown',event=>{
    const node=event.target.closest('[data-canvas-node]');if(!node||event.button!==0||busy)return;
    const block=node.closest('[data-studio-node]');if(!block)return;const card=selected==='symbols'&&block.dataset.studioNode==='block-0'?current():cards()[Number(block.dataset.studioNode.slice(6))];if(!card||card!==virtualCard&&blockType(card)!=='canvas')return;
    event.preventDefault();event.stopPropagation();if(current()!==card)choose(block.dataset.studioNode);
    const s=get(card),n=s.data.nodes.find(q=>q.id===node.dataset.canvasNode);if(!n)return;s.id=n.id;s.signature='';paint();
    const d=device(),r={...inherited(n,d)},parent=node.offsetParent;if(!parent)return;
    const container=s.data.nodes.find(x=>x.id===n.parent)||s.data,flow=inheritedLayout(container,d).mode;const rect=parent.getBoundingClientRect(),startX=event.clientX,startY=event.clientY,resize=Boolean(event.target.closest('[data-canvas-resize]'));if(!rect.width||!rect.height||flow==='grid'||flow!=='free'&&!resize)return;
    const suffix={desktop:'d',tablet:'t',phone:'p'}[d];let next=r,moved=false;
    const onMove=e=>{const dx=(e.clientX-startX)/rect.width*100,dy=(e.clientY-startY)/rect.height*100;if(Math.abs(dx)+Math.abs(dy)<.3&&!moved)return;if(!moved){clearTimeout(timer);request?.abort();}moved=true;next=resize?{...r,w:clamp(r.w+dx,2,100-r.x),h:clamp(r.h+dy,2,100-r.y)}:{...r,x:clamp(r.x+dx,0,100-r.w),y:clamp(r.y+dy,0,100-r.h)};for(const [k,v] of Object.entries(next))node.style.setProperty('--'+k+'-'+suffix,v+'%')};
    const finish=()=>{doc.removeEventListener('pointermove',onMove,true);doc.removeEventListener('pointerup',finish,true);doc.removeEventListener('pointercancel',finish,true);if(moved)mutate(card,s,()=>n[d]=next)};
    doc.addEventListener('pointermove',onMove,true);doc.addEventListener('pointerup',finish,true);doc.addEventListener('pointercancel',finish,true);try{node.setPointerCapture(event.pointerId)}catch{}
   },true)
  }
  return {paint,picked,connect,viewportWidth,previewBody};
 })();
`;
