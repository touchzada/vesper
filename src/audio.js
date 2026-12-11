import {asset} from './files.js'
const names=['mover','queda','ruptura','montar','evocar','xeque','vitoria','sala','vesper']
const files=Object.fromEntries(names.map(n=>[n,fetch(asset('/som/'+n+'.mp3')).then(r=>r.arrayBuffer())]))
let ctx,bus,music,send,ready,run=true
const buffers={},loops=[],active=new Set()
export const prefs={sound:localStorage.getItem('vesperSound')!=='0',music:localStorage.getItem('vesperMusic')!=='0'}
export function toggle(k){
 prefs[k]=!prefs[k];localStorage.setItem(k==='sound'?'vesperSound':'vesperMusic',prefs[k]?'1':'0')
 levels()
}
function levels(){
 if(!ctx)return
 bus.gain.setTargetAtTime(prefs.sound&&run?.88:0,ctx.currentTime,.05)
 music.gain.setTargetAtTime(prefs.music?.31:0,ctx.currentTime,.1)
}
export function unlock(){
 if(ctx){if(ctx.state==='suspended')ctx.resume();return}
 ctx=new AudioContext()
 const limiter=ctx.createDynamicsCompressor()
 limiter.threshold.value=-11;limiter.ratio.value=6;limiter.connect(ctx.destination)
 bus=ctx.createGain();music=ctx.createGain();music.connect(bus);bus.connect(limiter)
 send=ctx.createGain();send.gain.value=.23
 const reverb=ctx.createConvolver(),impulse=ctx.createBuffer(2,ctx.sampleRate*2,ctx.sampleRate)
 for(let ch=0;ch<2;ch++){const a=impulse.getChannelData(ch); for(let i=0;i<a.length;i++)a[i]=(Math.random()*2-1)*(1-i/a.length)**3}
 reverb.buffer=impulse;send.connect(reverb).connect(bus);levels()
 ready=Promise.all(names.map(async n=>{
  const data=buffers[n]=await ctx.decodeAudioData(await files[n])
  if(n==='sala'||n==='vesper'){
   const s=ctx.createBufferSource(),g=ctx.createGain();s.buffer=data;s.loop=true
   g.gain.value=n==='sala'?.21:1;s.connect(g).connect(n==='sala'?bus:music);s.start();loops.push(s)
  }
 }))
}
export function sound(n,gain=.65,rate=1){
 if(!ctx||!run)return
 if(!buffers[n]){ready?.then(()=>sound(n,gain,rate));return}
 const s=ctx.createBufferSource(),g=ctx.createGain()
 s.buffer=buffers[n];s.playbackRate.value=rate;g.gain.value=gain
 s.connect(g);g.connect(bus);g.connect(send);s.start();active.add(s);s.onended=()=>active.delete(s)
}
export function chime(note=69,volume=.058){
 if(!ctx||!run)return
 const t=ctx.currentTime
 for(const [h,w] of [[1,1],[2.003,.4],[3.998,.15]]){
  const src=ctx.createOscillator(),g=ctx.createGain()
  src.frequency.value=440*2**((note-69)/12)*h
  g.gain.setValueAtTime(.00001,t);g.gain.exponentialRampToValueAtTime(volume*w,t+.012)
  g.gain.exponentialRampToValueAtTime(.00001,t+1.3/Math.sqrt(h))
  src.connect(g);g.connect(send);g.connect(bus);src.start();src.stop(t+1.35)
 }
}
export function silence(){for(const source of active)source.stop()}
document.addEventListener('visibilitychange',()=>{run=!document.hidden;levels()})
document.addEventListener('pointerdown',unlock,{capture:true})
document.addEventListener('keydown',unlock,{capture:true})
