// Sag calibration (4.2): a button in the battery card that measures how far the
// battery voltage drops with music and with the LEDs, then offers values for
// the Sag fix curve and LED fix. Nothing changes until you tap Apply, and
// Apply only sets them live - Save keeps them, like any other edit.
//
// How: for about 2.5 minutes the app steps the volume from silent up to where
// you had it, switching the lights off and on at each step, and records the
// live battery voltage, the output level and the LED current once a second.
// A least-squares fit separates the three things moving the voltage:
//   V = rest + drift*t - music*P - leds*I
// P is the average output power (what the sag curve is indexed by), I the LED
// current in amps. The drift term soaks up the pack slowly emptying.
(()=>{
 const LEVELS=[0,.35,.6,.8,1], PHASE_S=14, SETTLE_S=5;

 // Least squares on rows [1, t, P(, I)] -> coefficients and their standard errors.
 // The LED column is left out when the LED current never changed.
 function fit(rows,withLeds){
  const X=r=>withLeds?[1,r.t,r.p,r.i]:[1,r.t,r.p];
  const k=withLeds?4:3,A=Array.from({length:k},()=>Array(k).fill(0)),b=Array(k).fill(0);
  for(const r of rows){const x=X(r);for(let a=0;a<k;a++){b[a]+=x[a]*r.v;for(let c=0;c<k;c++)A[a][c]+=x[a]*x[c];}}
  const inv=invert(A);if(!inv)return null;
  const beta=inv.map(row=>row.reduce((s,v,j)=>s+v*b[j],0));
  let ssr=0;for(const r of rows){const x=X(r);const e=r.v-x.reduce((s,v,j)=>s+v*beta[j],0);ssr+=e*e;}
  const s2=ssr/Math.max(1,rows.length-k);
  return {beta,se:inv.map((row,j)=>Math.sqrt(Math.max(0,s2*row[j]))),noise:Math.sqrt(s2)};
 }
 function invert(M){const n=M.length,a=M.map((r,i)=>[...r,...Array.from({length:n},(_,j)=>i===j?1:0)]);
  for(let c=0;c<n;c++){let p=c;for(let r=c+1;r<n;r++)if(Math.abs(a[r][c])>Math.abs(a[p][c]))p=r;
   if(Math.abs(a[p][c])<1e-12)return null;[a[c],a[p]]=[a[p],a[c]];const d=a[c][c];for(let j=0;j<2*n;j++)a[c][j]/=d;
   for(let r=0;r<n;r++)if(r!==c){const f=a[r][c];for(let j=0;j<2*n;j++)a[r][j]-=f*a[c][j];}}
  return a.map(r=>r.slice(n));}

 // Fit -> proposed values, or a reason it can't be trusted.
 function propose(rows){
  if(rows.length<40)return {err:'Not enough readings. Keep the app open on this page for the whole run.'};
  const pMax=Math.max(...rows.map(r=>r.p)),iVar=rows.some(r=>r.i>0.15)&&rows.some(r=>r.i<0.05);
  if(pMax<0.004)return {err:'The music was too quiet to measure. Turn it up (the loudest you normally play) and try again.'};
  const f=fit(rows,iVar);
  if(!f)return {err:'The readings didn’t vary enough to separate music from lights. Try again with a bass-heavy track.'};
  const music=-f.beta[2],musicSe=f.se[2],leds=iVar?-f.beta[3]:null;
  if(!(music>0)||musicSe>music*0.4)return {err:'The voltage didn’t follow the music clearly (noise '+(f.noise*1000).toFixed(0)+' mV). Try again with steadier, louder music.'};
  const sag=SAG_DB.map(db=>Math.min(SAG_VMAX,Math.max(0,Math.round(music*Math.pow(10,db/10)*100)/100)));
  for(let j=1;j<SAG_N;j++)if(sag[j]<sag[j-1])sag[j]=sag[j-1];
  const led=leds===null?null:Math.min(1.5,Math.max(0,Math.round(leds*2*100)/100));   // pwLed is volts at 2 A
  return {sag,led,confidence:Math.max(0,Math.round(100-musicSe/music*250))};
 }
 window.larbyCalibPropose=propose;   // for the tests

 // ---- UI: under the sag curve ----
 const anchor=$('ctl-pwSagReset');
 const box=document.createElement('div');box.className='calib';box.dataset.board='bt';
 box.innerHTML='<div class="ctl-hd" style="margin-top:18px"><label>Calibrate</label><span class="val" id="calibState"></span></div>'+
  '<p class="setting-help">Works out the Sag fix curve and LED fix for you. On battery, play a bass-heavy track and set the volume to the loudest you normally use, then press Calibrate and keep this page open. For about 2&frac12; minutes the volume steps up from silent to that level and the lights switch off and on; both go back to how they were afterwards. Nothing changes until you tap Apply.</p>'+
  '<div class="row"><button type="button" id="calibGo">Calibrate</button><button type="button" id="calibApply" hidden>Apply</button></div>'+
  '<div class="calib-out" id="calibOut"></div>';
 anchor.after(box);
 const go=$('calibGo'),apply=$('calibApply'),out=$('calibOut'),st=$('calibState');
 let run=null,result=null;
 const fmt=s=>Math.floor(s/60)+':'+String(Math.round(s%60)).padStart(2,'0');
 function finish(msg){
  if(run){clearInterval(run.timer);
   if(device?.gatt?.connected){send('vol',String(run.vol0),'vol',run.vol0);send('lights',run.lights0?'1':'0','lights',run.lights0?1:0);}}
  run=null;go.textContent='Calibrate';st.textContent='';if(msg!==undefined)out.textContent=msg;
 }
 go.addEventListener('click',()=>{
  if(run){finish('Cancelled. Volume and lights are back how they were.');return;}
  result=null;apply.hidden=true;
  if(state.onPsu){out.textContent='Run it on battery: the sag fix isn’t used on the 24 V supply.';return;}
  if(!goldReady('bt')||!goldReady('s3')){out.textContent='Needs the speaker fully connected.';return;}
  const vol0=Number(state.vol);
  if(!(vol0>0)){out.textContent='Turn the volume up to the loudest you normally use first.';return;}
  if(state.playing===false){out.textContent='Start some music first (a bass-heavy track works best).';return;}
  run={vol0,lights0:state.lights!==false,rows:[],t0:performance.now(),phase:-1};
  go.textContent='Cancel';out.textContent='';
  const total=LEVELS.length*2*PHASE_S;
  run.timer=setInterval(()=>{
   const el=(performance.now()-run.t0)/1000,ph=Math.floor(el/PHASE_S);
   if(!device?.gatt?.connected){finish('Stopped: the speaker disconnected.');return;}
   if(!goldReady('bt')||!goldReady('s3')){finish('Stopped: lost connection to a board.');return;}
   if(state.onPsu){finish('Stopped: the speaker switched to the 24 V supply.');return;}
   if(ph>=LEVELS.length*2){const rows=run.rows;finish();result=propose(rows);show();return;}
   if(ph!==run.phase){run.phase=ph;
    const lvl=LEVELS[ph>>1],lightsOn=!(ph&1);
    send('vol',String(Math.round(run.vol0*lvl)),'vol',Math.round(run.vol0*lvl));
    send('lights',lightsOn?'1':'0','lights',lightsOn?1:0);}
   st.textContent='Step '+(run.phase+1)+' of '+LEVELS.length*2+' · '+fmt(total-el)+' left';
   if(el-run.phase*PHASE_S<SETTLE_S)return;               // let readings catch up after a change
   const v=Number(state.vBatt),db=Number(state.outDb),ma=Number(state.ledMa);
   if(!(v>5))return;
   run.rows.push({t:el/60,v,p:Number.isFinite(db)&&db>-99?Math.pow(10,db/10):0,i:Number.isFinite(ma)?ma/1000:0});
  },1000);
 });
 function show(){
  if(!result||result.err){out.textContent=result?result.err:'';apply.hidden=true;return;}
  out.innerHTML='Music: <b>+'+result.sag[SAG_N-2].toFixed(2)+' V</b> at '+SAG_DB[SAG_N-2]+' dB, <b>+'+result.sag[3].toFixed(2)+' V</b> at '+SAG_DB[3]+' dB'+
   (result.led===null?' &middot; LEDs: not measured (they stayed off)':' &middot; LED fix: <b>'+result.led.toFixed(2)+' V</b>')+
   '<br><small>Confidence about '+result.confidence+'%. Apply sets these live; Save keeps them.</small>';
  apply.hidden=false;
 }
 apply.addEventListener('click',()=>{
  if(!result||result.err)return;
  if(!Array.isArray(state.pwSagG)){out.textContent='Battery sag curve not loaded yet. Try again in a moment.';return;}
  result.sag.forEach((v,i)=>{state.pwSagG[i]=v;send('pwG'+i,v.toFixed(2),'pwSag',v);});
  if(result.led!==null){state.pwLed=result.led;send('pwLed',result.led.toFixed(2),'pwSoc',result.led);}
  refreshSocEditor();apply.hidden=true;out.textContent='Applied. Press Save to keep them.';result=null;
 });
 const before=render;render=function(){before();go.disabled=go.disabled&&!run;};
})();
