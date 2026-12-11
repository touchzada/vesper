import * as T from 'three'
import {asset} from './files.js'
import {Reflector} from 'three/addons/objects/Reflector.js'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'

export function texture(size,paint,h=size){
 const c=document.createElement('canvas');c.width=size;c.height=h
 const ctx=c.getContext('2d');paint(ctx,size,h)
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;return map
}
export function radial(stops){
 return texture(128,c=>{
  const r=c.createRadialGradient(64,64,0,64,64,64)
  for(const [p,col] of stops)r.addColorStop(p,col)
  c.fillStyle=r;c.fillRect(0,0,128,128)
 })
}
export function seeded(seed){return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)}
export const flat=(color,params={})=>new T.MeshBasicMaterial({color,...params})
export const plane=(map,size,opacity=1,color='white',add=false)=>{
 const p=new T.Mesh(new T.PlaneGeometry(size,size),flat(color,{map,transparent:true,depthWrite:false,opacity,blending:add?T.AdditiveBlending:T.NormalBlending,toneMapped:false}))
 p.rotation.x=-Math.PI/2;return p
}
export const pos=(sq,y=0)=>new T.Vector3(sq.charCodeAt(0)-100.5,y,4.5-Number(sq[1]))
function zodiac(){
 return texture(2048,(c,s)=>{
  c.translate(s/2,s/2);c.lineWidth=2
  function circle(x,y,r){c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.stroke()}
  function lines(...p){c.beginPath();for(const [x,y] of p)c.lineTo(x,y);c.stroke()}
  c.strokeStyle='#9c7c4d'
  for(const r of [871,881,905,970,978,992])circle(0,0,r)
  for(let a=0;a<144;a++){
   c.rotate(Math.PI/72);lines([0,978],[0,a%6?988:999])
   if(a%6===0){
    c.strokeStyle='#edc57e'
    lines([0,866],[12,906],[41,938],[12,959],[0,991],[-12,959],[-41,938],[-12,906],[0,866]);circle(0,938,13)
    c.strokeStyle='#9c7c4d'
   }
   if(a%6===3){circle(0,938,19);circle(0,938,11);lines([-60,938],[-18,938]);lines([18,938],[60,938])}
  }
  for(let a=0;a<16;a++){c.rotate(Math.PI/8);lines([0,881],[626,623],[881,0])}
 })
}
function edging(){
 return texture(2048,(c,w,h)=>{
  c.strokeStyle='#f7ce86';c.fillStyle='#ffe3a2';c.lineWidth=1.6
  for(const y of [5,h-6,12,h-13])c.fillRect(0,y,w,1)
  c.translate(0,h/2)
  for(let i=0;i<8;i++){
   c.save();c.translate((i+.5)*256,0)
   for(const k of [-1,1]){
    c.save();c.scale(k,1);c.beginPath();c.moveTo(44,0);c.lineTo(125,0);c.moveTo(52,0);c.bezierCurveTo(98,0,80,21,108,8);c.bezierCurveTo(116,3,102,-3,102,7);c.moveTo(55,0);c.bezierCurveTo(88,0,74,-22,98,-7);c.stroke()
    c.beginPath();c.moveTo(105,0);c.lineTo(128,7);c.lineTo(128,-7);c.fill();c.restore()
   }
   c.restore()
  }
 },96)
}
function labels(val){
 return texture(2048,(c)=>{
  c.fillStyle='#ffe4a7';c.font='bold 55px Georgia';c.textAlign='center';c.textBaseline='middle'
  for(let i=0;i<8;i++)c.fillText(val[i],(i+.5)*256,49)
 },96)
}
export function buildHall(scene,renderer){
 const r=seeded(16238),loader=new T.TextureLoader()
 const load=(name,color=true)=>{const m=loader.load(asset('/'+name));if(color)m.colorSpace=T.SRGBColorSpace;m.anisotropy=8;return m}
 scene.background=new T.Color(0x07101e);scene.fog=new T.FogExp2(0x0d2940,.024)
 const pm=new T.PMREMGenerator(renderer),room=new RoomEnvironment()
 scene.environment=pm.fromScene(room,.03).texture;scene.environmentIntensity=.39;pm.dispose();room.dispose()
 const sun=new T.DirectionalLight(0xffdda4,2.02)
 sun.position.set(-4,10,5);sun.castShadow=true
 Object.assign(sun.shadow.camera,{left:-6.6,right:6.6,top:6.6,bottom:-6.6,near:.5,far:28});sun.shadow.mapSize.set(2048,2048);sun.shadow.normalBias=.013;sun.shadow.bias=-.00024;sun.shadow.radius=2
 const moon=new T.DirectionalLight(0x8adaff,1.82);moon.position.set(2,4,-7)
 scene.add(sun,moon,new T.HemisphereLight(0xc8eaff,0x948379,.31))
 const pbr=(color,metalness,roughness,params={})=>new T.MeshStandardMaterial({color,metalness,roughness,...params})
 const gold=pbr(0xe7b05e,.81,.33),brass=pbr(0x936330,.72,.39),stone=pbr(0x162335,.3,.4)
 const maps=[1,3].map(n=>({map:load('marble00'+n+'_baseColor.jpg'),normalMap:load('marble00'+n+'_normal.jpg',false),normalScale:new T.Vector2(.11,.11)}))
 const marble=[pbr(0xd1c6ae,.17,.39,maps[0]),pbr(0x3b5971,.26,.31,maps[1])]
 const piles=new Map()
 function add(g,m,x=0,y=0,z=0,rotation=0){
  if(!piles.has(m))piles.set(m,[])
  g.rotateY(rotation);g.translate(x,y,z)
  piles.get(m).push(g.index?g.toNonIndexed():g)
 }
 function box(x,y,z,a,b,d,m){add(new T.BoxGeometry(a,b,d),m,x,y,z)}
 function lathe(x,z,m,steps,n=20){add(new T.LatheGeometry(steps.map(([h,rad])=>new T.Vector2(rad,h)),n),m,x,0,z)}
 // Inlaid shell, floating steps, and independently cut marble with different grain.
 for(const [w,y,thick,m] of [[9.54,-.62,.22,stone],[9.42,-.48,.06,brass],[9.25,-.33,.27,stone],[9.12,-.18,.045,gold],[9,-.09,.15,stone],[8.14,-.044,.078,brass],[8.065,-.061,.085,stone]]){
  add(new RoundedBoxGeometry(w,thick,w,1,.035),m,0,y,0)
 }
 for(let a=0;a<8;a++)for(let b=0;b<8;b++){
  const g=new RoundedBoxGeometry(.993,.115,.993,1,.013),uv=g.attributes.uv
  let s=.32+r()*.36,ox=r()*(1-s),oy=r()*(1-s)
  for(let k=0;k<uv.count;k++)uv.setXY(k,ox+uv.getX(k)*s,oy+uv.getY(k)*s)
  add(g,marble[(a+b)%2],a-3.5,-.0575,b-3.5,Math.floor(r()*4)*Math.PI/2)
 }
 const trim=edging(),letters=['abcdefgh','12345678','hgfedcba','87654321'].map(labels),rails=[]
 for(let i=0;i<4;i++){
  const th=Math.PI*i/2,dx=Math.sin(th),dz=Math.cos(th)
  const bar=new T.Group();bar.rotation.y=th;bar.position.set(dx*4.27,-.009,dz*4.27);scene.add(bar)
  for(let map of [trim,letters[i]]){
   const a=plane(map,8,.96);a.scale.y=.047;a.position.y=map===trim?0:.003;bar.add(a)
   if(map!==trim)rails.push(a)
  }
  for(let offset of [4.073,4.456])box(dx*offset,-.009,dz*offset,i%2?.022:8.94,.022,i%2?8.94:.022,gold)
  for(let s of [-1,1]){
   const x=4.267*s,z=4.267*(i%2?1:-1)
   if(i<=1){
    add(new T.CylinderGeometry(.201,.218,.044,8),gold,x,.008,z,Math.PI/8)
    add(new T.CylinderGeometry(.166,.187,.043,8),stone,x,.024,z,Math.PI/8)
    add(new T.OctahedronGeometry(.117,0).scale(1,.54,1),pbr(0x2ebdb6,.43,.15,{emissive:0x008380}),x,.061,z)
   }
  }
 }
 const floorMap=load('marble003_baseColor.jpg');floorMap.wrapS=floorMap.wrapT=T.RepeatWrapping;floorMap.repeat.set(8,8)
 const floor=pbr(0x1e2a41,.26,.79,{map:floorMap,envMapIntensity:.19})
 // Soft, angle-dependent reflection, only visible from low cameras.
 const mirror=new Reflector(new T.PlaneGeometry(7.99,7.99),{textureWidth:768,textureHeight:480,multisample:0,clipBias:.0001})
 mirror.position.y=.002;mirror.rotation.x=-Math.PI/2;mirror.renderOrder=-4
 mirror.material.transparent=true;mirror.material.depthWrite=false
 mirror.material.uniforms.power={value:.16}
 mirror.material.fragmentShader='uniform float power;\n'+mirror.material.fragmentShader.replace('vec4 base = texture2DProj( tDiffuse, vUv );',`
  vec2 q=vUv.xy/vUv.w;
  vec4 base=.4*texture2D(tDiffuse,q);
  base+=.15*texture2D(tDiffuse,q+vec2(.001,.0025));
  base+=.15*texture2D(tDiffuse,q-vec2(.001,.0025));
  base+=.15*texture2D(tDiffuse,q+vec2(-.001,.004));
  base+=.15*texture2D(tDiffuse,q-vec2(-.001,.004));`)
  .replace('blendOverlay( base.rgb, color ), 1.0','base.rgb, power')
 scene.add(mirror)
 box(0,-.81,0,30,.16,30,floor)
 const rune=plane(zodiac(),16,.6);rune.position.y=-.719;scene.add(rune)
 const wall=flat(0xffffff,{map:load('catedral.png'),toneMapped:false})
 const halo=radial([[0,'#ffffff'],[.09,'#ffd796ac'],[.34,'#ff9f423e'],[.64,'#ff871611'],[1,'#ff670000']])
 const candles=[],wax=pbr(0xe6cc99,.03,.85),hot=flat(0xffedbf,{toneMapped:false})
 function cluster(x,z,count,base=-.72,scale=1){
  const foot=.24*scale*Math.sqrt(count)
  lathe(x,z,stone,[[base-.015,foot],[base+.04,foot],[base+.14,foot*.85],[base+.2,foot*.93],[base+.225,0]],16)
  lathe(x,z,gold,[[base+.03,foot],[base+.071,foot],[base+.091,foot*.92]],16)
  lathe(x,z,brass,[[base+.15,foot*.91],[base+.215,foot*.96],[base+.235,foot*.84],[base+.235,0]],16)
  base+=.23
  for(let i=0;i<count;i++){
   const a=i*2.4,rad=Math.sqrt(i)*.18*scale,X=x+Math.cos(a)*rad,Z=z+Math.sin(a)*rad
   const h=(.28+r()*.69)*scale,w=(.043+r()*.032)*scale,y=base+h
   add(new T.CylinderGeometry(w,w*1.09,h,9),wax,X,base+h/2,Z)
   add(new T.CylinderGeometry(w*1.42,w*1.22,.044,10),gold,X,base+.025,Z)
   add(new T.SphereGeometry(.032*scale,7,6).scale(1,2.6,1),hot,X,y+.074*scale,Z)
   candles.push([X,y+.076*scale,Z,scale])
  }
 }
 const wallG=new T.PlaneGeometry(27,15.19)
 for(let i=0;i<4;i++){
  const t=i*Math.PI/2,cs=Math.cos(t),sn=Math.sin(t)
  let panel=new T.Mesh(wallG,wall);panel.position.set(-sn*13.45,6.79,-cs*13.45);panel.rotation.y=t;scene.add(panel)
  for(const j of [-1,1]){
   const x=j*5.29,z=(i%2===0?1:-1)*(i<2?3.92:1.67)
   cluster(x,z,i<2?7:4,-.72,1.23)
   const X=j*6.78*cs+sn*7.18,Z=cs*7.18-j*6.78*sn
   lathe(X,Z,stone,[[-.75,.87],[-.46,.87],[-.4,.78],[-.21,.78],[.07,.56],[.23,.5],[7.7,.45],[8.2,.89]],16)
   for(const h of [-.44,-.2,.16,.25,2.6,2.73,7.64])lathe(X,Z,brass,[[h,.47],[h+.025,h<0?.81:.566],[h+.087,h<0?.81:.566],[h+.12,.47]],16)
   cluster(X*.94,Z*.94,5)
  }
  for(const j of [-4,-2,0,2,4]){
   const X=j*cs+sn*9.3,Z=cs*9.3-j*sn
   cluster(X,Z,4)
  }
 }
 for(const [m,gs] of piles){
  const geo=mergeGeometries(gs)
  const mesh=new T.Mesh(geo,m);mesh.receiveShadow=true;scene.add(mesh)
  for(const g of gs)g.dispose()
 }
 const halos=new T.InstancedMesh(new T.PlaneGeometry(1,1),flat(0xffbf72,{map:halo,transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false}),candles.length)
 halos.frustumCulled=false;scene.add(halos)
 const obj=new T.Object3D()
 const dots=new Float32Array(3*490),colors=dots.slice()
 for(let i=0;i<dots.length;i+=3){
  const a=r()*Math.PI*2,R=3.8+r()*7.9
  dots.set([Math.cos(a)*R,r()*6-.5,Math.sin(a)*R],i)
  colors.set((r()<.5?new T.Color(0xffca73):new T.Color(0x6edfff)).multiplyScalar(.42+r()*.58).toArray(),i)
 }
 const sparkG=new T.BufferGeometry();sparkG.setAttribute('position',new T.BufferAttribute(dots,3));sparkG.setAttribute('color',new T.BufferAttribute(colors,3))
 const dust=new T.Points(sparkG,new T.PointsMaterial({size:.047,map:halo,transparent:true,vertexColors:true,depthWrite:false,blending:T.AdditiveBlending}))
 scene.add(dust)
 const glows=[]
 for(const x of [-5.28,5.28])for(const z of [-3.88,3.88]){
  const flame=new T.PointLight(0xff9838,3,4,1.74);flame.position.set(x,.59,z);glows.push(flame);scene.add(flame)
 }
 return {side(side){for(let i=0;i<4;i++){
   const turn=i===0||i===2?(side==='w'?i===2:i===0):false
   rails[i].material.map=letters[turn?(i+2)%4:i];rails[i].rotation.z=turn?Math.PI:0
  }},
  tick(time,camera){
   const slope=Math.abs(camera.matrixWorld.elements[9])
   scene.fog.density=Math.min(.019,.282/Math.max(camera.position.length(),5))
   mirror.visible=slope<.758&&camera.position.y>.12&&innerWidth>=680&&!!renderer.extensions.has('EXT_color_buffer_float')
   mirror.material.uniforms.power.value=Math.min(.245,(.765-slope)*.42)
   dust.rotation.y=time*.017;dust.position.y=.2*Math.sin(time*.45)
   for(let i=0;i<candles.length;i++){
    const [x,y,z,s]=candles[i];obj.position.set(x,y,z);obj.quaternion.copy(camera.quaternion)
    obj.scale.setScalar(s*(.99+.12*Math.sin(i*60+time*8)+.044*Math.sin(i+time*13)));obj.updateMatrix();halos.setMatrixAt(i,obj.matrix)
   }
   halos.instanceMatrix.needsUpdate=true
   glows.forEach((f,i)=>f.intensity=3.35+.22*Math.cos(time*9+i)+.2*Math.sin(i+time*5))
  }}
}
