export const RICH_CSS=`
.article-visual{min-height:390px;padding:22px 18px;border:1px solid #cbd5e1;border-top:0;border-radius:0 0 8px 8px;background:white;font:16px/1.75 system-ui;overflow-wrap:anywhere;outline-offset:0}
.article-visual:empty:before{content:attr(data-placeholder);color:#8794a4;pointer-events:none}.article-visual p,.article-visual div{margin:0 0 12px}.article-visual h2,.article-visual h3{color:#142136;line-height:1.25;margin:22px 0 9px}.article-visual h2{font-size:1.55em}.article-visual h3{font-size:1.22em}.article-visual ul,.article-visual ol{padding-left:27px}.article-visual blockquote{margin:15px 0;padding:8px 14px;background:#edf3f9;border-left:4px solid #3469bd}.article-visual a{text-decoration:underline}.article-visual figure{margin:15px 0;background:#f5f8fc;border:1px solid #dfe5ed;border-radius:8px;padding:12px;position:relative}.article-visual figure img{max-width:100%;height:auto;display:block;margin:auto;border-radius:6px}.article-visual figcaption{font-size:13px;color:#64748b;text-align:center}.ss-main .article-visual figure button{display:block;margin:7px auto 0;background:#fff;color:#a53a2e;border:1px solid #f1d6d1;padding:5px 9px;font-size:12px}.article-image-controls{background:#f5f8fc;border:1px solid #dce4ee;padding:12px;margin:8px 0;border-radius:8px;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr) auto;gap:10px;align-items:end}.article-image-controls .article-inline-preview{grid-column:1/-1;max-height:140px;max-width:100%;border-radius:7px;object-fit:contain}.article-image-controls label{margin:0!important;font-size:12px}.article-image-controls button{height:42px}.ss-main .article-tools button[aria-pressed=true]{background:#dceaff;border-color:#7da8eb;color:#124e9f}@media(max-width:760px){.article-image-controls{grid-template-columns:1fr}.article-visual{min-height:300px;padding:15px}}
`;
export const RICH_SCRIPT=String.raw`
 const visual=document.querySelector('#article-visual'),richField=form.elements.rich,imagePanel=document.querySelector('#article-image-controls'),imageSelect=document.querySelector('#article-inline-image'),imageAlt=document.querySelector('#article-inline-alt'),imagePreview=document.querySelector('#article-inline-preview');
 let savedRange,visualChanged=false;
 const inlineRun=(node,marks=[],href="")=>{
  if(node.nodeType===3)return node.nodeValue?[{text:node.nodeValue,...(marks.length?{marks}:{}),...(href?{href}:{})}]:[];
  if(node.nodeType!==1)return [];
  const t=node.tagName;if(t==="BR")return [{text:"\n",...(marks.length?{marks}:{}),...(href?{href}:{})}];
  if(["BUTTON","FIGURE","IMG","SCRIPT","STYLE"].includes(t))return [];
  const found={B:"bold",STRONG:"bold",I:"italic",EM:"italic",STRIKE:"strike",S:"strike",U:"underline",CODE:"code"}[t];
  const css=node.style,extras=[...(found?[found]:[]),...(css.fontWeight==="bold"||Number(css.fontWeight)>=600?["bold"]:[]),...(css.fontStyle==="italic"?["italic"]:[]),...(css.textDecorationLine.includes("underline")?["underline"]:[]),...(css.textDecorationLine.includes("line-through")?["strike"]:[])];
  const newMarks=[...new Set([...marks,...extras])],link=t==="A"?(node.getAttribute("href")||""):href;
  return [...node.childNodes].flatMap(child=>inlineRun(child,newMarks,link));
 };
 const readVisual=()=>{
  const blocks=[],type={H1:"h2",H2:"h2",H3:"h3",H4:"h3",H5:"h3",H6:"h3",BLOCKQUOTE:"quote",P:"paragraph",DIV:"paragraph"};
  let loose=[];const flush=()=>{if(loose.length){blocks.push({type:"paragraph",runs:loose});loose=[]}};
  const add=node=>{
   if(node.nodeType===1&&node.tagName==="FIGURE"&&node.dataset.richImage){flush();blocks.push({type:"image",image:node.dataset.richImage,alt:node.querySelector("img")?.alt||""});return;}
   if(node.nodeType===1&&["UL","OL"].includes(node.tagName)){flush();blocks.push({type:node.tagName.toLowerCase(),items:[...node.children].filter(x=>x.tagName==="LI").map(x=>inlineRun(x))});return;}
   if(node.nodeType===1&&type[node.tagName]){
    flush();const nested=[...node.children].some(x=>type[x.tagName]||["UL","OL","FIGURE"].includes(x.tagName));
    if(nested&&node.tagName==="DIV"){[...node.childNodes].forEach(add);flush();}
    else blocks.push({type:type[node.tagName],runs:inlineRun(node)});
    return;
   }
   loose.push(...inlineRun(node));
  };
  [...visual.childNodes].forEach(add);flush();return blocks;
 };
 function documentChanged(){visualChanged=true;change()}
 function syncContent(){
  if(!visual.hidden&&visualChanged){
   const blocks=readVisual();richField.value=JSON.stringify(blocks);body.value=plainText(blocks);
  }
 }
 const plainText=blocks=>blocks.map(b=>b.type==="image"?"":b.items?b.items.map(row=>row.map(r=>r.text).join("")).join("\n"):b.runs.map(r=>r.text).join("")).join("\n").trim();
 const hasContent=()=>visual.hidden?!!body.value.trim():!!(plainText(readVisual())||visual.querySelector("figure[data-rich-image]"));
 const remember=()=>{const sel=window.getSelection();if(sel.rangeCount&&visual.contains(sel.anchorNode)&&visual.contains(sel.focusNode))savedRange=sel.getRangeAt(0).cloneRange()};
 const restore=()=>{visual.focus();const sel=window.getSelection();if(savedRange&&visual.contains(savedRange.commonAncestorContainer)){sel.removeAllRanges();sel.addRange(savedRange)}else{const range=document.createRange();range.selectNodeContents(visual);range.collapse(false);sel.removeAllRanges();sel.addRange(range)}};
 const command=(cmd,value=null)=>{restore();document.execCommand(cmd,false,value);remember();documentChanged()};
 const commands={bold:["bold"],italic:["italic"],strike:["strikeThrough"],underline:["underline"],h2:["formatBlock","H2"],h3:["formatBlock","H3"],paragraph:["formatBlock","P"],bullet:["insertUnorderedList"],number:["insertOrderedList"],quote:["formatBlock","BLOCKQUOTE"],undo:["undo"],redo:["redo"]};
 if(visual){
  visual.hidden=false;body.hidden=true;
  visual.addEventListener("input",documentChanged);
  visual.addEventListener("paste",event=>{event.preventDefault();document.execCommand("insertText",false,event.clipboardData.getData("text/plain"));documentChanged()});
  visual.addEventListener("drop",event=>event.preventDefault());
  document.addEventListener("selectionchange",()=>{remember();if(!visual.contains(window.getSelection().anchorNode))return;for(const b of document.querySelectorAll("[data-format]")){const cmd=commands[b.dataset.format]?.[0];if(["bold","italic","strikeThrough","underline"].includes(cmd))b.setAttribute("aria-pressed",String(document.queryCommandState(cmd)))}});
  visual.addEventListener("click",e=>{const remove=e.target.closest("[data-remove-rich-image]");if(remove){remove.closest("figure").remove();savedRange=undefined;documentChanged();visual.focus()}else if(e.target.closest("a"))e.preventDefault()});
  for(const b of document.querySelectorAll("[data-format]")){
   b.addEventListener("mousedown",event=>{remember();event.preventDefault()});
   b.addEventListener("click",()=>{
    if(visual.getAttribute("contenteditable")!=="true")return;
    if(b.dataset.format==="link"){
     const v=prompt("Alamat tautan HTTPS atau /halaman");if(!v)return;
     let valid=false;try{const u=new URL(v);valid=u.protocol==="https:"&&!u.username&&!u.password}catch{valid=/^\/(?!\/)[a-zA-Z0-9/_?&=.%#-]*$/.test(v)}
     if(!valid){message.hidden=false;message.textContent="Gunakan URL HTTPS atau tautan internal.";return}
     restore();const sel=window.getSelection();if(sel.isCollapsed){const a=document.createElement("a");a.href=v;a.textContent=v;const r=sel.getRangeAt(0);r.insertNode(a);r.setStartAfter(a);r.collapse(true);sel.removeAllRanges();sel.addRange(r)}else document.execCommand("createLink",false,v);remember();documentChanged();
    }else if(b.dataset.format==="image"){remember();imagePanel.hidden=!imagePanel.hidden;if(!imagePanel.hidden)imageSelect.focus()}
    else if(commands[b.dataset.format])command(...commands[b.dataset.format]);
   });
  }
  imageSelect.addEventListener("change",()=>{imagePreview.hidden=!imageSelect.value;if(imageSelect.value)imagePreview.src="https://www.solusi-sertifikat.com"+imageSelect.value;else imagePreview.removeAttribute("src")});
  document.querySelector("#article-insert-image").addEventListener("click",()=>{
   const url=imageSelect.value;if(!url)return;restore();
   const figure=document.createElement("figure");figure.dataset.richImage=url;figure.contentEditable="false";
   const img=document.createElement("img");img.src="https://www.solusi-sertifikat.com"+url;img.alt=imageAlt.value.trim();img.draggable=false;figure.append(img);
   if(img.alt){const caption=document.createElement("figcaption");caption.textContent=img.alt;figure.append(caption)}
   const button=document.createElement("button");button.type="button";button.dataset.removeRichImage="";button.textContent="Hapus gambar";button.setAttribute("aria-label","Hapus gambar");figure.append(button);
   const selection=window.getSelection(),range=selection.getRangeAt(0);let block=range.commonAncestorContainer;
   if(block.nodeType===3)block=block.parentNode;
   while(block&&block.parentNode!==visual&&block!==visual)block=block.parentNode;
   if(block&&block!==visual)block.after(figure);else visual.append(figure);
   const p=document.createElement("p");p.append(document.createElement("br"));figure.after(p);
   range.selectNodeContents(p);range.collapse(true);selection.removeAllRanges();selection.addRange(range);savedRange=range.cloneRange();imagePanel.hidden=true;imageSelect.value="";imageAlt.value="";imagePreview.hidden=true;imagePreview.removeAttribute("src");visual.focus();documentChanged();
  });
 }
`;
