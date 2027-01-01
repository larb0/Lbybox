/* Layout 4.2: four sections - Control, Sound, Lights, Power. Moves existing
   controls without replacing their bound elements. */
(() => {
 const main=document.querySelector('main'), sound=$('v-sound'), advanced=$('v-adv');
 const lights=document.createElement('section'); lights.id='v-lights'; lights.className='view'; lights.dataset.title='Lights'; main.append(lights);
 const groups=[...advanced.querySelectorAll(':scope > .group')];
 const findGroup=title=>groups.find(g=>g.querySelector('h2')?.textContent===title);
 function category(title, nodes, board){
  const d=document.createElement('details'); d.className='group settings-category';
  if(board)d.dataset.board=board;
  const summary=document.createElement('summary');summary.textContent=title;
  const body=document.createElement('div');body.className='category-body';body.append(...nodes);
  d.append(summary,body);return d;
 }
 function fold(group){
  const title=group.querySelector('h2').textContent;
  const heading=group.querySelector('.group-hd');heading.remove();
  const d=category(title,[...group.childNodes],group.dataset.board);
  group.replaceWith(d);return d;
 }
 const response=findGroup('Light response'), behaviour=findGroup('Light behaviour');
 const tuning=findGroup('Tuning');
 const loadDSP=tuning.querySelector('[data-cmd=tGet]');
 const loadLights=behaviour.querySelector('[data-cmd=ltGet]');
 const saving=$('savedPill').closest('.group');
 // Reset actions are deliberately separate from everyday save controls.
 const reset=$('ctl-reset');
 $('v-power').append(category('Restart & restore',[$('ctl-restart'),reset]));
 const oldSave=$('ctl-save');oldSave.querySelector('button').remove();
 const tuneStatus=$('ctl-tSave');
 const ledStatus=document.createElement('div');ledStatus.className='ctl';ledStatus.id='ctl-ltSave';
 ledStatus.innerHTML='<div class="state"></div><div class="ctl-msg" id="msg-ltSave"></div>';
 const statusStore=document.createElement('div');statusStore.hidden=true;
 statusStore.append(oldSave,tuneStatus,ledStatus,$('savedPill'));main.append(statusStore);
 saving.remove();
 // Tone (the EQ) stays an open group, not a dropdown; curves.js puts it at the very top.
 [...sound.querySelectorAll(':scope > .group')].filter(g=>g.querySelector('h2')?.textContent!=='Tone').map(fold);
 const battery=findGroup('Battery warnings');$('v-power').append(battery);fold(battery);
 function take(ids){return ids.map(id=>{const el=$('ctl-'+id);if(!el)throw new Error('Missing setting '+id);return el;});}
 // Settings that affect EVERY effect sit in one always-visible group at the
 // top, not folded away. Each part keeps its own board tag, so the music
 // sensitivity controls still grey out when the DSP board is offline.
 function subsection(title, nodes, board){
  const s=document.createElement('div');s.className='global-sub';
  if(board)s.dataset.board=board;
  const h=document.createElement('h3');h.textContent=title;
  s.append(h,...nodes);return s;
 }
 // Tuning that affects every effect. A dropdown like every other tuning group
 // (Sound and Settings fold theirs too); it used to be a long open card that
 // pushed the per-effect groups off the screen.
 const globalLights=category('All effects',[]);globalLights.classList.add('global-lights');
 globalLights.querySelector('.category-body').append(
  subsection('Music sensitivity',take(['tSpecBass','tSpecMid','tSpecTreb','tSpecFloor','tSpecRel','tSpecBassHz']),'s3'),
  subsection('Reaction smoothing',take(['lEnvAtk','lEnvRel'])),
  subsection('Idle behaviour',take(['lIdleMs','lIdleBr'])));
 // Bass Pulse: one group. Its frequency range lives on the DSP board, so
 // that part is wrapped with the s3 tag on its own.
 const pulseRange=document.createElement('div');pulseRange.dataset.board='s3';
 pulseRange.append(...take(['tPulseLo','tPulseHi']));
 const lightCategories=[
  category('Bass Pulse',[pulseRange,...take(['lBassGate','lBassRel','lBassFloor','lBassKick'])]),
  category('Colour Flow',take(['lFlowBr','lFlowTrig','lFlowGlint'])),
  category('Strobe',take(['lStrHzLo','lStrHzHi','lStrTrig','lStrPulse','lStrGap'])),
  category('Comet',take(['lCometMs','lCometTail','lCometBass'])),
  category('Sparkle',take(['lSparkle','lFade','lSparkTrig']))
 ];
 // Inside an effect's own group its name in front of every label is noise.
 for(const d of lightCategories){const name=d.querySelector('summary').textContent+' ';
  d.querySelectorAll('.ctl-hd label').forEach(l=>{if(l.textContent.startsWith(name)){const t=l.textContent.slice(name.length);l.textContent=t[0].toUpperCase()+t.slice(1);}});}
 // The effect picker and on/off switch are on Control (like the lights button
 // on the speaker); this page is the tuning behind them.
 const lightsHint=Object.assign(document.createElement('p'),{className:'hint lights-hint',textContent:'Pick the effect and switch the lights on or off on Control. Brightness is automatic: 50% on battery, 100% on mains.'});
 lights.append(lightsHint,globalLights,...lightCategories);
 {const st=fold($('statusCard'));st.open=true;st.classList.add('power-wide');}
 // Preserve any future, unclassified advanced groups under Settings.
 for(const group of [...advanced.querySelectorAll(':scope > .group')]){
  if([tuning,response,behaviour].includes(group))continue;
  $('v-power').append(group);fold(group);
 }
 advanced.remove();
 // ---- Save: one floating bar above the nav island (4.0) ----
 // Hidden while everything is saved; slides up when something isn't, on
 // every page, and doubles as the unsaved-changes banner. Settings that
 // save themselves (volume limits, lights on/off, volume) never
 // bring it up.
 let saveResults=null, saveShownUntil=0;
 // Order matters. ltSave writes ~25 values to the LED board's flash, and
 // while a flash write runs that board can't service its UART - the S3's
 // replies to save/tSave, arriving in the middle of it, were being lost, so
 // the app reported "incomplete" even when every board had saved. Running
 // them one at a time, LED-only work first, keeps replies out of that window.
 const saveCommands=['ltSave','save','tSave','cSave'];
 const saveNames={cSave:'audio curves',ltSave:'lighting tuning',save:'sound & lighting settings',tSave:'sound tuning',pwSave:'battery settings'};
 // Keys whose changes only last until restart unless saved.
 const SAVABLE=/^(hpf|lim|benh|sfxvol|eq\d{2,3}|capOn|cap[VC]\d|t(?!(Save|Get|Reset)$)[A-Z]\w*|l(?!(Save|Get|Reset)$)[A-Z]\w*|c[boe][01]|pw(V25|V10|V0|Mute|Unmute|AvgSec|PctSec|Led|S\d{1,2}|G\d|SocReset|SagReset))$/;
 const unsaved=new Set();
 const needsPw=()=>[...unsaved].some(k=>k.startsWith('pw'));
 // Changing the light effect doesn't count: you switch effects all night, and
 // the bar popping up every time would be noise. Save still stores the current
 // effect as the startup one when you do press it.
 const anyUnsaved=()=>unsaved.size>0||state.saved===false;
 const bar=document.createElement('div');bar.className='save-bar';bar.id='saveBar';bar.setAttribute('role','status');
 bar.innerHTML='<span class="save-bar-text" id="saveBarText"></span><button type="button" class="save-bar-btn" id="saveBarBtn">Save</button>';
 document.body.append(bar);
 const barBtn=$('saveBarBtn');barBtn.addEventListener('click',saveAll);
 function paintSave(){
  const busy=!!saveResults&&Object.values(saveResults).includes('pending');
  const done=!!saveResults&&!busy;
  const failed=done?Object.keys(saveResults).filter(k=>saveResults[k]!=='ok'):[];
  let text='Unsaved changes', show=anyUnsaved(), err=false;
  if(busy){text='Saving…';show=true;}
  else if(done&&failed.length){text='Not saved: '+failed.map(k=>saveNames[k]).join(', ')+'. Check the connection and try again.';show=true;err=true;}
  else if(done&&Date.now()<saveShownUntil){text='Saved';show=true;}
  bar.classList.toggle('show',show&&!!device?.gatt?.connected);
  bar.classList.toggle('error',err);bar.classList.toggle('ok',done&&!failed.length&&!anyUnsaved());
  document.body.classList.toggle('has-savebar',bar.classList.contains('show'));
  $('saveBarText').textContent=text;
  barBtn.hidden=busy||(done&&!failed.length&&!anyUnsaved());
  barBtn.textContent=err?'Retry':'Save';
  barBtn.disabled=!goldReady('s3')||busy;
 }
 window.larbySaveState=()=>({unsaved:[...unsaved],shown:bar.classList.contains('show'),text:$('saveBarText').textContent});
 // Resolves once this command has an answer (ok, bad, or the app's own
 // timeout marking it failed).
 function waitForSave(k){
  return new Promise(res=>{const poll=()=>{if(!saveResults||saveResults[k]!=='pending')return res();setTimeout(poll,40);};poll();});
 }
 async function saveAll(){
  if(!goldReady('s3')||saveResults&&Object.values(saveResults).includes('pending'))return;
  const ranPw=needsPw()&&goldReady('bt');
  const cmds=[...saveCommands];if(ranPw)cmds.push('pwSave');
  const savedKeys=[...unsaved];
  saveResults=Object.fromEntries(cmds.map(k=>[k,'pending']));paintSave();
  for(const k of cmds){send(k,'1',k,'1');await waitForSave(k);}
  if(!saveResults){paintSave();return;}
  if(Object.values(saveResults).every(r=>r==='ok')){
   savedKeys.forEach(k=>{if(!k.startsWith('pw')||ranPw)unsaved.delete(k);});
   saveShownUntil=Date.now()+2500;setTimeout(()=>{if(saveResults&&Date.now()>=saveShownUntil){saveResults=null;paintSave();}},2600);
  }
  paintSave();
 }
 const beforeResolve=resolveAck;
 resolveAck=function(a){const p=pending.get(a.seq);beforeResolve(a);
  if(p&&['ok','clamp'].includes(a.r)&&SAVABLE.test(p.key)){unsaved.add(p.key);if(saveResults&&!Object.values(saveResults).includes('pending'))saveResults=null;paintSave();}};
 // The reload buttons used to sit in the save toolbars; they live with
 // Restore defaults now, out of the way.
 loadDSP.textContent='Reload sound settings';loadDSP.dataset.board='s3';
 loadLights.textContent='Reload lighting settings';
 const loadSensitivity=document.createElement('button');loadSensitivity.textContent='Reload music sensitivity';loadSensitivity.dataset.board='s3';
 loadSensitivity.addEventListener('click',()=>send('tGet','1','tGet','1'));
 const reloadRow=document.createElement('div');reloadRow.className='row reload-row';
 const reloadHint=Object.assign(document.createElement('p'),{className:'hint',textContent:'Throw away unsaved changes in the app and show what the speaker has.'});
 reloadRow.append(loadDSP,loadLights,loadSensitivity);
 reset.closest('.category-body').prepend(reloadHint,reloadRow);
 const beforeSetCtl=setCtl;
 setCtl=function(id,status,message){beforeSetCtl(id,status,message);if(saveResults&&id in saveResults){saveResults[id]=status;paintSave();}};
 const beforeRender=render;
 render=function(){beforeRender();
  if(!device?.gatt?.connected&&saveResults){for(const k in saveResults)if(saveResults[k]==='pending')saveResults[k]='gone';}
  paintSave();
 };
 // Disconnect here refers to the app's BLE control connection, not audio pairing.
 const connection=document.createElement('div');connection.className='group home-connection';
 connection.innerHTML='<div class="group-hd"><h2>This app</h2></div><div class="app-link"><span>Connected to the speaker<small>Only one phone or computer can use the app at a time. Music isn\u2019t affected.</small></span><button type="button" id="disconnectControl">Disconnect app</button></div>';
 home.append(connection);
 $('disconnectControl').addEventListener('click',()=>{if(device?.gatt?.connected){wantDrop=true;device.gatt.disconnect();}});
 // ---- Control page = the speaker's panel as a remote (4.2) ----
 // Volume knob + media + Bluetooth (one card), bass button,
 // lights button (effect previews + on/off).
 effects.querySelector('h2').textContent='Lights';
 home.append(effects,connection);
 // ---- Activity moves into Power, folded ----
 const act=category('Activity',[$('logList')]);act.dataset.folded='';act.classList.add('power-wide');$('v-power').append(act);$('v-log').remove();
 // ---- Page order and columns ----
 // On a desktop every card has a fixed column, so opening, closing or resizing
 // one only moves the cards under it. (The browser used to share the cards out
 // itself, and they jumped sides.) `wide` cards span the page. On a phone it's
 // one list, in the order of `phone`.
 const wideScreen=matchMedia('(min-width: 1000px)');
 const PAGES={
  sound:{wide:['Tone'],left:['Adaptive bass','Output protection'],right:['Volume ceilings','Driver protection','System sounds'],
   phone:['Tone','Adaptive bass','Output protection','System sounds','Driver protection','Volume ceilings']},
  lights:{wide:[''],left:['All effects','Bass Pulse'],right:['Colour Flow','Strobe','Comet','Sparkle'],
   phone:['','All effects','Bass Pulse','Colour Flow','Strobe','Comet','Sparkle']},
  power:{wide:['Speaker status','Activity'],left:['Battery warnings','Firmware update','Restart & restore'],right:['Battery percentage'],
   phone:['Speaker status','Activity','Battery warnings','Battery percentage','Firmware update','Restart & restore']}};
 const cardTitle=el=>(el.querySelector(':scope > .group-hd h2, :scope > summary')?.textContent||'').trim();
 function arrangePages(){
  for(const [id,p] of Object.entries(PAGES)){
   const v=$('v-'+id);
   v.querySelectorAll(':scope > .side-col').forEach(c=>c.replaceWith(...c.childNodes));
   const cards=[...v.children],pick=names=>names.map(n=>cards.find(c=>n?cardTitle(c).startsWith(n):!cardTitle(c))).filter(Boolean);
   if(!wideScreen.matches){const o=pick(p.phone);v.append(...o,...cards.filter(c=>!o.includes(c)));continue;}
   const wide=pick(p.wide),left=pick(p.left),right=pick(p.right);
   right.push(...cards.filter(c=>![...wide,...left,...right].includes(c)));
   wide.forEach(c=>c.classList.add('wide-card'));
   const col=list=>{const d=document.createElement('div');d.className='panel-col side-col';d.append(...list);return d;};
   v.append(...wide,col(left),col(right));
  }
 }
 arrangePages();wideScreen.addEventListener('change',arrangePages);
 // ---- Desktop: everything open ----
 // On a wide screen there's room for it all, so the folded groups open (the
 // phone keeps them folded). A group you close stays closed until reload.
 const desktop=matchMedia('(min-width: 1000px)');
 function openForDesktop(){if(desktop.matches)document.querySelectorAll('details.settings-category:not([data-folded])').forEach(d=>d.open=true);}
 desktop.addEventListener('change',openForDesktop);openForDesktop();
 // panel.js and curves.js add cards after this runs; they call this.
 window.larbyLayoutRefresh=()=>{arrangePages();if(connection.parentElement)(home.querySelector(':scope > .panel-col')||home).append(connection);openForDesktop();};
 const beforeLightsRender=render;
 render=function(){beforeLightsRender();document.body.classList.toggle('lights-off',state.lights===false);};
 render();
})();
