export const SETTINGS_CSS=`
.studio.site-settings{grid-template-columns:minmax(0,1fr) minmax(340px,460px);gap:14px}.studio.site-settings>.studio-layers{grid-column:1/-1;grid-row:1;position:sticky;top:var(--studio-offset,146px);z-index:7;max-height:none}.studio.site-settings .layer-heading{display:none}.studio.site-settings .layer-fixed{display:flex;gap:5px;flex-wrap:wrap;padding:8px}.ss-main .studio.site-settings .layer-fixed button[data-select-node]{width:auto;padding:10px 14px}.studio.site-settings>.canvas{grid-column:1;grid-row:2;position:sticky;top:var(--settings-offset,210px);min-height:0}.studio.site-settings>.inspector{grid-column:2;grid-row:2;position:static;max-height:none;overflow:visible}.studio.site-settings .inspector-head{position:static}.studio.site-settings .inspector section{padding:20px}.studio.site-settings .inspector section h3{font-size:18px}.studio.site-settings .canvas-head #studio-focus{display:none}.studio.site-settings .inspector label{font-size:13px}.ss-main #studio-form .editorbar{top:60px;z-index:9}.studio.site-settings [data-nav-list]{display:grid;gap:10px}.studio.site-settings .nav-edit-item{border:1px solid #dce3ed;border-radius:10px;padding:12px;margin:0;background:#fff}.studio.site-settings .nav-edit-child{border-left:2px solid #bcd1f2;margin:8px 0 8px 12px;padding:8px 0 8px 10px}.studio.site-settings .nav-edit-item label{margin:7px 0!important}.studio.site-settings .nav-edit-head{display:flex;align-items:center;justify-content:space-between;gap:6px}.studio.site-settings .nav-edit-title{font-weight:700;overflow-wrap:anywhere}.ss-main .studio.site-settings .nav-edit-tools{display:flex;flex-wrap:wrap;gap:4px}.ss-main .studio.site-settings .nav-edit-tools button,.ss-main .studio.site-settings [data-nav-add-child]{font-size:11px;padding:5px 8px}.studio.site-settings .nav-edit-sub{display:block;margin:4px 0;color:#64748b;font-size:12px}.studio.site-settings .nav-edit-details{border:0!important;background:#f8fafc;padding:9px!important;margin-top:8px!important;border-radius:8px!important}.studio.site-settings .nav-edit-details>summary{cursor:pointer!important;margin:0!important;list-style:revert!important}.settings-preview-note{font-size:13px;color:#52627a;border:1px solid #dce3ed;background:#fff;border-radius:9px;padding:10px 13px;margin:8px 0}.ss-main .studio.site-settings .nav-add{width:100%;margin-top:12px}.studio.site-settings [data-override-note]{border-radius:8px;background:#f1f5f9;padding:10px;font-size:12px;color:#475569}.studio.site-settings .nav-edit-inputs{display:grid;gap:6px;grid-template-columns:1fr}.studio.site-settings .nav-edit-child .nav-edit-inputs{grid-template-columns:1fr}.studio.site-settings .canvas-stage{min-height:240px}.studio.site-settings .inspector .grid{grid-template-columns:repeat(auto-fit,minmax(120px,1fr))}
@media(max-width:1260px){.studio.site-settings{grid-template-columns:minmax(0,1fr) minmax(300px,390px)}}
@media(max-width:1050px){.studio.site-settings{grid-template-columns:minmax(0,1fr)}.studio.site-settings>.studio-layers{position:static}.studio.site-settings>.canvas{grid-row:3;grid-column:1;position:static}.studio.site-settings>.inspector{grid-row:2;grid-column:1}.ss-main #studio-form .editorbar{position:static}.studio.site-settings .nav-edit-inputs{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:600px){.studio.site-settings .nav-edit-inputs{grid-template-columns:1fr}.ss-main .studio.site-settings .layer-fixed button[data-select-node]{padding:7px 9px}.studio.site-settings .inspector section{padding:14px}}
`;
export const SETTINGS_SCRIPT=String.raw`
 const navSettings=(()=>{
  const listState=new Map();
  const config={menu:{field:'site_menu_json',max:16,label:'menu'},footer:{field:'site_footer_json',max:24,label:'tautan footer'}};
  const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n};
  function button(text,fn,cls='sub'){const b=el('button',cls,text);b.type='button';b.addEventListener('click',fn);return b}
  function activate(key){const field=form.elements.namedItem('override_'+key);if(field)field.value='1'}
  function write(kind,values,structural){const hidden=form.elements.namedItem(config[kind].field);hidden.value=JSON.stringify(values);activate(kind);if(!structural)listState.set(kind,hidden.value);changed(structural)}
  function paintList(kind){
   const container=form.querySelector('[data-nav-list="'+kind+'"]'),hidden=form.elements.namedItem(config[kind].field);if(!container||!hidden||listState.get(kind)===hidden.value)return;
   let values;try{values=JSON.parse(hidden.value)}catch{return}if(!Array.isArray(values))return;
   listState.set(kind,hidden.value);container.replaceChildren();
   function edit(item,items,index,isChild){
    const box=el('div',isChild?'nav-edit-child':'nav-edit-item');
    const head=el('div','nav-edit-head'),name=el('span','nav-edit-title',item.label||'Tautan baru'),tools=el('div','nav-edit-tools');head.append(name,tools);box.append(head);
    function move(delta){record();const other=index+delta;if(other<0||other>=items.length)return;[items[index],items[other]]=[items[other],items[index]];write(kind,values,true)}
    const up=button('↑',()=>move(-1)),down=button('↓',()=>move(1));up.disabled=index===0;down.disabled=index===items.length-1;up.setAttribute('aria-label','Naikkan '+(item.label||'tautan'));down.setAttribute('aria-label','Turunkan '+(item.label||'tautan'));
    const remove=button('Hapus',()=>{record();items.splice(index,1);write(kind,values,true)},'ss-danger');remove.setAttribute('aria-label','Hapus '+(item.label||'tautan'));tools.append(up,down,remove);
    const fields=el('div','nav-edit-inputs');fields.hidden=!!item.label&&!!(item.href||item.children?.length);const path=el('small','nav-edit-sub',item.href||'Grup submenu');path.style.overflowWrap='anywhere';box.append(path);const toggle=button(fields.hidden?'Edit':'Selesai',()=>{fields.hidden=!fields.hidden;toggle.textContent=fields.hidden?'Edit':'Selesai';toggle.setAttribute('aria-expanded',String(!fields.hidden));if(!fields.hidden)fields.querySelector('input')?.focus()});toggle.dataset.navEdit='';toggle.setAttribute('aria-expanded',String(!fields.hidden));tools.prepend(toggle);
    for(const [prop,title,placeholder,max] of [['label','Nama tautan','Contoh: Tentang Kami',80],['href','Alamat tujuan (pilih atau ketik)','/tentang-kami atau https://…',500]]){
     const label=el('label','',title),input=el('input');input.type='text';input.value=item[prop]||'';input.placeholder=placeholder;input.maxLength=max;input.dataset.navField=prop;if(prop==='href')input.setAttribute('list','studio-nav-destinations');input.addEventListener('input',()=>{item[prop]=input.value;if(prop==='label')name.textContent=input.value||'Tautan baru';else path.textContent=input.value||'Grup submenu';write(kind,values,false)});label.append(input);fields.append(label)
    }box.append(fields);
    if(kind==='menu'&&!isChild){
     if(!Array.isArray(item.children))item.children=[];
     const details=el('details','nav-edit-details');details.open=!item.label;details.append(el('summary','',item.children.length+' submenu'));
     item.children.forEach((child,i)=>details.append(edit(child,item.children,i,true)));
     const plus=button('+ Tambah submenu',()=>{record();item.children.push({label:'',href:''});write(kind,values,true);const all=container.querySelectorAll('.nav-edit-details');if(all[index]){all[index].open=true;all[index].querySelector('.nav-edit-child:last-of-type input')?.focus()}});plus.dataset.navAddChild='';plus.disabled=item.children.length>=16;details.append(plus);box.append(details);
    }
    return box
   }
   if(!values.length)container.append(el('p','muted','Belum ada tautan. Tambahkan tautan pertama.'));
   values.forEach((item,i)=>container.append(edit(item,values,i,false)));
   const add=form.querySelector('[data-nav-add="'+kind+'"]');if(add)add.disabled=values.length>=config[kind].max;
  }
  for(const kind of Object.keys(config)){
   const add=form.querySelector('[data-nav-add="'+kind+'"]');if(add)add.addEventListener('click',()=>{const hidden=form.elements.namedItem(config[kind].field),values=JSON.parse(hidden.value);if(values.length>=config[kind].max)return;record();values.push({label:'',href:'',...(kind==='menu'?{children:[]}:{})});write(kind,values,true);form.querySelector('[data-nav-list="'+kind+'"] > .nav-edit-item:last-child input')?.focus()})
  }
  form.addEventListener('input',e=>{const name=e.target.name;if(!name||name.startsWith('override_'))return;const section=e.target.closest('[data-inspector]')?.dataset.inspector;if(section==='identity'&&name!=='homeSlug')activate('identity');if(section==='footer'&&name==='footerText')activate('footer')},true);
  return {paint(){paintList('menu');paintList('footer')}}
 })();
`;
