// Trusted script and styles; user data is serialized only as form data.
export const STUDIO_CSS = `
.studio{display:grid;grid-template-columns:minmax(300px,390px) minmax(0,1fr);gap:18px;align-items:start}
.studio .inspector{min-width:0}.studio .inspector section,.studio .inspector details{padding:16px;margin:0 0 10px}
.studio .inspector h3{margin-top:0}.studio .inspector summary{font-size:14px}.studio .inspector label{font-size:13px}
.studio .inspector fieldset{min-width:0}.studio .grid{grid-template-columns:1fr}
.studio .block-tools{display:flex;gap:6px;flex-wrap:wrap;margin:10px 0}.studio .block-tools button{font-size:12px;padding:6px 9px}
.studio [data-block][hidden]{display:none!important}.studio [data-block]{scroll-margin-top:155px}.studio [data-block].dragging{opacity:.5}
.studio .canvas{position:sticky;top:155px;min-width:0;border:1px solid #d3dae5;border-radius:15px;background:#e0e5ee;overflow:hidden}
.canvas-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;background:white;padding:12px;border-bottom:1px solid #d3dae5}
.canvas-head button{background:#eef2f8;color:#243653;padding:7px 10px;font-size:12px}.canvas-head button[aria-pressed=true]{background:#215dc2;color:white}
.canvas-stage{padding:12px;display:flex;justify-content:center;overflow:auto;min-height:360px}.canvas-viewport{flex:none;overflow:hidden;border-radius:7px;background:white;box-shadow:0 4px 15px #24365320}.canvas iframe{display:block;border:0;background:white;transform-origin:top left}
.editorbar .status{font-size:13px;color:#566781}.studio .empty{opacity:.8}.studio .add-block{width:100%;margin:4px 0 14px}
@media(max-width:900px){.studio{grid-template-columns:1fr}.studio .canvas{position:static;grid-row:1}.studio .inspector{grid-row:2}}
`;

export const STUDIO_SCRIPT = String.raw`
(()=>{
 const form=document.querySelector('#studio-form'),preview=document.querySelector('#studio-preview');
 if(!form||!preview)return;
 const status=document.querySelector('#studio-status'),previewStatus=document.querySelector('#preview-status');
 const stage=document.querySelector(".canvas-stage"),viewport=document.querySelector(".canvas-viewport");
 function fit(){
   const width={desktop:1280,tablet:768,phone:390}[preview.dataset.size]||1280;
   const scale=Math.min(1,Math.max(1,stage.clientWidth-24)/width);
   const height=Math.round(Math.max(420,Math.min(window.innerHeight*.66,900))/scale);
   preview.style.width=width+"px";preview.style.height=height+"px";preview.style.transform="scale("+scale+")";
   viewport.style.width=Math.floor(width*scale)+"px";viewport.style.height=Math.floor(height*scale)+"px";
 }
 const blocks=document.querySelector('#studio-blocks');
 let dirty=false,timer,request,dragged=null;
 const labels={text:'Teks',image:'Gambar',cta:'Ajakan tindakan',cards:'Kartu layanan',faq:'FAQ',divider:'Pemisah'};
 function refreshBlocks(){
   if(!blocks)return;
   const all=[...blocks.querySelectorAll('[data-block]')];
   const present=card=>Boolean(card.querySelector('select[name$="_type"]').value);
   const active=all.filter(present),list=[...active,...all.filter(card=>!present(card))];
   if(list.some((card,index)=>card!==all[index]))for(const card of list)blocks.append(card);
   list.forEach((card,index)=>{
     for(const field of card.querySelectorAll('[name]'))field.name=field.name.replace(/^block\d+_/, 'block'+index+'_');
     const type=card.querySelector('select[name$="_type"]').value;
     const title=card.querySelector('input[name$="_title"]').value.trim();
     card.querySelector('summary').textContent=(index+1)+'. '+(labels[type]||'Blok kosong')+(type&&title?' · '+title:'');
     card.hidden=!type;card.classList.toggle('empty',!type);
     card.querySelector('[data-move="up"]').disabled=index===0;
     card.querySelector('[data-move="down"]').disabled=index>=active.length-1;
   });
 }
 function changed(){
   dirty=true;status.textContent='Perubahan belum disimpan';refreshBlocks();
   clearTimeout(timer);timer=setTimeout(update,1400);
 }
 async function update(){
   clearTimeout(timer);request?.abort();const controller=new AbortController();request=controller;
   previewStatus.textContent='Memperbarui…';
   try{
     const response=await fetch(form.dataset.preview,{method:'POST',credentials:'same-origin',body:new URLSearchParams(new FormData(form)),signal:controller.signal,redirect:'error'});
     if(!response.ok)throw Error(await response.text());
     const html=await response.text();
     if(request!==controller)return;
     preview.srcdoc=html;previewStatus.textContent='Preview draft · belum terbit';
   }catch(error){if(error.name!=='AbortError'&&request===controller)previewStatus.textContent='Preview gagal: '+String(error.message).slice(0,120);}
 }
 form.addEventListener('input',changed);
 form.addEventListener('change',changed);
 form.addEventListener('submit',()=>{dirty=false;clearTimeout(timer);request?.abort()});
 document.querySelector('#refresh-preview').addEventListener('click',update);
 for(const button of document.querySelectorAll('[data-device]'))button.addEventListener('click',()=>{
   preview.dataset.size=button.dataset.device;fit();
   for(const other of document.querySelectorAll('[data-device]'))other.setAttribute('aria-pressed',String(other===button));
 });
 if(blocks){
   blocks.addEventListener('click',event=>{
     const button=event.target.closest('[data-move]');if(!button)return;
     const card=button.closest('[data-block]');
     if(button.dataset.move==='up'&&card.previousElementSibling)blocks.insertBefore(card,card.previousElementSibling);
     if(button.dataset.move==='down'&&card.nextElementSibling)blocks.insertBefore(card.nextElementSibling,card);
     changed();button.focus();
   });
   for(const handle of blocks.querySelectorAll('[data-drag]')){
     handle.addEventListener('dragstart',event=>{
       dragged=handle.closest('[data-block]');dragged.classList.add('dragging');
       event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain','block');
     });
     handle.addEventListener('dragend',()=>{dragged?.classList.remove('dragging');dragged=null;});
   }
   blocks.addEventListener('dragover',event=>{if(dragged){event.preventDefault();event.dataTransfer.dropEffect='move'}});
   blocks.addEventListener('drop',event=>{
     if(!dragged)return;event.preventDefault();
     const target=event.target.closest('[data-block]');
     if(target&&target!==dragged){
       const box=target.getBoundingClientRect();blocks.insertBefore(dragged,event.clientY>box.top+box.height/2?target.nextElementSibling:target);changed();
     }
     dragged.classList.remove('dragging');dragged=null;
   });
   document.querySelector('#add-block').addEventListener('click',()=>{
     const card=[...blocks.querySelectorAll('[data-block]')].find(x=>!x.querySelector('select[name$="_type"]').value);
     if(!card){status.textContent='Batas 12 blok tercapai.';return}
     for(const field of card.querySelectorAll('input,textarea,select'))field.value='';
     card.querySelector('select[name$="_type"]').value='text';card.open=true;
     changed();card.scrollIntoView({block:'nearest'});card.querySelector('select').focus();
   });
 }
 for(const other of document.querySelectorAll('form.inline'))other.addEventListener('submit',event=>{
   if(dirty&&!confirm('Perubahan editor belum disimpan. Lanjutkan dengan draft yang sudah tersimpan?'))event.preventDefault();
   else dirty=false;
 });
 window.addEventListener('beforeunload',event=>{if(dirty){event.preventDefault();event.returnValue=true}});
 refreshBlocks();fit();new ResizeObserver(fit).observe(stage);window.addEventListener("resize",fit);update();
})();
`;

export function studioCanvas(){
 return '<aside class="canvas" aria-label="Preview visual"><div class="canvas-head"><b>Preview visual</b><div class="row"><button type="button" data-device="desktop" aria-pressed="true">Desktop</button><button type="button" data-device="tablet" aria-pressed="false">Tablet</button><button type="button" data-device="phone" aria-pressed="false">Ponsel</button><button type="button" id="refresh-preview" aria-label="Perbarui preview">↻</button></div><small id="preview-status" role="status">Memuat…</small></div><div class="canvas-stage"><div class="canvas-viewport"><iframe id="studio-preview" title="Pratinjau draft" sandbox="" referrerpolicy="no-referrer" data-size="desktop"></iframe></div></div></aside>';
}
