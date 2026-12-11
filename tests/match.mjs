import {chromium} from 'playwright'
import {writeFileSync,mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const portable=pathToFileURL(resolve('../Vesper.html')).href
const http='http://127.0.0.1:4186/'
const mode=process.argv[2]||'p2p',out=process.env.OUT||'artifacts/local-run/',record=mode==='p2p'
mkdirSync(out,{recursive:true})
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu','--use-angle=d3d11','--disable-background-timer-throttling','--disable-backgrounding-occluded-windows','--disable-renderer-backgrounding']})
const issues=[],logs=[],w=1440,h=900,ws=mode==='ws'
const sleep=n=>new Promise(r=>setTimeout(r,n))
function log(...s){logs.push(s);console.log(...s)}
async function player(url,name,phone=false){
 const p=await browser.newPage({viewport:phone?{width:390,height:844}:{width:w,height:h},hasTouch:phone,isMobile:phone})
 p.name=name;p.phone=phone
 p.on('pageerror',e=>{issues.push(String(e));log('ERROR',name,e.message.slice(0,220))})
 p.on('console',m=>{if(m.type()==='error'||m.type()==='warning'){issues.push(m.text().slice(0,300));log(name,m.type(),m.text().slice(0,200))}})
 p.on('response',r=>{if(r.status()>=400){log(name,r.status(),r.url().slice(0,100));issues.push(r.status())}})
 p.on('worker',worker=>log(name,'worker',worker.url().slice(0,65)))
 await p.addInitScript(()=>{
  window.soundStats={names:[],rms:0,peaks:0}
  window.answers=[]
  const Native=window.Worker
  window.Worker=class extends Native{constructor(...args){super(...args);this.addEventListener('message',e=>window.answers.push(e.data));this.addEventListener('error',()=>window.answers.push({error:true}))}}
  const gl=WebGL2RenderingContext.prototype, stats=window.gpuStats={calls:0,tris:0,frames:[],peakCalls:0,peakTris:0}
  for(const method of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){
   const old=gl[method]
   gl[method]=function(...args){
    if(this.canvas?.id==='world'){
     stats.calls++
     if(args[0]===this.TRIANGLES)stats.tris+=args[method.includes('Elements')?1:2]/3*(method.includes('Instanced')?args.at(-1):1)
    }
    return old.apply(this,args)
   }
  }
  requestAnimationFrame(function frame(t){
   if(stats.calls>0){
    stats.frames.push([t,stats.calls,Math.round(stats.tris)])
    stats.peakCalls=Math.max(stats.peakCalls,stats.calls);stats.peakTris=Math.max(stats.peakTris,Math.round(stats.tris));stats.calls=stats.tris=0
   }
   requestAnimationFrame(frame)
  })
  const connect=AudioNode.prototype.connect
  AudioNode.prototype.connect=function(...args){
   if(args[0]===this.context.destination&&!window.output){
    const ctx=this.context,a=window.output=ctx.createMediaStreamDestination(),meter=ctx.createAnalyser()
    window.ctx=ctx
    connect.call(this,a);connect.call(this,meter)
    const data=new Float32Array(2048)
    setInterval(()=>{meter.getFloatTimeDomainData(data);let sum=0;for(const v of data)sum+=v*v;window.soundStats.rms=Math.sqrt(sum/data.length);window.soundStats.peaks=Math.max(window.soundStats.peaks,window.soundStats.rms)},50)
   }
   return connect.apply(this,args)
  }
  const start=AudioBufferSourceNode.prototype.start
  AudioBufferSourceNode.prototype.start=function(...a){window.soundStats.names.push(this.buffer?.duration.toFixed(2));return start.apply(this,a)}
 })
 p.setDefaultTimeout(12000)
 await p.goto(url);await p.evaluate(()=>document.fonts.ready);await sleep(590)
 return p
}
const shot=(p,n)=>p.screenshot({path:out+mode+'-'+n+'.png'})
const act=async(p,a)=>{const b=p.locator('[data-do="'+a+'"]').first();await (p.phone?b.tap():b.click())}
const ui=(p,id)=>p.locator('#'+id).innerText()
const point=(p,sq,black=false)=>{
 const W=p.phone?390:w,H=p.phone?844:h,aspect=W/H,angle=1.04,sg=black?-1:1
 const x=(sq.charCodeAt(0)-100.5)*sg,z=(4.5-Number(sq[1]))*sg-.12
 const c=Math.cos(angle),s=Math.sin(angle),d=Math.max((4.58*s+.4)/(.268*.844),4.59/(.268*aspect*(p.phone?.94:.73)))+c*4.58
 const F=H/2/Math.tan(Math.PI/12)/(d+.27*s-z*c)
 return [W/2+x*F,H/2+(.27*c+z*s)*F]
}
const pick=(p,sq,black=false)=>p.phone?p.touchscreen.tap(...point(p,sq,black)):p.mouse.click(...point(p,sq,black))
async function play(p,move,b,wait=1250){
 await p.waitForFunction(()=>/Sua vez|Você está em xeque/.test(document.querySelector('#turn').textContent))
 await pick(p,move.slice(0,2),b);await sleep(125);await pick(p,move.slice(2,4),b)
 await sleep(wait)
 log(p.name,move,(await ui(p,'turn')),(await p.locator('#ledger').textContent()).slice(-65))
}
async function recordStart(p){
 await p.evaluate(()=>{
  const audio=window.output.stream.getAudioTracks()[0]
  const chunks=[],video=document.querySelector('canvas').captureStream(30)
  video.addTrack(audio)
  const rec=window.rec=new MediaRecorder(video,{mimeType:'video/webm;codecs=vp8,opus',videoBitsPerSecond:6000000})
  rec.ondataavailable=e=>chunks.push(e.data)
  window.done=new Promise(res=>rec.onstop=()=>{const r=new FileReader();r.onload=()=>res(r.result.split(',')[1]);r.readAsDataURL(new Blob(chunks))})
  rec.start(500)
 })
}
async function recordEnd(p,n){
 const data=await p.evaluate(async()=>{window.rec.stop();return await window.done})
 writeFileSync(out+n+'.webm',Buffer.from(data,'base64'))
}
try{
 if(mode==='ai'||mode==='mobile'){
  const p=await player(mode==='ai'?portable:http,mode,mode==='mobile')
  if(mode==='ai')await p.context().setOffline(true)
  await shot(p,'home');await act(p,'solo');await act(p,'level-3');await act(p,'horse-b');await shot(p,'setup')
  await act(p,'start');await sleep(1110);await shot(p,'mount')
  await p.locator('#skip').waitFor({state:'hidden'})
  await shot(p,'active');await pick(p,'e2');await sleep(280);await shot(p,'selected');await pick(p,'e4')
  await p.waitForFunction(()=>document.querySelectorAll('#ledger b').length===2&&document.querySelector('#ledger b:nth-child(3)').innerText!=='·')
  await sleep(1250);await shot(p,'reply');log('AI played',await p.locator('#ledger').textContent())
  const answers=await p.evaluate(()=>window.answers)
  log('worker reply',answers)
  assert(answers[0]?.to&&!answers[0]?.error)
  if(mode==='ai'){
   const mate=await p.evaluate(()=>new Promise(res=>{
    const w=new Worker(window.VESPER_WORKER)
    w.onmessage=e=>{w.terminate();res(e.data)}
    w.onerror=()=>res(null)
    w.postMessage({history:['f2f3','e7e5','g2g4'].map(m=>({from:m.slice(0,2),to:m.slice(2,4)})),level:3})
   }))
   assert.equal(mate.from+mate.to,'d8h4');log('OFFLINE MATE',mate)
  }
  await act(p,'undo');await sleep(450);assert((await p.locator('#ledger').textContent()).includes('Nenhum lance'))
  await act(p,'camera');await sleep(700);await shot(p,'top');await act(p,'camera');await sleep(700);await shot(p,'rider')
  await act(p,'sound');await sleep(800);log('mute',await p.evaluate(()=>soundStats.rms))
  await act(p,'sound');await sleep(700);log('audio',await p.evaluate(()=>soundStats))
  await act(p,'pause');await act(p,'music');await act(p,'cinema');await act(p,'restart')
  await act(p,'skip');await sleep(460);await shot(p,'retry')
  assert.equal(await ui(p,'turn'),'Sua vez')
  log('OK',mode)
 }else{
  const a=await player(ws?http:portable,'white'),b=await player(ws?http:portable,'black',ws)
  for(const p of [a,b]){
   await act(p,'online');if(ws)await act(p,'transport')
   if(p===b){await act(b,'horse-b');await act(b,'join-true')}
  }
  await act(a,'start');await a.locator('.room').waitFor()
  const code=await a.locator('.room').innerText()
  await shot(a,'waiting')
  await b.locator('#code').fill(code);await act(b,'start')
  await a.locator('#skip').waitFor();if(record)await recordStart(a)
  await sleep(945);await shot(a,'jump');await shot(b,'jumpBlack')
  await a.locator('#skip').waitFor({state:'hidden'});await b.locator('#skip').waitFor({state:'hidden'})
  if(record)await recordEnd(a,'mount')
  await shot(b,'black');await shot(a,'white')
  log('JOIN',mode,await ui(a,'turn'),await ui(b,'turn'))
  for(const [i,m] of ['f2f3','e7e5','g2g4','d8h4'].entries())await play(i%2?b:a,m,!!(i%2))
  await a.locator('#question').waitFor()
  log('RESULT',await ui(a,'question'),await ui(b,'question'))
  assert.equal(await ui(a,'question'),'Derrota');assert.equal(await ui(b,'question'),'Vitória')
  await shot(b,'mate')
  await act(a,'rematch');await act(b,'rematch');await a.locator('#skip').waitFor()
  await act(a,'skip');await act(b,'skip');await sleep(520)
  if(mode==='promotion'){
   for(const [i,m] of ['a2a4','h7h5','a4a5','h5h4','a5a6','h4h3','a6b7','h3g2'].entries())await play(i%2?b:a,m,!!(i%2),i>=6?2850:1100)
   await pick(a,'b7');await sleep(220);await pick(a,'a8');await sleep(400);await shot(a,'promotion')
   await act(a,'promote-n');await sleep(3200)
   assert((await a.locator('#ledger').textContent()).includes('=C'))
   await shot(a,'promoted')
  }else if(ws){
   await play(a,'e2e4',false);await b.reload();await b.locator('#turn').waitFor();await sleep(1050)
   await play(b,'d7d5',true);await play(a,'e4d5',false,3000)
   log('RELOAD AND CAPTURE',await b.locator('#ledger').textContent())
   assert((await b.locator('#ledger').textContent()).includes('exd5'))
  }else{
   for(const [i,m] of ['e2e4','e7e5','g1f3','b8c6'].entries())await play(i%2?b:a,m,!!(i%2))
   await recordStart(a)
   await play(a,'f3e5',false,740);await shot(a,'flying');await sleep(275);await shot(a,'strike');await sleep(220);await shot(a,'shards');await sleep(1360)
   await play(b,'c6e5',true,2980);await recordEnd(a,'capture')
   await shot(a,'after')
   assert((await a.locator('#ledger').textContent()).includes('Cxe5'))
   log('AUDIO',await a.evaluate(()=>window.soundStats))
  }
  await act(b,'pause');await act(b,'resign');await act(b,'doResign');await sleep(450)
  log('RESIGN',await ui(a,'question'),await ui(b,'question'))
  assert.equal(await ui(a,'question'),'Vitória');assert.equal(await ui(b,'question'),'Derrota')
 }
 for(const c of browser.contexts())for(const page of c.pages()){
   log('GRAPHICS',page.name,await page.evaluate(()=>{
    const s=window.gpuStats,frames=s.frames,gl=document.getElementById('world').getContext('webgl2')
    const dur=frames.slice(1).map((a,i)=>a[0]-frames[i][0]).sort((a,b)=>a-b)
    return {gpu:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),rendered:frames.length,medianMs:dur[Math.floor(dur.length*.5)],p95Ms:dur[Math.floor(dur.length*.95)],idle:frames.at(-1),peakCalls:s.peakCalls,peakTris:s.peakTris}
   }))
  }
 log('ISSUES',issues)
}catch(e){
 console.error(e);for(const c of browser.contexts())for(const p of c.pages()){await shot(p,'fail-'+p.name);log((await p.locator('body').innerText()).slice(0,480))}process.exitCode=1
}finally{writeFileSync(out+mode+'-log.json',JSON.stringify({logs,issues},null,2));await browser.close()}

