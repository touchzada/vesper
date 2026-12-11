import * as T from 'three'
import {makePiece} from './pieces.js'
import {pos,buildHall,plane,texture,radial} from './hall.js'
import {effects,glyph} from './effects.js'
import {sound} from './audio.js'

const v=(...args)=>new T.Vector3(...args), clamp=x=>Math.min(1,Math.max(0,x)), ease=x=>(x=clamp(x),x*x*(3-2*x))
const idx=i=>'abcdefgh'[i%8]+(8-Math.floor(i/8))
const lengths={p:.82,r:1.04,k:1.54,q:1.42,b:1.39,n:1.26}
export function arena(canvas,onPick,onCamera){
 const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',alpha:false})
 renderer.info.autoReset=false;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false
 renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.94
 const camera=new T.PerspectiveCamera(30,1,.06,85),scene=new T.Scene()
 const hall=buildHall(scene,renderer),fx=effects(scene)
 const shadow=radial([[0,'#000000ef'],[.55,'#000000b8'],[.74,'#0000004f'],[1,'#00000000']])
 const penumbra=plane(shadow,.97,.76)
 const gl=glyph(),valid=texture(128,c=>{
  c.fillStyle='#ffffff';c.beginPath();c.arc(64,64,25,0,6.29);c.fill()
  c.lineWidth=6;c.strokeStyle='white';c.beginPath();c.arc(64,64,46,0,6.29);c.stroke()
 })
 const edge=texture(256,c=>{
  c.strokeStyle='white';c.lineWidth=6;c.strokeRect(5,5,246,246);c.lineWidth=2;c.strokeRect(13,13,230,230)
 })
 const board=new Map(),all=[],indicators=new T.Group();scene.add(indicators)
 const markers=[]
 for(let i=0;i<64;i++){
  const a=plane(null,.98,.49),b=plane(edge,.97,.89)
  a.position.copy(pos(idx(i),.007));b.position.copy(pos(idx(i),.012))
  b.renderOrder=2;a.renderOrder=1;indicators.add(a,b)
  markers.push({a,b,sq:idx(i)})
 }
 const pointer=new T.Vector2(),ray=new T.Raycaster(),ground=new T.Plane(v(0,1,0),0)
 const here=v(),at=v(),eye=v(),focus=v(),target=v(),direction=v(),basis=v(),axis=v(),temp=v(),ex=v()
 let side='w',sign=1,view='strategy',zoom=1,yaw=0,pitch=0,cinema=true
 let busy=null,active=false,hover='',picked='',last=null,check='',dests=[],drag=null,aim=null,raf,stamp,renderTime=0
 let running=0,transition=null
 const previousEye=v(),previousTarget=v()
 function resize(){
  const w=innerWidth,h=innerHeight
  renderer.setPixelRatio(Math.min(devicePixelRatio,w<740?1.56:1.55,Math.sqrt(3100000/(w*h))))
  renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()
 }
 resize();addEventListener('resize',resize)
 function newUnit(type,color,square,mounted=false){
  const p=makePiece(type,color),ao=penumbra.clone()
  p.position.copy(pos(square));scene.add(p,ao)
  if(mounted)p.userData.rider.visible=true
  const unit={type,color,square,p,ao,mounted,attack:0,walk:0}
  all.push(unit);board.set(square,unit);return unit
 }
 function disposeUnit(u){
  if(!u)return
  scene.remove(u.p,u.ao)
  if(board.get(u.square)===u)board.delete(u.square)
  all.splice(all.indexOf(u),1)
 }
 function clear(){
  transition=null;active=false;cancelAnimationFrame(raf);drag=null
  if(busy){const a=busy;busy=null;a.resolve(false)}
  for(const {p,ao} of all)scene.remove(p,ao)
  const escaping=scene.getObjectByName('escape');if(escaping)scene.remove(escaping);board.clear();all.length=0;fx.clear();hover=picked=check='';last=null;dests=[];aim=null
 }
 function mountAt(moves,horses){
  const seats={w:horses.w+'1',b:horses.b+'8'}
  for(const m of moves)for(const side of ['w','b']){
   if(seats[side]===m.from)seats[side]=m.to
   else if(seats[side]===m.to)seats[side]=''
  }
  return seats
 }
 function reset(chess,moves,me,horses,intro){
  clear();side=me;sign=me==='w'?1:-1;hall.side(me);resize()
  const s=mountAt(moves,horses)
  for(const row of chess.board())for(const p of row)if(p)newUnit(p.type,p.color,p.square,s[p.color]===p.square&&p.type==='n')
  active=true;running=0;stamp=null;chooseView('strategy');renderer.shadowMap.needsUpdate=true
  const result=intro?mount():Promise.resolve(true)
  raf=requestAnimationFrame(frame);return result
 }
 function animate(duration,apply){
  return new Promise(resolve=>{busy={duration,apply,resolve,t:0};apply(0)})
 }
 function finish(){
  const a=busy;if(!a)return
  a.apply(a.duration);busy=null;aim=null;fx.clear();indicators.visible=true
  for(const u of all){u.p.visible=true;u.attack=u.walk=0}
  renderer.shadowMap.needsUpdate=true;a.resolve(true)
 }
 function mount(){
  const riders=all.filter(u=>u.mounted),hero=riders.find(u=>u.color===side)
  if(!hero)return Promise.resolve(true)
  const home=hero.p.position,dir=Math.sign(home.x)
  let landed=false
  sound('montar',.68)
  return animate(3.18,t=>{
   const u=ease((t-.18)/1.44),jump=Math.sin(u*Math.PI)
   for(const unit of riders){
    const a=unit.p.userData.rider
    a.visible=true;a.scale.setScalar(.8+.2*ease(t/.62))
    a.position.set(Math.sign(unit.p.position.x)*(unit.color==='w'?1:-1)*.37*(1-u),.905-.617*(1-u)+.69*jump,.87*(1-u))
    a.rotation.z=-jump*.32*dir;a.rotation.x=jump*.35
    unit.attack=.67*Math.sin(ease((t-.92)/1.37)*Math.PI)
   }
   if(t>1.61&&!landed){sound('queda',.49,.78);landed=true}
   fx.charge(home,side,clamp(t/2.19),true)
   if(t>2.17)fx.clear()
   eye.set(home.x+dir*(2.74-t*.34),1.32+t*.33,home.z-sign*(2.04+t*.31+.91*jump))
   focus.copy(home);focus.y=.82+u*.08+.285*jump
   aim={eye,focus,blend:1-ease((t-2.02)/1.15),shake:0}
  })
 }
 function move(m){
  const piece=board.get(m.from);if(!piece)return Promise.resolve(false)
  const from=pos(m.from),to=pos(m.to)
  const victim=board.get(m.flags.includes('e')?m.to[0]+m.from[1]:m.to)
  const rookFrom=m.flags.includes('k')?'h':m.flags.includes('q')?'a':null
  const rook=rookFrom?board.get(rookFrom+m.from[1]):null
  const rookSquare=(rookFrom==='a'?'d':'f')+m.from[1]
  const dist=from.distanceTo(to),knight=m.piece==='n'
  const cin=victim&&cinema
  const impact=cin?1.19:victim?.67:Math.min(1.12,.49+dist*.083+(knight?.21:0))
  const duration=impact+(cin?1.28:victim?.68:.13)
  const axis=to.clone().sub(from).normalize(),mid=to.clone().addScaledVector(axis,-.37)
  const vpos=victim?.p.position.clone()
  const rot=Math.atan2(-axis.x*(m.color==='w'?1:-1),-axis.z*(m.color==='w'?1:-1))
  let hit=false,cast=false
  sound('mover',knight?.34:.48,1.06-.057*dist)
  indicators.visible=false
  const flank=axis.z*sign>0?-1:1
  const escaped=victim?.mounted?victim.p.userData.rider.clone():null
  if(escaped){escaped.visible=false;escaped.rotation.y=victim.color==='w'?0:Math.PI;scene.add(escaped);escaped.name='escape'}
  return animate(duration,t=>{
   const u=clamp(t/impact),after=t-impact,hop=Math.sin(u*Math.PI)
   piece.walk=hop;piece.attack=victim?ease((u-.24)/.56)*(1-ease(after/.36)):0
   const travel=ease(u)*(victim?Math.max(0,1-.59/dist):1)+(victim?ease(after/.43)*.59/dist:0)
   piece.p.position.copy(from).lerp(to,travel)
   piece.p.position.y=hop*(knight?1.54:.061)+(victim?.082*Math.sin(Math.PI*clamp(after/.38)):0)
   piece.p.rotation.y=rot*ease(u*4)*(1-ease((after+(victim?0:.28))/(victim?.59:.36)))
   if(rook){
    rook.p.position.copy(pos(rookFrom+m.from[1])).lerp(pos(rookSquare),ease(u));rook.p.position.y=1.28*hop
   }
   if(victim){
    if(u>.39&&!cast){sound('evocar',.52,cin?1.33:1.5);cast=true}
    if(!hit){fx.charge(piece.p.position,m.color,clamp((u-.26)/.92));fx.spell(piece.p.position,vpos,m.piece,m.color,u)}
    if(cin){
     const reach=knight?4.22+hop*2.45:3.84
     focus.copy(mid).addScaledVector(axis,-Math.max(0,piece.p.position.distanceTo(to)-2.15)*.52)
     eye.copy(focus);eye.y=1.61+.98*(1-u)+Math.max(after,0)*.26
     eye.x+=axis.z*flank*reach-axis.x*(1.25-t*.52);eye.z-=axis.x*flank*reach+axis.z*(1.25-t*.52)
     focus.y=knight?.864+hop*.87:.57+hop*.1
     aim={eye,focus,blend:ease(t/.51)*(1-ease((after-.56)/.71)),shake:after>0?Math.exp(-after*11)*.071:0,keep:[piece,victim]}
    }
   }
   if(t>=impact&&!hit){
    hit=true
    if(victim){
     fx.breakAt(vpos,victim.color);disposeUnit(victim)
     sound('ruptura',.96,m.captured==='p'?1.1:.89)
     if(victim.mounted)sound('montar',.42,1.39)
    }else sound('queda',m.piece==='p'?.44:.6,knight?.8:m.color==='w'?1:.91)
   }
   if(victim&&hit)fx.explode(after)
   if(escaped&&hit){
    const u=clamp(after/(cin?1:.55))
    escaped.visible=u<1;escaped.position.copy(vpos).addScaledVector(axis,.96*u)
    escaped.position.y=.905+1.7*u;escaped.scale.setScalar(1-ease(u));escaped.rotation.x=-u*.67
    if(t>=duration)scene.remove(escaped)
   }
   if(t>=duration){
    piece.p.rotation.y=0;piece.p.position.copy(to)
    board.delete(m.from);piece.square=m.to;board.set(m.to,piece)
    if(rook){board.delete(rook.square);rook.square=rookSquare;rook.p.position.copy(pos(rookSquare));board.set(rookSquare,rook)}
    if(m.promotion){disposeUnit(piece);newUnit(m.promotion,m.color,m.to);sound('vitoria',.46,1.24)}
   }
  })
 }
 function chooseView(next){
  if(running>0&&!busy){previousEye.copy(camera.position);previousTarget.copy(target);transition=running}
  view=next;zoom=1;yaw=side==='w'?0:Math.PI;pitch=view==='top'?1.535:view==='rider'?.34:1.04
  onCamera(view)
 }
 function follow(){
  const seat=all.find(u=>u.mounted&&u.color===side)
  return seat||all.find(u=>u.type==='k'&&u.color===side)
 }
 function positionCamera(t){
  const near=innerWidth<760||camera.aspect<1.2,top=view==='top'
  const W=4.59,H=4.58,margin=near?.94:camera.aspect<1.46?.84:.73
  const depth=Math.cos(pitch)*H
  const angle=Math.abs(Math.sin(yaw*2)),factor=1+angle*.318
  const dist=(Math.max((H*Math.sin(pitch)+.4)/(.268*(innerHeight<530?.78:.844)),W/(.268*camera.aspect*margin))+depth)*factor*zoom
  target.set(0,top?.14:.33,top?0:sign*.12)
  let D=dist
  if(view==='rider'){
   const u=follow()
   if(u){target.copy(u.p.position);target.y+=.96;target.z-=.68*sign}
   D=(camera.aspect<1?6.6:5.6)*zoom
  }
  direction.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch))
  camera.position.copy(target).addScaledVector(direction,D)
  if(aim){
   if(camera.aspect<1.05)aim.eye.sub(aim.focus).multiplyScalar(Math.min(1.86,1.05/camera.aspect)).add(aim.focus)
   camera.position.lerp(aim.eye,aim.blend);target.lerp(aim.focus,aim.blend)
   camera.position.y+=aim.shake*Math.sin(t*92);target.x+=aim.shake*Math.cos(t*113)
  }
  if(transition!==null){
   const k=ease((t-transition)/.56)
   if(aim||k>=1)transition=null
   else{camera.position.lerp(previousEye,1-k);target.lerp(previousTarget,1-k)}
  }
  camera.lookAt(target);camera.updateMatrixWorld()
  const cull=aim?.blend>.6||view==='rider'
  if(cull){
   basis.copy(camera.position).sub(target);const len=basis.length();basis.normalize()
   for(const u of all){
    temp.copy(u.p.position);temp.y+=lengths[u.type]*.66;temp.sub(target)
    const along=temp.dot(basis)
    u.p.visible=!!aim?.keep?.includes(u)||along<.68||along>len+.42||temp.addScaledVector(basis,-along).length()>.84
   }
  }else for(const u of all)u.p.visible=true
 }
 function highlight(selection,legal,prev,king){
  picked=selection;last=prev;dests=legal;check=king
 }
 function drawMarks(t){
  for(const {a,b,sq} of markers){
   const dest=dests.find(m=>m.to===sq)
   const c=sq===check?0xff344f:sq===picked?0x26eeec:dest?.captured?0xff5344:dest?0x00efd6:hover===sq?0xffefb8:last&&(last.to===sq||last.from===sq)?0xffb32e:0
   a.visible=b.visible=!!c
   if(!c)continue
   a.material.color.set(c);b.material.color.set(c)
   a.material.opacity=sq===picked?.5:dest?.captured?.52:dest?.33:hover===sq?.18:.35
   const map=dest&&!dest.captured?valid:sq===picked?gl:edge
   if(b.material.map!==map){b.material.map=map;b.material.needsUpdate=true}
   b.scale.setScalar(map===valid?.48+.029*Math.cos(t*5):1)
   if(dest&&!dest.captured)b.material.color.set(0x00444c)
   b.rotation.z=sq===picked?t:.0
  }
 }
 function frame(ts){
  if(!active)return
  const dt=stamp===null?0:Math.min(.15,(ts-stamp)*.001)
  if(stamp!==null&&dt<.0125){raf=requestAnimationFrame(frame);return}
  stamp=ts;running+=dt
  if(busy){
   busy.t+=dt
   if(busy.t>=busy.duration)finish()
   else busy.apply(busy.t)
   renderer.shadowMap.needsUpdate=true
  }
  positionCamera(running);hall.tick(running,camera);drawMarks(running)
  for(const u of all){
   u.p.userData.tick(running,u.attack,u.walk)
   u.ao.visible=u.p.visible;u.ao.position.set(u.p.position.x,.005,u.p.position.z)
   u.ao.scale.setScalar(Math.max(.05,1-u.p.position.y*.52))
  }
  const t=performance.now();renderer.info.reset();renderer.render(scene,camera);renderTime=performance.now()-t;raf=requestAnimationFrame(frame)
 }
 function pick(x,y){
  pointer.set(x/innerWidth*2-1,1-y/innerHeight*2)
  ray.setFromCamera(pointer,camera)
  if(!ray.ray.intersectPlane(ground,here))return ''
  const i=Math.floor(here.x+4),j=Math.floor(here.z+4)
  let sq=i>=0&&i<8&&j>=0&&j<8?idx(j*8+i):''
  if(dests.some(m=>m.to===sq))return sq
  let best=Infinity,key=''
  for(const u of all){
   if(!u.p.visible)continue
   at.copy(u.p.position);at.y=.12
   ex.copy(at);ex.y=u.mounted?1.39:lengths[u.type]-.13
   const d=ray.ray.distanceSqToSegment(at,ex,temp)
   const dist=temp.distanceTo(camera.position)
   if(d<.24*.24&&dist<best){key=u.square;best=dist}
  }
  return key||sq
 }
 canvas.addEventListener('pointerdown',e=>{
  if(!active||busy||e.button>0)return
  transition=null
  canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,yaw,pitch,moved:false}
 })
 canvas.addEventListener('pointermove',e=>{
  if(!active||busy)return
  if(drag){
   const dx=e.clientX-drag.x,dy=e.clientY-drag.y
   if(Math.hypot(dx,dy)>6||drag.moved){
    drag.moved=true;yaw=drag.yaw-dx*.006;pitch=T.MathUtils.clamp(drag.pitch+dy*.005,.18,1.558)
    hover='';canvas.style.cursor='grabbing'
   }
  }else {hover=pick(e.clientX,e.clientY);canvas.style.cursor=hover?'pointer':'grab'}
 })
 canvas.addEventListener('pointerup',e=>{
  if(drag&&!drag.moved&&!busy)onPick(pick(e.clientX,e.clientY))
  drag=null;hover='';canvas.style.cursor='grab'
 })
 canvas.addEventListener('pointerleave',()=>hover='')
 canvas.addEventListener('pointercancel',()=>drag=null)
 canvas.addEventListener('wheel',e=>{e.preventDefault();zoom=T.MathUtils.clamp(zoom*Math.exp(e.deltaY*.00089),.48,1.32)},{passive:false})
 return {reset,clear,move,chooseView,highlight,skip:finish,setCinema:b=>cinema=b,
  metrics:()=>({...renderer.info.render,drawMs:renderTime,geometry:renderer.info.memory.geometries,animated:!!busy}),
  project(sq){const p=pos(sq,.06).project(camera);return [(p.x+1)*innerWidth/2,(1-p.y)*innerHeight/2]}}
}


