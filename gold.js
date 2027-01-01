/* Presentation layer: retains the existing BLE queue, framing and acknowledgements. */
const ICONS={home:'<path d="M3 10 12 3l9 7v10h-6v-6H9v6H3z"/>',sound:'<path d="M4 9v6m5-11v16m6-13v10m5-6v2"/>',lights:'<path d="M8 17c0-4-3-4-3-8a7 7 0 0 1 14 0c0 4-3 4-3 8M8 17h8m-7 4h6"/>',settings:'<circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>',sun:'<circle cx="12" cy="12" r="4"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/>',outdoor:'<path d="m12 2 6 8h-3l5 7h-6v5h-4v-5H4l5-7H6z"/>',moon:'<path d="M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12z"/>',mute:'<path d="M4 9h4l5-4v14l-5-4H4zM17 9l5 6m0-6-5 6"/>',prev:'<path d="M5 5v14M19 5 7 12l12 7z"/>',next:'<path d="M19 5v14M5 5l12 7-12 7z"/>',play:'<path d="m8 4 12 8-12 8z"/>',pause:'<path d="M8 5v14M16 5v14"/>'};
ICONS.power='<rect x="3" y="7" width="16" height="10" rx="2"/><path d="M21 10.5v3M7 10v4m4-4v4"/>';
function icon(name){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+ICONS[name]+'</svg>';}
const home=$('v-panel'), originalGroups=[...home.children].filter(e=>e.classList.contains('group'));
const [effects,lighting,volume,playback,bass]=originalGroups;
const audio=document.createElement('div');audio.className='gold-audio gold-card';
volume.classList.add('volume-group');playback.classList.add('transport-group');bass.classList.add('bass-group');
audio.append(volume,playback);
effects.classList.add('gold-effects');
effects.querySelector('h2').textContent='Effects';
// The colour-state label originally lives in the separate Lights group header.
// Move it before removing that group so the main render loop still has its target.
const colorState = lighting.querySelector('#colorState');
if (colorState) effects.querySelector('.group-hd').append(colorState);
effects.append(lighting.querySelector('.card'));
lighting.remove();
bass.classList.add('gold-eq');bass.querySelector('h2').textContent='Bass';
// The effects card moves on to the Lights page in layout.js (it has to stay
// in the document until then: render() looks its parts up by id).
home.replaceChildren(audio,effects,bass);
const nav=document.querySelector('.island');nav.setAttribute('aria-label','Main navigation');
// Four sections (4.2), the same on phone (bottom bar) and desktop (sidebar).
nav.innerHTML=[['panel','Control','home'],['sound','Sound','sound'],['lights','Lights','lights'],['power','Power','power']].map(([v,t,i])=>'<button data-v="'+v+'"><span class="nav-icon">'+icon(i)+'</span>'+t+'</button>').join('');
const header=document.createElement('header');header.className='gold-header';header.innerHTML='<span class="gold-brand">LarbyBox</span>';
const statusBar=document.createElement('div');statusBar.className='gold-status';const battery=document.createElement('span');battery.className='battery-status';battery.append($('battPct'),document.createTextNode(' · '),$('chipV'));statusBar.append($('chipLink'),$('chipBt'),battery);header.append(nav,statusBar);document.body.prepend(header);
const oldChips=document.querySelector('.chips');oldChips.hidden=true;
// Pages that no longer exist on their own (Activity, Advanced, Devices) all
// live inside Power now.
function goldNavigate(page){
 if(['log','adv','devices'].includes(page))page='power';
 document.body.dataset.page=page;
 document.querySelectorAll('.view').forEach(v=>v.classList.toggle('on',v.id==='v-'+page));
 nav.querySelectorAll('button').forEach(b=>{const on=b.dataset.v===page;b.classList.toggle('on',on);if(on)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
 window.scrollTo(0,0);
}
nav.querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>goldNavigate(b.dataset.v)));
// Pairing stays available in settings, leaving the main transport uncluttered.
// The speaker's Bluetooth button: drop the current phone and pair a new one.
const pairBtn=playback.querySelector('[data-cmd=btpair]');pairBtn.textContent='Pair another phone';pairBtn.classList.add('pair-new');
playback.querySelectorAll('.transport [data-cmd]').forEach(b=>{const c=b.dataset.cmd;b.innerHTML=icon(c);b.setAttribute('aria-label',c==='play'?'Play or pause':c==='prev'?'Previous track':'Next track');});
const dialShell=document.createElement('div');dialShell.className='dial-shell';
dialShell.innerHTML='<div class="dial" id="volumeDial" role="slider" tabindex="0" aria-label="Speaker volume" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><svg viewBox="0 0 300 300"><defs><linearGradient id="alu" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f4f6f8"/><stop offset=".35" stop-color="#aeb4bd"/><stop offset=".55" stop-color="#e4e7eb"/><stop offset="1" stop-color="#8b929c"/></linearGradient><linearGradient id="goldArc" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#c89a2e"/><stop offset=".45" stop-color="#f2d683"/><stop offset=".75" stop-color="#dfba59"/><stop offset="1" stop-color="#fff0bc"/></linearGradient></defs><path class="dial-track" d="M 60.20 239.80 A 127 127 0 1 1 239.80 239.80"/><path id="dialFill" class="dial-fill" pathLength="100" d="M 60.20 239.80 A 127 127 0 1 1 239.80 239.80"/><circle id="dialThumb" class="dial-thumb" r="9"/></svg><div class="dial-readout"><small>Volume</small><div class="dial-value"><b id="dialValue" style="font-weight:500">0</b><span>%</span></div><small id="volumeCeilingLabel">—</small></div></div>';
$('ctl-vol').prepend(dialShell);$('vol').tabIndex=-1;$('vol').setAttribute('aria-hidden','true');
const dial=$('volumeDial');let dialDragging=false;
// The S3's own volMax is the limit actually applied (mains or battery limit,
// battery cap curve, unknown-sensor cap), so it decides the dial's 100%.
function activeVolumeCeiling(){
 let ceiling=state.volMax;
 if(!Number.isFinite(ceiling)){const psu=Number.isFinite(state.s3Psu)?!!state.s3Psu:(state.linkBt&&!!state.onPsu);ceiling=psu?state.vol24:state.vol12;}
 if(!Number.isFinite(ceiling))ceiling=70;
 return Math.max(0,Math.min(115,ceiling));
}
// Which supply the S3 is using (its own view, so label and limit always
// agree); an older S3 without s3Psu falls back to the Bluetooth board's.
function dialSupply(){return (Number.isFinite(state.s3Psu)?!!state.s3Psu:(state.linkBt&&!!state.onPsu))?'Mains':'Battery';}
// The dial is a percentage of the limit in force: 100% = as loud as the
// speaker will go right now. The speaker itself still works in 0-115 steps.
const volPct=(v,max)=>max>0?Math.round(v/max*100):0;
function drawDial(){const max=activeVolumeCeiling();$('vol').max=max;
 $('vol').value=Math.max(0,Math.min(max,+$('vol').value));
 const v=Math.min(max,+$('vol').value),pct=volPct(v,max),fill=max>0?v/max*100:0,a=(135+fill*2.7)*Math.PI/180;
 $('volumeCeilingLabel').textContent=dialSupply();
 dial.setAttribute('aria-valuemax',100);$('dialFill').style.strokeDasharray=fill+' 100';$('dialThumb').setAttribute('cx',150+127*Math.cos(a));$('dialThumb').setAttribute('cy',150+127*Math.sin(a));$('dialValue').textContent=pct;dial.setAttribute('aria-valuenow',pct);dial.setAttribute('aria-valuetext',pct+'%, '+dialSupply().toLowerCase());}
function setDial(v,commit){if(dial.getAttribute('aria-disabled')==='true')return;$('vol').value=Math.max(0,Math.min(activeVolumeCeiling(),Math.round(v)));$('vol').dispatchEvent(new Event('input'));if(commit)$('vol').dispatchEvent(new Event('change'));}
// ---- Volume knob (4.2) ----
// Turned like the real knob: dragging rotates it from wherever it is, it
// never jumps to where you touched. Slow movements make fine steps; a fast
// swipe covers more ground (acceleration). The speaker follows while you turn,
// a few times a second, instead of jumping once when you let go.
let knobLastDeg=null,knobLastT=0,knobVal=0,knobSentAt=0;
function knobAngle(e){const r=dial.getBoundingClientRect();const dx=e.clientX-r.left-r.width/2,dy=e.clientY-r.top-r.height/2;
 return {deg:Math.atan2(dy,dx)*180/Math.PI,far:Math.hypot(dx,dy)>r.width*0.18};}
function knobSend(force){const now=performance.now();if(force||now-knobSentAt>120){knobSentAt=now;$('vol').dispatchEvent(new Event('change'));}}
dial.addEventListener('pointerdown',e=>{if(e.button!==0||dial.getAttribute('aria-disabled')==='true')return;
 dialDragging=true;dial.classList.add("dragging");dial.focus();dial.setPointerCapture(e.pointerId);
 const a=knobAngle(e);knobLastDeg=a.far?a.deg:null;knobLastT=performance.now();knobVal=+$('vol').value;});
dial.addEventListener('pointermove',e=>{if(!dialDragging)return;const a=knobAngle(e),now=performance.now();
 if(!a.far){knobLastDeg=null;return;}                      // too near the centre to read a direction
 if(knobLastDeg===null){knobLastDeg=a.deg;knobLastT=now;return;}
 let d=a.deg-knobLastDeg;if(d>180)d-=360;if(d<-180)d+=360;
 const dt=Math.max(1,now-knobLastT),speed=Math.abs(d)/dt;   // degrees per ms
 const gain=Math.min(1.8,0.45+speed*1.4);                   // slow = fine, fast = coarse
 knobLastDeg=a.deg;knobLastT=now;
 knobVal=Math.max(0,Math.min(activeVolumeCeiling(),knobVal+d/270*activeVolumeCeiling()*gain));
 setDial(knobVal,false);knobSend(false);});
dial.addEventListener('pointerup',e=>{if(!dialDragging)return;dialDragging=false;dial.classList.remove("dragging");dial.releasePointerCapture(e.pointerId);knobSend(true);});
// - / + : one percent per tap; hold to keep going, speeding up the longer you hold.
function volStep(dir){const max=activeVolumeCeiling();const p=volPct(+$('vol').value,max)+dir;setDial(Math.max(0,Math.min(100,p))/100*max,false);}
const stepRow=document.createElement('div');stepRow.className='vol-steps';
stepRow.innerHTML='<button type="button" class="vol-step" data-dir="-1" aria-label="Volume down">&minus;</button><button type="button" class="vol-step" data-dir="1" aria-label="Volume up">+</button>';
dialShell.after(stepRow);
stepRow.querySelectorAll('.vol-step').forEach(b=>{let t=null,n=0;
 const stop=()=>{if(t===null)return;clearTimeout(t);t=null;knobSend(true);};
 const tick=()=>{const dir=+b.dataset.dir;volStep(n>14?dir*3:n>6?dir*2:dir);knobSend(false);n++;t=setTimeout(tick,n<3?320:n<8?140:90);};
 b.addEventListener('pointerdown',e=>{if(b.disabled||e.button!==0)return;e.preventDefault();n=0;tick();});
 b.addEventListener('pointerup',stop);b.addEventListener('pointerleave',stop);b.addEventListener('pointercancel',stop);
 b.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();volStep(+b.dataset.dir);knobSend(true);}});});
dial.addEventListener('pointercancel',()=>{dialDragging=false;dial.classList.remove('dragging');render();});
dial.addEventListener('keydown',e=>{const max=activeVolumeCeiling();let p=volPct(+$('vol').value,max);if(['ArrowUp','ArrowRight'].includes(e.key))p++;else if(['ArrowDown','ArrowLeft'].includes(e.key))p--;else if(e.key==='Home')p=0;else if(e.key==='End')p=100;else if(e.key==='PageUp')p+=10;else if(e.key==='PageDown')p-=10;else return;e.preventDefault();e.stopPropagation();setDial(Math.max(0,Math.min(100,p))/100*max,true);});
$('vol').addEventListener('input',drawDial);$('vol').addEventListener('render',drawDial);

function goldReady(board){return (!!device?.gatt?.connected)&&(board==='s3'?!!state.linkS3:board==='bt'?!!state.linkBt:true);}
const legacyRender=render;
render=function(){legacyRender();const conn=!!device?.gatt?.connected,ready=goldReady('s3'); $('connectOverlay').classList.toggle('hidden',conn);
 // No disconnected or absent-board actions; native disabled state also covers keyboard users.
 document.querySelectorAll('main button,main input,main select').forEach(el=>{const g=el.closest('[data-board]');el.disabled=!conn||(g&&!goldReady(g.dataset.board))||!!el.closest('.missing');});
 if(ready){if(typeof refreshEqEditor==='function')refreshEqEditor();if(typeof refreshCapEditor==='function')refreshCapEditor();}
 dial.setAttribute('aria-disabled',!ready);dial.tabIndex=ready?0:-1;
 drawDial();
 const volPending=[...pending.values()].some(p=>p.key==='vol');
 if(!dialDragging&&!volPending&&Number.isFinite(state.vol)){$('vol').value=state.vol;drawDial();}
 else if(!conn){$('vol').value=0;drawDial();}
 document.querySelectorAll('input[type=range]').forEach(el=>el.style.setProperty('--fill',((+el.value-+el.min)/((+el.max-+el.min)||1)*100)+'%'));
 const playButton=playback.querySelector('.play');playButton.innerHTML=icon(state.playing?'pause':'play');playButton.setAttribute('aria-label',state.playing?'Pause':'Play');playButton.classList.toggle('is-playing',!!state.playing);const transportPending=[...pending.values()].some(p=>['play','next','prev'].includes(p.key));playback.querySelectorAll('.transport [data-cmd]').forEach(b=>b.disabled=!goldReady('bt')||state.bt===false||state.avrc===false||transportPending);
};
document.querySelectorAll('input[type=range]').forEach(el=>el.addEventListener('input',()=>{el.style.setProperty('--fill',((+el.value-+el.min)/((+el.max-+el.min)||1)*100)+'%');}));
goldNavigate('panel');render();
// Confirmed command values should be shown immediately, before the next heartbeat.
const legacyResolveAck=resolveAck;
resolveAck=function(a){const p=pending.get(a.seq);if(p&&['ok','clamp'].includes(a.r)){const n=Number(a.v),k=p.key;if(Number.isFinite(n)){if(['vol12','vol24','vol','bass','bassDef','ledpreset','sfxvol'].includes(k))state[k]=n;else if(/^b[0-2][bt]$/.test(k))state[k]=n;if(k==='ledpreset')state.ledpname=state.ledlist?.[n];}}legacyResolveAck(a);};
render();

// One command per click. Await the board reply instead of pretending the phone changed state.
function sendTransport(command){
 if(!goldReady('bt')){setCtl('transport','gone','The Bluetooth board is offline.');return;}
 if(state.bt===false){setCtl('transport','gone','Connect your music device to LarbyBox first.');return;}
 if(state.avrc===false){setCtl('transport','gone','Media controls are not connected yet. Reconnect your music device.');return;}
 if([...pending.values()].some(p=>['play','next','prev'].includes(p.key)))return;
 send(command,'1','transport','1');render();
}
const transportSetCtl=setCtl;
setCtl=function(id,status,message){
 if(id==='transport'&&status==='gone')message='Media controls unavailable. Check the music device and Bluetooth-board connection.';
 transportSetCtl(id,status,message);
 if(id==='transport')setTimeout(()=>render(),0);
};
const transportResolveAck=resolveAck;
resolveAck=function(a){const p=pending.get(a.seq);transportResolveAck(a);if(p&&['play','next','prev'].includes(p.key)&&a.r==='ok'){
 $('msg-transport').textContent=p.key==='next'?'Next track requested.':p.key==='prev'?'Previous track requested.':'Playback command sent.';
}};
