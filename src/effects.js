import * as T from 'three'
import {flat,plane,radial,texture,seeded} from './hall.js'
const clamp=x=>Math.min(1,Math.max(0,x))
const colorOf=s=>s==='w'?0x57ffff:0xff596e
export function glyph(){
 return texture(512,c=>{
  c.translate(256,256);c.strokeStyle=c.fillStyle='white'
  const loop=(r,w)=>{c.beginPath();c.lineWidth=w;c.arc(0,0,r,0,Math.PI*2);c.stroke()}
  loop(235,4);loop(196,3);loop(179,1)
  for(let j=0;j<32;j++){
   c.rotate(Math.PI/16);c.lineWidth=2;c.beginPath();c.moveTo(0,179);c.lineTo(0,195);c.stroke()
   if(j%4===0){c.beginPath();c.moveTo(-11,214);c.lineTo(0,179);c.lineTo(11,214);c.lineTo(0,251);c.fill()}
   else {c.save();c.translate(0,216);c.rotate(Math.PI/4);c.fillRect(-5,-5,10,10);c.restore()}
  }
 })
}
export function effects(scene){
 const r=seeded(612),group=new T.Group();scene.add(group)
 const ring=plane(glyph(),1,1,'white',true)
 const haze=radial([[0,'#ffffff'],[.075,'#ffffffe0'],[.29,'#ffffff4d'],[.52,'#ffffff18'],[1,'#ffffff00']])
 const light=new T.PointLight(0x33eeff,0,3.4)
 const burst=new T.Sprite(new T.SpriteMaterial({color:0xffffff,map:haze,transparent:true,depthWrite:false,toneMapped:false,blending:T.AdditiveBlending}))
 const shock=plane(radial([[0,'#ffffff00'],[.6,'#ffffff00'],[.8,'#ffffff1a'],[.95,'#ffffffc4'],[1,'#ffffff00']]),1,1,'white',true)
 const count=88,n=160
 const rubble=new T.InstancedMesh(new T.DodecahedronGeometry(1,0),new T.MeshStandardMaterial({roughness:.44,metalness:.24,flatShading:true}),count)
 const star=new T.InstancedMesh(new T.OctahedronGeometry(1),flat('white',{transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false}),n)
 const obj=new T.Object3D(),c=new T.Color()
 const points=Array.from({length:n},(_,i)=>{
  const a=r()*6.28,speed=.6+r()*2.6
  star.setColorAt(i,c.set(i%3?0xffc272:0xc8ffff))
  return {a,x:speed*Math.cos(a),z:speed*Math.sin(a),y:.06+r()*1.12,v:r()*3.3+.8,w:.023+r()**2*.12,h:.5+r(),spin:r()*14-7}
 })
 star.frustumCulled=rubble.frustumCulled=false
 const lines=new T.Group()
 for(let i=0;i<3;i++){
  const m=new T.Mesh(new T.TorusGeometry(.51,.011-i*.002,5,48,Math.PI*1.35),flat(i===1?0xffd28b:0x77ffff,{transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}))
  m.rotation.x=Math.PI/2+i*.43;m.rotation.y=i*2.2;lines.add(m)
 }
 // Three tapered coils travel from the raised focus to the captured piece.
 const rays=[],bundle=new T.Group(),steps=26
 for(let j=0;j<3;j++){
  const geom=new T.BufferGeometry(),vertices=new T.BufferAttribute(new Float32Array((steps+1)*6),3),indices=[]
  for(let i=0;i<steps;i++){const n=i*2;indices.push(n,n+1,n+2,n+2,n+1,n+3)}
  geom.setIndex(indices);geom.setAttribute('position',vertices)
  const mesh=new T.Mesh(geom,flat('white',{side:T.DoubleSide,blending:T.AdditiveBlending,transparent:true,toneMapped:false,depthWrite:false}))
  mesh.frustumCulled=false;mesh.material.forceSinglePass=true;bundle.add(mesh);rays.push(mesh)
 }
 group.add(rubble,star,burst,light,shock,ring,lines,bundle)
 group.visible=false
 function spell(from,to,piece,color,u){
  const t=clamp((u-.58)/.4);bundle.visible=t>0
  if(!bundle.visible)return
  const h={k:1.14,q:1.12,b:1.08,n:1.21,p:.65,r:1.17}[piece]
  const dx=to.x-from.x,dz=to.z-from.z,len=Math.hypot(dx,dz)||1,dy=.61-from.y-h
  const phase=piece==='q'||piece==='b'?2.24:piece==='n'?.87:1.22
  for(let j=0;j<3;j++){
   const mesh=rays[j],a=mesh.geometry.attributes.position
   mesh.material.color.set(j===0?0xffdb98:colorOf(color))
   mesh.material.opacity=j===0?.94:.78
   for(let i=0;i<=steps;i++){
    const k=i/steps,f=k*t,theta=6.28*(phase*f-u*1.8+j/3)
    const wave=Math.sin(Math.PI*f),r=(j===0?.06:.185)*wave
    const lateral=r*Math.cos(theta),x=f*dx+dz/len*lateral,z=f*dz-dx/len*lateral
    const y=h+f*dy+wave*(piece==='n'?.12:.22)+r*Math.sin(theta)
    const w=(j===0?.044:.025)*Math.sin(k*Math.PI)*Math.sqrt(t)
    a.setXYZ(2*i,x-w*dz/len,y-w,z+w*dx/len)
    a.setXYZ(2*i+1,x+w*dz/len,y+w,z-w*dx/len)
   }
   a.needsUpdate=true
  }
 }
 function clear(){group.visible=bundle.visible=false;light.intensity=0}
 function charge(at,side,u,mount=false){
  group.visible=lines.visible=ring.visible=star.visible=burst.visible=true;shock.visible=rubble.visible=false
  group.position.copy(at);ring.position.y=.024;ring.rotation.z=u*3
  const col=colorOf(side),a=Math.sin(u*Math.PI*.91)
  ring.material.color.set(col);ring.scale.setScalar(.74+a*.84);ring.material.opacity=a
  lines.rotation.y=u*6;lines.position.y=.33+u*.68;lines.scale.setScalar(.67+.48*a)
  lines.children.forEach((l,i)=>{l.material.opacity=a*.72;l.rotation.z=u*(i+1)*3;if(i!==1)l.material.color.set(col)})
  burst.material.color.set(col);burst.material.opacity=a*.55;burst.position.y=mount?1.02:.6;burst.scale.setScalar(a*1.9)
  light.position.set(0,1,.26);light.color.set(col);light.intensity=2.1*a
  star.count=58
  for(let i=0;i<star.count;i++){
   const p=points[i],f=(u*1.7+p.y)%1
   obj.position.set(Math.cos(p.a+f*3)*(.61-f*.33),f*(mount?2:1.4),Math.sin(p.a+f*3)*(.61-f*.33))
   obj.rotation.set(0,0,p.spin*.06);obj.scale.set(.011,.058,.011).multiplyScalar(a*Math.sin(f*Math.PI))
   obj.updateMatrix();star.setMatrixAt(i,obj.matrix)
  }
  star.instanceMatrix.needsUpdate=true
 }
 function breakAt(at,side){
  bundle.visible=false;group.position.copy(at);group.visible=rubble.visible=star.visible=shock.visible=burst.visible=true;ring.visible=lines.visible=false
  for(let i=0;i<count;i++)rubble.setColorAt(i,c.set(i%6?(side==='w'?0xe9e1ca:0x291f36):0xe1a652).multiplyScalar(.54+r()*.73))
  rubble.instanceColor.needsUpdate=true
  burst.material.color.set(0xffdea0);light.color.set(0xffb057);burst.position.set(0,.63,0);light.position.set(0,1,0);shock.position.y=.032
  shock.material.color.set(colorOf(side));star.count=n
 }
 function explode(t){
  shock.scale.setScalar(.36+4.7*(1-(1-clamp(t/.63))**2));shock.material.opacity=clamp(1-t/.57)
  light.intensity=12*Math.exp(-t*9)
  burst.scale.setScalar(3+2*t);burst.material.opacity=Math.exp(-t*8)
  for(let i=0;i<n;i++){
   const p=points[i],f=1-Math.exp(-2.3*t),arc=p.v*t-5.4*t*t
   if(i<count){
    let y=p.y+arc
    if(y<0){
     const when=(p.v+Math.sqrt(p.v*p.v+21.6*p.y))/10.8,b=t-when
     y=Math.max(0,b*1.81-5.4*b*b)
    }
    const size=p.w*(1-clamp((t-.62)/(p.h*.49)))
    obj.position.set(p.x*(.055+.45*f),y+size*.68,p.z*(.055+.45*f))
    const spin=p.spin*Math.min(t,.89);obj.rotation.set(spin,p.a+spin,spin*1.22)
    obj.scale.set(size*p.h,size*.73,size*1.39);obj.updateMatrix();rubble.setMatrixAt(i,obj.matrix)
   }
   obj.position.set(p.x*f,.18+p.y*.51+p.v*t-3*t*t,p.z*f)
   obj.rotation.set(0,-p.a,Math.atan2(-p.x,p.v-6*t))
   obj.scale.set(.012,.117*(1-f)+.01,.012).multiplyScalar(clamp(1-t/p.h))
   obj.updateMatrix();star.setMatrixAt(i,obj.matrix)
  }
  star.instanceMatrix.needsUpdate=rubble.instanceMatrix.needsUpdate=true
 }
 return {charge,breakAt,explode,spell,clear}
}
