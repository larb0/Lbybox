// Firmware update from a .bin file (4.3), like the ride tracker: pick the
// file, check it, tap Update. The LED board takes its own firmware over
// Bluetooth and passes the S3's and the BT board's along its wires.
//
// The file is checked here first (it's an ESP image, for which board and
// chip, which version), and again on the board itself (chip, board tag,
// every byte in order, CRC32, the ESP-IDF image check) before anything is
// installed. A new firmware then runs on trial: if it doesn't come up and
// talk to the other boards within two minutes, the board goes back to the
// old one by itself.
(()=>{
 const WINDOW = 8192, CHUNK = 480;
 const BOARD = {led:{name:'LED board',chip:0,ver:()=>vOf(state.fw),secs:n=>n/5000+15},
                s3:{name:'S3 (sound)',chip:9,ver:()=>state.fvs3,secs:n=>n/6000+20},
                bt:{name:'BT board',chip:0,ver:()=>state.fvbt,secs:n=>n/6000+20}};
 const vOf = s => (String(s||'').match(/(\d+\.\d+\.\d+)/)||[])[1];

 // ---- CRC32, the same as the boards (fwupdate.h) ----
 const TABLE = (()=>{const t=new Uint32Array(256);for(let i=0;i<256;i++){let c=i;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[i]=c>>>0;}return t;})();
 function crc32(b){let c=~0;for(let i=0;i<b.length;i++)c=TABLE[(c^b[i])&255]^(c>>>8);return (~c)>>>0;}

 // ---- what is this file? ----
 function inspect(bytes){
  if(bytes.length<65536||bytes[0]!==0xE9)return {err:'That isn’t an ESP32 firmware file (.bin from Sketch › Export Compiled Binary).'};
  const text=new TextDecoder('latin1').decode(bytes);
  const boards=['led','s3','bt'].filter(b=>text.includes('LARBYFW|'+b+'|'));
  if(boards.length!==1)return {err:boards.length?'That file looks like more than one board’s firmware.':'That firmware is from before 4.3 (or not LarbyBox), so it can’t be sent from the app. Use USB for this one.'};
  const board=boards[0],chip=bytes[12]|bytes[13]<<8;
  if(chip!==BOARD[board].chip)return {err:'That file is built for the wrong chip for the '+BOARD[board].name+'.'};
  const m=text.match(new RegExp('LarbyBox '+({led:'LED',s3:'S3',bt:'BT'})[board]+' (\\d+\\.\\d+\\.\\d+)'));
  return {board,ver:m?m[1]:'?',size:bytes.length};
 }
 window.larbyFwInspect=inspect;   // for the tests
 window.larbyFwCrc=crc32;

 // ---- UI: top of the Firmware update card ----
 const ota=$('otaBt').closest('details');
 ota.querySelector('summary').textContent='Firmware update';
 const body=ota.querySelector('.category-body')||ota;
 const box=document.createElement('div');box.className='fw-app';
 box.innerHTML='<h3>Update from a file</h3>'+
  '<p class="hint">In Arduino: Sketch › Export Compiled Binary, then pick the <b>.ino.bin</b> here. The app works out which board it’s for. Keep this page open and the screen on until it says done.</p>'+
  '<label class="fw-pick"><input type="file" id="fwFile" accept=".bin,application/octet-stream"><span>Choose firmware file</span></label>'+
  '<div class="fw-info" id="fwInfo"></div>'+
  '<div class="fw-bar" id="fwBar" hidden><i id="fwFill"></i></div>'+
  '<div class="row"><button type="button" id="fwGo" hidden>Update</button><button type="button" id="fwStop" hidden>Cancel</button></div>'+
  '<div class="ctl" id="ctl-fw"><div class="state"></div><div class="ctl-msg" id="msg-fw"></div></div>'+
  '<h3 style="margin-top:20px">Backup: Wi-Fi update mode</h3>';
 body.prepend(box);
 const info=$('fwInfo'),go=$('fwGo'),stop=$('fwStop'),bar=$('fwBar'),fill=$('fwFill'),msg=$('msg-fw');
 let file=null,job=null;

 $('fwFile').addEventListener('change',async e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;
  load(new Uint8Array(await f.arrayBuffer()),f.name);
 });
 function load(bytes,name){
  const r=inspect(bytes);msg.textContent='';
  if(r.err){file=null;info.textContent=r.err;go.hidden=true;return;}
  file={...r,bytes,name};
  const now=BOARD[r.board].ver();
  info.innerHTML='<b>'+BOARD[r.board].name+'</b> firmware <b>'+r.ver+'</b>'+(now?' · running '+now:'')+
   ' · '+(r.size/1048576).toFixed(2)+' MB · about '+Math.ceil(BOARD[r.board].secs(r.size)/60)+' min'+
   (r.board==='bt'?'<br><small>Your phone is disconnected while the BT board updates. Leave it disconnected until it’s done.</small>':r.board==='s3'?'<br><small>The speaker goes quiet while the S3 updates.</small>':'<br><small>The app drops out for a few seconds while the LED board restarts, then reconnects.</small>');
  go.hidden=false;render();
 }
 window.larbyFwLoad=load;   // for the tests

 // Confirmation that stays until you dismiss it, on whatever page you're on.
 const done=document.createElement('div');done.className='fw-done';done.hidden=true;done.setAttribute('role','status');
 done.innerHTML='<span></span><button type="button">OK</button>';document.body.append(done);
 done.querySelector('button').addEventListener('click',()=>{done.hidden=true;});
 function fwDone(t){done.querySelector('span').textContent=t;done.hidden=false;}

 // ---- talking to the speaker ----
 const waiters=new Map();
 function ask(key,value){return new Promise(res=>{send(key,value,'fw');const mine=seq;waiters.set(mine,res);
  setTimeout(()=>{if(waiters.has(mine)){waiters.delete(mine);res({r:'timeout'});}},ACK_TIMEOUT_SLOW+500);});}
 const beforeAck=resolveAck;
 resolveAck=function(a){beforeAck(a);const w=waiters.get(a.seq);if(w){waiters.delete(a.seq);w(a);}};
 const beforeState=handleState;
 handleState=function(s){beforeState(s);if(!job)return;
  if(s.fwok!==undefined)job.acked=Number(s.fwok);
  if(s.fwnote)console.log('[fw]',s.fwnote);
  if(s.fwerr)job.err=String(s.fwerr);};

 const REASON={wrong_board:'that file is for a different board',wrong_chip:'that file is for a different chip',crc_mismatch:'the data got damaged on the way (try again)',
  out_of_order:'a piece went missing (try again)',overrun:'it arrived too fast (try again)',timeout:'it stopped arriving',not_firmware:'that isn’t firmware',
  no_space:'it doesn’t fit (wrong partition scheme?)',image_check:'the board rejected the image',incomplete:'not all of it arrived',gone:'that board isn’t answering',restarted:'a new update started',not_started:'the board restarted partway (try again)'};
 const why=r=>REASON[r]||r||'no reply';

 go.addEventListener('click',async()=>{
  if(!file||job)return;
  if(!fwChar){msg.textContent='The LED board needs 4.3 or later (by USB once) before it can take updates from the app.';return;}
  if(file.board!=='led'&&!goldReady(file.board)){msg.textContent='The '+BOARD[file.board].name+' isn’t connected.';return;}
  if(!confirm('Update the '+BOARD[file.board].name+' to '+file.ver+'? Keep this page open until it finishes.'))return;
  const f=file,crc=crc32(f.bytes);
  // The BT board restarts if it writes a big piece of flash while music is
  // streaming, so the phone goes first. It can come back once this is done.
  if(f.board==='bt'&&state.bt){
   job={acked:0,err:null,stop:false};go.disabled=true;msg.textContent='Disconnecting the phone…';send('btkick','1','btdev','kick');
   for(let i=0;i<30&&state.bt!==false;i++)await new Promise(r=>setTimeout(r,300));
   if(state.bt!==false){job=null;msg.textContent='Couldn’t disconnect the phone. Turn its Bluetooth off, then try again.';render();return;}
  }
  const t0=performance.now();
  job={acked:0,err:null,stop:false};go.hidden=true;stop.hidden=false;bar.hidden=false;fill.style.width='0%';
  let lock=null;try{lock=await navigator.wakeLock?.request('screen');}catch(e){}
  const end=(text)=>{msg.textContent=text;stop.hidden=true;go.hidden=!file;job=null;lock?.release?.().catch(()=>{});render();};
  const a=await ask('fwbegin',f.board+','+f.size+','+crc.toString(16).padStart(8,'0'));
  if(a.r!=='ok'){end('Couldn’t start: '+why(a.v||a.r)+'.');return;}
  let sent=0;
  try{
   while(job.acked<f.size){
    if(job.err)throw new Error(why(job.err));
    if(job.stop)throw new Error('cancelled');
    if(!device?.gatt?.connected)throw new Error('the speaker disconnected');
    if(sent<f.size&&sent-job.acked<WINDOW){
     const n=Math.min(CHUNK,f.size-sent),pkt=new Uint8Array(4+n);
     new DataView(pkt.buffer).setUint32(0,sent,true);pkt.set(f.bytes.subarray(sent,sent+n),4);
     await writeRaw(fwChar,pkt);sent+=n;
    } else await new Promise(r=>setTimeout(r,40));
    const pct=job.acked/f.size,el=(performance.now()-t0)/1000;
    fill.style.width=(pct*100).toFixed(1)+'%';
    msg.textContent='Sending… '+Math.round(pct*100)+'%'+(pct>0.03?' · '+Math.ceil(el/pct*(1-pct)/60)+' min left':'');
   }
  }catch(e){
   if(device?.gatt?.connected)send('fwabort','1');
   end('Stopped: '+e.message+'. Nothing was changed on the speaker.');return;
  }
  msg.textContent='Checking and installing…';
  const fin=await ask('fwend','1');
  if(fin.r!=='ok'){end('Not installed: '+why(fin.v||fin.r)+'. The speaker carries on with its old firmware.');return;}
  fill.style.width='100%';
  msg.textContent='Installed. The '+BOARD[f.board].name+' is restarting…'+(f.board==='led'?' The app reconnects by itself.':'');
  const want=f.ver,started=Date.now();
  const check=()=>{const v=BOARD[f.board].ver();
   if(v===want){end('');fwDone('✓ '+BOARD[f.board].name+' updated to '+want);return;}
   if(!lastDevice||(!device&&!reconnecting)){end('Installed. Connect again to check the version.');return;}
   if(Date.now()-started>150000){end('The '+BOARD[f.board].name+' is running '+(v||'?')+', not '+want+'. If the new firmware doesn’t start properly the board goes back to its old one by itself.');return;}
   setTimeout(check,1000);};
  setTimeout(check,4000);
 });
 stop.addEventListener('click',()=>{if(job)job.stop=true;});
 const beforeRender=render;
 render=function(){beforeRender();
  go.disabled=!!job||!device?.gatt?.connected;
  $('fwFile').disabled=!!job;
  $('pFw').textContent=device?['LED '+(vOf(state.fw)||'?'),'S3 '+(state.fvs3||'?'),'BT '+(state.fvbt||'?')].join(' · '):'—';
 };
 render();
})();
