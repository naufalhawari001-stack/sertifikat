// Shared code for the public Worker script and sandboxed authoring preview.
export const INTERACTION_SCRIPT=String.raw`
 function applyCanvasInteraction(source){
  const scope=source.closest('.free-canvas');if(!scope)return false;
  const key=source.dataset.interactionTarget;
  const target=Array.from(scope.querySelectorAll('[data-node-key]')).find(n=>n.dataset.nodeKey===key);
  if(!target||target===source)return false;
  const action=source.dataset.interactionAction;
  if(action==='toggle')target.hidden=!target.hidden;
  else if(action==='show')target.hidden=false;
  else if(action==='hide')target.hidden=true;
  else if(action==='play'){target.classList.remove('motion-test');void target.offsetWidth;target.classList.add('motion-test')}
  else return false;
  return true;
 }
 function wireCanvasInteractions(doc){
  for(const source of doc.querySelectorAll('[data-interaction-event]')){
   const e=source.dataset.interactionEvent;
   if(e==='click'){
    source.addEventListener('click',event=>{if(event.target.closest('[data-interaction-event]')!==source)return;if(applyCanvasInteraction(source))event.preventDefault()});
    source.addEventListener('keydown',event=>{if(event.target===source&&['Enter',' '].includes(event.key)){event.preventDefault();applyCanvasInteraction(source)}});
   }else if(e==='hover')source.addEventListener('pointerenter',()=>applyCanvasInteraction(source));
   else if(e==='focus')source.addEventListener('focusin',()=>applyCanvasInteraction(source));
  }
 }
`;
