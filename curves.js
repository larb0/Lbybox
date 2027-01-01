/* Signal curves: explicit Apply with ack; Save persists confirmed board values. */
(()=>{
 const sound=$('v-sound');
 const protection=document.createElement('details');protection.className='group settings-category';
 protection.innerHTML='<summary>Output protection</summary>';
 const peak=$('ctl-lim');peak.querySelector('label').textContent='1. Hard limit (always on)';
 peak.insertBefore(Object.assign(document.createElement('p'),{className:'setting-help',textContent:'A wall no sound gets past, so a sudden peak can\u2019t hurt the amp or speakers. Nearer 0 is louder; lower is safer. Below about \u22126 dB it starts to sound squashed.'}),peak.querySelector('.state'));
 peak.insertBefore(Object.assign(document.createElement('p'),{className:'setting-help',id:'limLive',hidden:true}),peak.querySelector('.state'));
 protection.append(peak);
 const adaptive=document.createElement('details');adaptive.className='group settings-category';adaptive.dataset.board='s3';
 adaptive.innerHTML='<summary>Adaptive bass</summary><p class="hint">Eases off your bass boost as the music gets louder, so the speakers aren’t overdriven. Turning up never makes the bass quieter, it just gains less. 0% kept means no extra boost, not no bass.</p><label class="curve-mode">Used on <select class="curve-mode-sel" id="curveMode"><option value="0">Battery</option><option value="1">Mains</option></select></label><p class="hint" id="curveLive">Connect to read curves.</p>';
 sound.prepend(adaptive,protection);   // Tone goes above them, next line
 // The EQ is what gets used most, so it goes first, open, above everything else.
 const tone=[...sound.querySelectorAll(':scope > .group')].find(g=>g.querySelector('h2')?.textContent==='Tone');if(tone)sound.prepend(tone);
 const styles=document.createElement('style');styles.textContent=`
 [hidden]{display:none!important}.curve-box{display:grid;grid-template-columns:minmax(0,1fr);justify-items:center}.curve-box>.hint,.curve-box>label{justify-self:stretch}.curve-box>.curve-actions{width:100%;max-width:320px}@media(min-width:761px){.curve-box{grid-template-columns:minmax(0,280px) minmax(0,220px);justify-content:start;column-gap:24px;align-items:center;justify-items:start}.curve-box>.hint,.curve-box>label,.curve-box>.curve-actions{grid-column:1/-1}.curve-box .curve-chart,.curve-box .curve-table{margin:6px 0}.curve-box>.curve-actions{max-width:600px}}.curve-mode{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:600;margin:6px 0}.curve-chart{width:100%;max-width:280px;height:auto;display:block;background:var(--card2);border-radius:12px;touch-action:none;margin:10px auto}.curve-chart text{fill:var(--dim);font-size:11px}.curve-table{width:100%;max-width:320px;margin:0 auto;font-size:12px;border-spacing:0 3px}.curve-table th{font-weight:600;color:var(--dim)}.curve-table th,.curve-table td{padding-right:12px}.comp-off .curve-only{display:none}.prot-h{font-size:14px;font-weight:600;margin:14px 0 0;justify-self:stretch;grid-column:1/-1}.curve-box>.setting-help{justify-self:stretch;grid-column:1/-1;margin:6px 0}.curve-table input{width:100%;min-width:0;max-width:64px;box-sizing:border-box;padding:4px 7px;font-size:13px;background:var(--card2);color:var(--ink);border:1px solid var(--hair);border-radius:7px}.curve-table th{text-align:left}.curve-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center;justify-content:center;margin-top:8px}.curve-actions button,.curve-actions .pair{width:auto;flex:1 1 0;min-height:36px;height:36px;padding:0 12px;font-size:13px;margin:0}.curve-status{min-height:1.5em;font-size:13px}#curveMode,#curveMode2{padding:5px 8px;font-size:13px;background:var(--card2);color:var(--ink);border:1px solid var(--hair);border-radius:6px}details.group>summary{cursor:pointer;font-weight:600} .ota-actions{display:flex;gap:10px;flex-wrap:wrap}`;document.head.append(styles);
 let mode=0,asked=false,loaded=false,lastTelemetry=0,lastAsk=0;
 const confirmed={},drafts={},dirty=new Set(),panels={};
 const defaults={b:[0,100,30,100,60,70,80,30,100,0],o:[0,0,30,30,60,60,80,80,100,100]};
 window.larbyCurveUnapplied=()=>dirty.size>0||[...pending.values()].some(p=>/^c[boe][01]$/.test(p.key));
 const key=t=>'c'+t+mode;
 const active=k=>[...pending.values()].some(p=>p.key===k);
 const ready=()=>goldReady('s3')&&state.curveVersion===1&&loaded;
 const value=t=>drafts[key(t)]||confirmed[key(t)]||defaults[t];
 function at(a,x){for(let i=2;i<10;i+=2)if(x<=a[i])return a[i-1]+(a[i+1]-a[i-1])*(x-a[i-2])/(a[i]-a[i-2]);return a[9];}
 function valid(a,t){return a.length===10&&a.every(Number.isFinite)&&a[0]===0&&a[8]===100&&a.every(v=>v>=0&&v<=100)&&[0,1,2,3,4].every(i=>(!i||a[2*i]>a[2*i-2])&&(t==='b'?(!i||a[2*i+1]<=a[2*i-1]):a[2*i+1]<=a[2*i]&&(!i||a[2*i+1]>=a[2*i-1])));}
 function edit(t,i,axis,n){
  const a=[...value(t)];n=Math.round(n);if(!Number.isFinite(n))return;
  if(axis===0){if(i===0||i===4)return;n=Math.max(a[2*i-2]+1,Math.min(a[2*i+2]-1,n));if(t==='o')n=Math.max(n,a[2*i+1]);}
  else {let low=0,high=100;if(t==='b'){low=i<4?a[2*i+3]:0;high=i?a[2*i-1]:100;}else{low=i?a[2*i-1]:0;high=Math.min(a[2*i],i<4?a[2*i+3]:100);}n=Math.max(low,Math.min(high,n));}
  a[2*i+axis]=n;drafts[key(t)]=a;dirty.add(key(t));paint(t);
 }
 // Live as soon as you let go, like every other control. Save keeps it.
 function commit(t){const a=value(t);if(ready()&&dirty.has(key(t))&&valid(a,t))send(key(t),a.join(','),'curveEdit'+t,a.join(','));}
 function paint(t){
  const p=panels[t],a=value(t),live=Number(state.cm)===mode&&Date.now()-lastTelemetry<3500;
  const level=t==='b'?state.cbLevel:state.coLevel;
  const peak=live?p.peak:0;
  const points=Array.from({length:5},(_,i)=>`${40+a[i*2]*3},${220-a[i*2+1]*1.8}`).join(' ');
  p.svg.innerHTML=`<path d="M40 40V220H340" fill="none" stroke="currentColor" opacity=".35"/><path d="M40 130H340M190 40V220" stroke="currentColor" opacity=".12"/><text x="3" y="45">100%</text><text x="12" y="224">0%</text><text x="40" y="240">0</text><text x="177" y="240">50</text><text x="315" y="240">100%</text><text x="80" y="262">${t==='b'?'Bass':'Overall'} signal level →</text><polyline points="${points}" fill="none" stroke="var(--accent)" stroke-width="3"/>${live?`<line x1="${40+peak*3}" x2="${40+peak*3}" y1="40" y2="220" stroke="var(--accent)" opacity=".35" stroke-dasharray="4 4"/><circle cx="${40+(level||0)*3}" cy="${220-at(a,level||0)*1.8}" r="5" fill="var(--ink)"/>`:''}${Array.from({length:5},(_,i)=>`<circle data-point="${i}" cx="${40+a[i*2]*3}" cy="${220-a[i*2+1]*1.8}" r="10" fill="var(--accent)" stroke="var(--ink)" stroke-width="1"/>`).join('')}`;
  p.inputs.forEach((el,i)=>{if(document.activeElement!==el)el.value=a[i];el.disabled=!ready()||(i===0||i===8);});
  p.reset.disabled=!ready();
 }
 for(const t of ['b','o']){
  const root=t==='b'?adaptive:protection;
  const box=document.createElement('div');box.className='curve-box';
  box.innerHTML=`${t==='o'?'<h3 class="prot-h">2. Compressor (optional)</h3><p class="setting-help">Turns loud parts down smoothly before they reach the wall. Off: full punch. On: more even and easier on the battery, with less punch.</p><label class="curve-mode">Used on <select class="curve-mode-sel" id="curveMode2"><option value="0">Battery</option><option value="1">Mains</option></select></label><label class="cap-toggle"><input id="compressionOn" type="checkbox"> <span>Compressor on</span></label>':''}<p class="hint curve-only">${t==='b'?'Up: how much of the bass boost is kept. Across: how loud the bass is.':'Up: how loud it comes out. Across: how loud it goes in. A straight diagonal changes nothing; pull the right-hand points down to tame loud parts.'} Drag the points. The dashed line is the recent peak.</p><svg class="curve-chart curve-only" viewBox="0 0 380 275" role="img" aria-label="${t==='b'?'Bass taper':'Compression'} curve"></svg><table class="curve-table curve-only"><thead><tr><th>Point</th><th>Signal %</th><th>${t==='b'?'Kept %':'Output %'}</th></tr></thead><tbody>${Array.from({length:5},(_,i)=>`<tr><td>${i+1}</td><td><input aria-label="Point ${i+1} signal" type="number" min="0" max="100" step="1"></td><td><input aria-label="Point ${i+1} ${t==='b'?'boost retained':'output'}" type="number" min="0" max="100" step="1"></td></tr>`).join('')}</tbody></table><div class="curve-actions curve-only"><button class="pair reset">Default curve</button></div>`;
  root.append(box);
  const p=panels[t]={svg:box.querySelector('svg'),box,inputs:[...box.querySelectorAll('input[type=number]')],reset:box.querySelector('.reset'),peak:0,peakAt:0};
  p.inputs.forEach((el,j)=>el.addEventListener('change',()=>{edit(t,Math.floor(j/2),j%2,+el.value);commit(t);}));
  p.reset.onclick=()=>{drafts[key(t)]=[...defaults[t]];dirty.add(key(t));paint(t);commit(t);};
  let drag=null;
  p.svg.onpointerdown=e=>{if(!ready())return;const c=e.target.closest('[data-point]');if(!c)return;drag=+c.dataset.point;p.svg.setPointerCapture(e.pointerId);};
  p.svg.onpointermove=e=>{if(drag===null)return;const r=p.svg.getBoundingClientRect();edit(t,drag,0,((e.clientX-r.left)*380/r.width-40)/3);edit(t,drag,1,(220-(e.clientY-r.top)*275/r.height)/1.8);};
  p.svg.onpointerup=p.svg.onpointercancel=()=>{if(drag===null)return;drag=null;commit(t);};
 }
 // Apply/save feedback sits at the bottom of each curve's own dropdown, not in
 // a separate card between them.
 for(const [t,root] of [['b',adaptive],['o',protection]]){
  const f=document.createElement('div');f.className='curve-foot';
  f.innerHTML=`<div class="ctl" id="ctl-curveEdit${t}"><div class="state"></div><div class="ctl-msg" id="msg-curveEdit${t}"></div></div><p class="hint curve-saved"></p>`;
  root.append(f);
 }
 // Same structure as every other dropdown: summary, then a padded body.
 const wrapBody=d=>{const body=document.createElement('div');body.className='category-body';body.append(...[...d.childNodes].filter(n=>n.nodeName!=='SUMMARY'));d.append(body);};
 wrapBody(adaptive);wrapBody(protection);
 // cSave's status lives with the other save statuses (the Save bar reports it).
 {const cs=document.createElement('div');cs.className='ctl';cs.id='ctl-cSave';cs.hidden=true;cs.innerHTML='<div class="state"></div><div class="ctl-msg" id="msg-cSave"></div>';document.body.append(cs);}

 $('compressionOn').onchange=e=>send('ce'+mode,e.target.checked?1:0,'curveEdito',e.target.checked?1:0);
 document.querySelectorAll('.curve-mode-sel').forEach(sel=>sel.onchange=e=>{mode=+e.target.value;document.querySelectorAll('.curve-mode-sel').forEach(x=>x.value=mode);for(const t of ['b','o']){panels[t].peak=0;paint(t);}refresh();});
 const beforeTuning=applyTuning;applyTuning=function(s){beforeTuning(s);
  for(const k of ['cb0','cb1','co0','co1'])if(Array.isArray(s[k])&&valid(s[k],k[1])){confirmed[k]=[...s[k]];if(!dirty.has(k))drafts[k]=[...s[k]];}
  if(s.cbLevel!==undefined)lastTelemetry=Date.now();
  loaded=['cb0','cb1','co0','co1'].every(k=>confirmed[k]);
 };
 const beforeAck=resolveAck;resolveAck=function(a){const p=pending.get(a.seq);beforeAck(a);
  if(p&&/^c[bo][01]$/.test(p.key)&&a.r==='ok'){
   const sent=String(p.requested??'').split(',').map(Number);
   if(valid(sent,p.key[1])){confirmed[p.key]=sent;if(JSON.stringify(drafts[p.key])===JSON.stringify(sent))dirty.delete(p.key);}
   state.curveSaved=false;
  }
  if(p&&/^ce[01]$/.test(p.key)&&a.r==='ok'){state[p.key]=Number(p.requested);state.curveSaved=false;}
  if(p&&p.key==='cSave'&&a.r==='ok')state.curveSaved=true;
 };
 function refresh(){
  if(!goldReady('s3')){asked=false;loaded=false;lastTelemetry=0;dirty.clear();for(const k of Object.keys(confirmed))delete confirmed[k];for(const k of Object.keys(drafts))delete drafts[k];}
  if(goldReady('s3')&&state.curveVersion===1&&(!asked||(!loaded&&Date.now()-lastAsk>3000))){asked=true;lastAsk=Date.now();send('cGet','1');}
  const lr=Number(state.limRed);$('limLive').hidden=!Number.isFinite(lr);if(Number.isFinite(lr))$('limLive').textContent=lr<0.5?'Right now: not needed':'Right now: turning peaks down '+lr.toFixed(1)+' dB';
  $('curveLive').textContent=!ready()?'Waiting for curve-capable S3 firmware and settings…':`Right now: on ${state.cm?'mains':'battery'}, keeping ${Math.round(state.cbKeep??100)}% of the bass boost${Number(state.cm)!==mode?' (you’re looking at the other one)':''}`;
  for(const t of ['b','o']){const p=panels[t],v=Number(t==='b'?state.cbLevel:state.coLevel)||0;if(v>=p.peak||Date.now()-p.peakAt>3000){p.peak=v;p.peakAt=Date.now();}paint(t);}
  $('compressionOn').disabled=!ready()||active('ce'+mode);$('compressionOn').checked=!!state['ce'+mode];
  panels.o.box.classList.toggle('comp-off',!state['ce'+mode]);

  {const msg=state.curveSaved===false?'Live now. Press Save on the bar to keep it after a restart.':'';document.querySelectorAll('.curve-saved').forEach(e=>e.textContent=msg);}
 }
 const beforeRender=render;render=function(){beforeRender();refresh();};
 // Wi-Fi update mode, the backup to updating from a file (fwupdate.js).
 const ota=document.createElement('details');ota.className='group settings-category';ota.innerHTML='<summary>Firmware update · OTA</summary><p class="hint">Enter Wi-Fi update mode, then upload from Arduino IDE on the configured Wi-Fi network. For the LED and BT boards only, one at a time. The LED board disconnects this app; the BT board stops the music.</p><div class="ota-actions"><button id="otaBt">Enter BT update mode</button><button id="otaLed">Enter LED update mode</button></div><p class="hint">Arduino network ports: larbybox-bt / larbybox-led. No upload: the board returns to normal after its timeout. Save settings first.</p><div class="ctl" id="ctl-ota"><div class="state"></div><div class="ctl-msg" id="msg-ota"></div></div>';
 wrapBody(ota);
 $('v-power').append(ota);
 for(const [id,cmd,name] of [['otaBt','otabt','Bluetooth'],['otaLed','otaled','LED']])$(id).onclick=()=>{if(confirm(`Restart ${name} board into OTA mode? Save your settings first. Upload firmware using Arduino IDE; this button only starts update mode.`))send(cmd,'1','ota','1');};
 const renderCurves=render;render=function(){renderCurves();$('otaBt').disabled=!goldReady('bt');$('otaLed').disabled=!device?.gatt?.connected;};
 render();
 window.larbyLayoutRefresh?.();
})();
