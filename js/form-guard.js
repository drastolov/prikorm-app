// Keep the actual form DOM alive while asking whether to discard it.
export function createFormGuard(dialog) {
  let baseline='',pending=null;
  const snapshot=()=>JSON.stringify([...dialog.querySelectorAll('form input,form select,form textarea')]
    .filter(el=>el.type!=='file'&&el.type!=='search')
    .map(el=>[el.name||el.id,el.type==='checkbox'||el.type==='radio'?el.checked:el.value]));
  const dirty=()=>dialog.open&&!!dialog.querySelector('form')&&baseline!==snapshot();
  const confirm=document.createElement('dialog');confirm.className='discard-dialog';
  confirm.innerHTML='<h2>Сохранить ваши правки?</h2><p>В форме есть изменения. Если закрыть её сейчас, они не сохранятся.</p><div class="form-actions"><button class="button" data-stay>Остаться</button><button class="button secondary" data-discard>Закрыть без сохранения</button></div>';
  document.body.append(confirm);
  confirm.querySelector('[data-stay]').addEventListener('click',()=>{pending=null;confirm.close();});
  confirm.querySelector('[data-discard]').addEventListener('click',()=>{const run=pending;pending=null;baseline=snapshot();confirm.close();run?.();});
  confirm.addEventListener('cancel',()=>{pending=null;});
  const request=run=>{if(!dirty()){run();return;}pending=run;if(!confirm.open)confirm.showModal();};
  window.addEventListener('beforeunload',e=>{if(dirty()){e.preventDefault();e.returnValue='';}});
  return {dirty,request,reset:()=>{baseline=snapshot();},changed:()=>{baseline='changed';}};
}
