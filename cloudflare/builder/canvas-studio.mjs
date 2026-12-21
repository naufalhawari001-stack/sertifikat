export const CANVAS_STUDIO_CSS=`
.free-editor{border-top:1px solid #dce3ed;margin-top:16px;padding-top:12px}.free-editor h4{margin:12px 0 6px}.free-editor .free-row{display:flex;gap:6px;flex-wrap:wrap;align-items:center}.free-editor .free-row>*{flex:1;min-width:0}.free-editor .free-grid{display:grid;grid-template-columns:1fr 1fr;gap:6px}.free-editor .free-grid label{min-width:0}.free-editor input,.free-editor select,.free-editor textarea{width:100%;min-width:0}.free-editor .free-tree{display:grid;gap:3px;max-height:220px;overflow:auto;margin:8px 0}.free-editor .free-tree button{text-align:left;white-space:normal;background:#f3f6fa;color:#243247;border:1px solid #e3e9f1;min-height:32px}.free-editor .free-tree button[aria-current=true]{background:#e0eaff;border-color:#6097ec;color:#184fb6}.free-editor button{font-size:12px}.free-editor details{border:1px solid #e1e7ef;padding:8px;border-radius:8px;margin:10px 0}.free-editor .free-frame{border-bottom:1px solid #dce3ed;padding:6px 0}.free-editor .free-frame label{font-size:11px}.free-editor [hidden]{display:none!important}
`;
export const CANVAS_STUDIO_SCRIPT=String.raw`
 const canvasStudio=(()=>{
  const state=new WeakMap();
  const devices=['desktop','tablet','phone'],names={group:'Grup',text:'Teks',image:'Gambar',button:'Tombol',shape:'Bentuk'};
  const empty=()=>({height:{desktop:480,tablet:480,phone:560},nodes:[]});
  const neutral=at=>({at,x:0,y:0,scale:1,rotate:0,opacity:1});
  const defaultMotion=()=>({trigger:'none',duration:800,delay:0,iterations:1,easing:'ease-out',direction:'normal',frames:[neutral(0),neutral(100)]});
  const field=c=>c.querySelector('input[name$="_canvas"]');
  const device=()=>preview.dataset.size||'desktop';
  const inherited=(n,d)=>d==='desktop'?n.desktop:d==='tablet'?n.tablet||n.desktop:n.phone||n.tablet||n.desktop;
  const clamp=(v,min,max)=>Math.max(min,Math.min(max,Math.round(v*100)/100));
  const current=()=>typeof selected==='string'||blockType(selected)!=='canvas'?null:selected;
  function get(c){const f=field(c);let s=state.get(c);if(!s||s.raw!==f.value){let data;try{data=JSON.parse(f.value)||empty()}catch{data=empty()}if(!data.height||!Array.isArray(data.nodes))data=empty();s={raw:f.value,data,id:s?.id||'',device:device()};state.set(c,s)}return s}
  function commit(c,s,structural=true){field(c).value=JSON.stringify(s.data);s.raw=field(c).value;if(!structural)s.signature=s.raw+'|'+s.id+'|'+s.device;changed(structural)}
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
  function add(c,s,type){if(s.data.nodes.length>=32)return;const n=s.data.nodes.find(n=>n.id===s.id),parent=n?.type==='group'&&depth(s.data,n.id)<=4?n.id:n?.parent||'';const d={id:'n'+crypto.randomUUID().replace(/-/g,'').slice(0,16),type,parent,name:names[type],text:type==='text'?'Teks baru':type==='button'?'Tombol':'',image:'',href:'',desktop:{x:5,y:5,w:type==='group'?75:40,h:type==='group'?65:22},tablet:null,phone:null,background:'#172b52',transparent:['group','text','image'].includes(type),color:type==='button'?'#ffffff':'#172b52',font:24,weight:600,align:'left',radius:0,rotation:0,opacity:1,motion:defaultMotion()};mutate(c,s,()=>{s.data.nodes.push(d);s.id=d.id})}
  function picked(){const c=current();try{const doc=preview.contentDocument;if(!doc)return;for(const n of doc.querySelectorAll('[data-canvas-node]')){const match=c&&n.closest('[data-studio-node]')?.dataset.studioNode===nodeId()&&n.dataset.canvasNode===get(c).id;n.dataset.picked=match?'1':'0'}}catch{}}
  function paint(){
   const c=current();if(!c){picked();return}const s=get(c),root=c.querySelector('[data-canvas-editor]');if(!root)return;
   if(s.device!==device()){s.device=device();s.signature=''}
   if(!s.data.nodes.some(n=>n.id===s.id))s.id='';
   const sig=s.raw+'|'+s.id+'|'+s.device;if(s.signature===sig){picked();return}s.signature=sig;
   const data=s.data,n=data.nodes.find(n=>n.id===s.id),d=device(),num=(label,v,min,max,step,fn,attrs={})=>input(label,v,{type:'number',min,max,step,...attrs},fn);
   const type=el('select',{'data-canvas-add-type':''});for(const [v,t] of Object.entries(names))type.append(el('option',{value:v},t));type.value='text';
   const tree=el('div',{class:'free-tree','data-canvas-tree':''});
   function renderTree(parent,level){for(const node of data.nodes.filter(n=>n.parent===parent)){tree.append(button((level?'↳ '.repeat(level):'')+node.name+' · '+names[node.type],()=>{s.id=node.id;s.signature='';paint()},{'data-layer-id':node.id,'aria-current':String(node.id===s.id)}));renderTree(node.id,level+1)}}
   tree.append(button('Kanvas / root',()=>{s.id='';s.signature='';paint()},{'aria-current':String(!s.id),'data-canvas-root':''}));renderTree('',0);
   root.replaceChildren(el('h4',{},'Kanvas bebas'),el('small',{},'Pilih grup untuk menambahkan anak. Geser layer atau tarik sudut kanan bawah di pratinjau.'),row(type,button('+ Layer',()=>add(c,s,type.value),{'data-canvas-add':''})),tree,el('small',{},data.nodes.length+' / 32 layer · '+({desktop:'Desktop',tablet:'Tablet',phone:'Ponsel'}[d])),num('Tinggi kanvas (px)',data.height[d],160,1800,1,v=>mutate(c,s,()=>data.height[d]=v),{'data-canvas-height':''}));
   if(!n){picked();return}
   const sub=descendants(data,n.id),parents=[['','Kanvas / root'],...data.nodes.filter(x=>x.type==='group'&&!sub.has(x.id)&&depth(data,x.id)+Math.max(...data.nodes.filter(q=>sub.has(q.id)).map(q=>depth(data,q.id)-depth(data,n.id)))<=4).map(x=>[x.id,x.name])];
   const set=(key,v)=>{mutate(c,s,()=>n[key]=v,['parent','tablet','phone'].includes(key));if(key==='name'){const b=root.querySelector('[data-layer-id="'+n.id+'"]');if(b)b.textContent='↳ '.repeat(depth(data,n.id)-1)+v+' · '+names[n.type]}},r=inherited(n,d),setRect=(k,v)=>mutate(c,s,()=>{const x={...inherited(n,d),[k]:v};x.x=clamp(x.x,0,100-x.w);x.y=clamp(x.y,0,100-x.h);n[d]=x;for(const i of root.querySelectorAll('[data-canvas-rect]'))i.value=x[i.dataset.canvasRect]},false),motion=n.motion||defaultMotion();n.motion=motion;
   root.append(input('Nama layer',n.name,{maxlength:80,'data-canvas-name':''},v=>set('name',v)),selectField('Induk',parents,n.parent,v=>set('parent',v),{'data-canvas-parent':''}));
   const move=dir=>{const sib=data.nodes.filter(q=>q.parent===n.parent),i=sib.indexOf(n),other=sib[i+dir];if(!other)return;mutate(c,s,()=>{const a=data.nodes.indexOf(n),b=data.nodes.indexOf(other);[data.nodes[a],data.nodes[b]]=[data.nodes[b],data.nodes[a]]})};
   root.append(row(button('Belakang',()=>move(-1)),button('Depan',()=>move(1))),row(button('Duplikat',()=>{if(data.nodes.length+sub.size>32)return;mutate(c,s,()=>{const map=new Map([...sub].map(id=>[id,'n'+crypto.randomUUID().replace(/-/g,'').slice(0,16)]));data.nodes.push(...data.nodes.filter(q=>sub.has(q.id)).map(q=>({...JSON.parse(JSON.stringify(q)),id:map.get(q.id),parent:map.get(q.parent)||q.parent})));s.id=map.get(n.id)})}),button('Hapus',()=>{if(!confirm('Hapus layer dan seluruh anaknya?'))return;mutate(c,s,()=>{data.nodes=data.nodes.filter(q=>!sub.has(q.id));s.id=n.parent})},{class:'ss-danger'})));
   const geometry=section('Posisi & ukuran (%)',grid(...[['x','X',0,98],['y','Y',0,98],['w','Lebar',2,100],['h','Tinggi',2,100]].map(([k,l,a,b])=>num(l,r[k],a,b,.01,v=>setRect(k,v),{'data-canvas-rect':k}))));
   if(d!=='desktop')geometry.append(button('Ikuti breakpoint sebelumnya',()=>set(d,null),{'data-canvas-inherit':''}));
   root.append(geometry);
   if(['text','button','image'].includes(n.type)){const l=el('label',{},n.type==='image'?'Teks alternatif':'Isi teks'),a=el('textarea',{rows:3,maxlength:2000,'data-canvas-text':''});a.value=n.text;a.addEventListener('input',()=>set('text',a.value));l.append(a);root.append(l)}
   if(n.type==='button')root.append(input('URL tujuan',n.href,{maxlength:500,placeholder:'/kontak atau https://…','data-canvas-href':''},v=>set('href',v)));
   if(n.type==='image'){
    const opts=[['','Tanpa gambar'],...Array.from(document.querySelector('#canvas-media-options')?.content.querySelectorAll('option')||[]).map(o=>[o.value,o.textContent])];if(n.image&&!opts.some(o=>o[0]===n.image))opts.push([n.image,'Gambar tersimpan']);root.append(selectField('Media',opts,n.image,v=>set('image',v),{'data-canvas-image':''}));
   }
   root.append(section('Gaya visual',grid(input('Warna latar',n.background,{type:'color'},v=>set('background',v)),input('Warna teks',n.color,{type:'color'},v=>set('color',v))),selectField('Latar',['true','false'].map(v=>[v,v==='true'?'Transparan':'Warna solid']),String(n.transparent),v=>set('transparent',v==='true')),grid(num('Radius (px)',n.radius,0,100,1,v=>set('radius',v)),num('Rotasi (°)',n.rotation,-180,180,1,v=>set('rotation',v)),num('Font (px)',n.font,10,96,1,v=>set('font',v)),num('Opasitas',n.opacity,0,1,.01,v=>set('opacity',v))),selectField('Ketebalan',[400,500,600,700,800].map(x=>[x,x]),n.weight,v=>set('weight',Number(v))),selectField('Perataan',[['left','Kiri'],['center','Tengah'],['right','Kanan']],n.align,v=>set('align',v))));
   const sm=(k,v)=>mutate(c,s,()=>motion[k]=v,false);
   const anim=section('Animasi & keyframes',selectField('Pemicu',[['none','Mati'],['load','Saat dimuat'],['hover','Saat hover / fokus'],['scroll','Saat terlihat']],motion.trigger,v=>sm('trigger',v),{'data-canvas-trigger':''}),grid(num('Durasi (ms)',motion.duration,100,10000,1,v=>sm('duration',v)),num('Delay (ms)',motion.delay,0,5000,1,v=>sm('delay',v)),num('Pengulangan',motion.iterations,1,10,1,v=>sm('iterations',v))),selectField('Easing',['linear','ease','ease-in','ease-out','ease-in-out','cubic-bezier(0.22,1,0.36,1)'].map(v=>[v,v]),motion.easing,v=>sm('easing',v)),selectField('Arah',['normal','alternate','reverse','alternate-reverse'].map(v=>[v,v]),motion.direction,v=>sm('direction',v)));
   const preset=(kind)=>mutate(c,s,()=>{motion.trigger='load';motion.frames=kind==='fade'?[{...neutral(0),opacity:0,y:30},neutral(100)]:kind==='bounce'?[{...neutral(0),scale:.5,opacity:0},{...neutral(65),scale:1.15},neutral(100)]:[neutral(0),{...neutral(50),rotate:10,y:-20},neutral(100)]});
   anim.append(row(button('Fade',()=>preset('fade')),button('Pop',()=>preset('bounce')),button('Float',()=>preset('float'))));
   const frames=motion.frames||[neutral(0),neutral(100)];motion.frames=frames;
   frames.sort((a,b)=>a.at-b.at).forEach((f,i)=>{
    const box=el('div',{class:'free-frame','data-keyframe':i});const edit=(k,v)=>mutate(c,s,()=>{if(k==='at'&&frames.some(x=>x!==f&&x.at===v))return;f[k]=v},k==='at');
    box.append(grid(num('Waktu (%)',f.at,0,100,1,v=>edit('at',v),{...(f.at===0||f.at===100?{disabled:''}:{}),'data-keyframe-time':''}),num('Opasitas',f.opacity,0,1,.01,v=>edit('opacity',v)),num('Geser X (px)',f.x,-300,300,1,v=>edit('x',v)),num('Geser Y (px)',f.y,-300,300,1,v=>edit('y',v)),num('Skala',f.scale,.1,3,.01,v=>edit('scale',v)),num('Rotasi (°)',f.rotate,-720,720,1,v=>edit('rotate',v))));if(f.at!==0&&f.at!==100)box.append(button('Hapus keyframe',()=>mutate(c,s,()=>motion.frames=frames.filter(x=>x!==f))));anim.append(box)
   });
   anim.append(row(button('+ Keyframe',()=>{if(frames.length>=8)return;let at=50;while(frames.some(x=>x.at===at)&&at<100)at++;if(at<100)mutate(c,s,()=>frames.push(neutral(at)))},{'data-canvas-keyframe':''}),button('▶ Putar',()=>{try{const node=preview.contentDocument.querySelector('[data-studio-node="'+nodeId()+'"] [data-canvas-node="'+n.id+'"]');if(node){node.classList.remove('motion-test');void node.offsetWidth;node.classList.add('motion-test')}}catch{}},{'data-canvas-play':''})));
   root.append(anim);picked()
  }
  function connect(doc){
   doc.addEventListener('pointerdown',event=>{
    const node=event.target.closest('[data-canvas-node]');if(!node||event.button!==0||busy)return;
    const block=node.closest('[data-studio-node]');if(!block)return;const card=cards()[Number(block.dataset.studioNode.slice(6))];if(!card||blockType(card)!=='canvas')return;
    event.preventDefault();event.stopPropagation();if(current()!==card)choose(block.dataset.studioNode);
    const s=get(card),n=s.data.nodes.find(q=>q.id===node.dataset.canvasNode);if(!n)return;s.id=n.id;s.signature='';paint();
    const d=device(),r={...inherited(n,d)},parent=node.offsetParent;if(!parent)return;
    const rect=parent.getBoundingClientRect(),startX=event.clientX,startY=event.clientY,resize=Boolean(event.target.closest('[data-canvas-resize]'));if(!rect.width||!rect.height)return;
    const suffix={desktop:'d',tablet:'t',phone:'p'}[d];let next=r,moved=false;
    const onMove=e=>{const dx=(e.clientX-startX)/rect.width*100,dy=(e.clientY-startY)/rect.height*100;if(Math.abs(dx)+Math.abs(dy)<.3&&!moved)return;if(!moved){clearTimeout(timer);request?.abort();}moved=true;next=resize?{...r,w:clamp(r.w+dx,2,100-r.x),h:clamp(r.h+dy,2,100-r.y)}:{...r,x:clamp(r.x+dx,0,100-r.w),y:clamp(r.y+dy,0,100-r.h)};for(const [k,v] of Object.entries(next))node.style.setProperty('--'+k+'-'+suffix,v+'%')};
    const finish=()=>{doc.removeEventListener('pointermove',onMove,true);doc.removeEventListener('pointerup',finish,true);doc.removeEventListener('pointercancel',finish,true);if(moved)mutate(card,s,()=>n[d]=next)};
    doc.addEventListener('pointermove',onMove,true);doc.addEventListener('pointerup',finish,true);doc.addEventListener('pointercancel',finish,true);try{node.setPointerCapture(event.pointerId)}catch{}
   },true)
  }
  return {paint,picked,connect};
 })();
`;
