// The two courts. All dimensions are in board squares, with local north at -Z.
// A sculpture is merged once, then shared by every piece of its type and side.
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const TAU = Math.PI * 2, {sin, cos} = Math
const V = (x, y, z) => new T.Vector3(x, y, z)
const polar = (a, r, y) => [sin(a) * r, y, -cos(a) * r]
const sides = [-1,1]
const designs = new Map()
// Local palettes. Each row encodes pigment, roughness, metalness and self-light.
const glazes = {
  w: {
    stone: [0xfff1cf,.32,.12,0], edge: [0xfffbed,.27,.1,0],
    bevel: [0xc7ad84,.39,.23,0], metal: [0xe9ae49,.29,.68,0],
    gold: [0xffd688,.22,.64,0], recess: [0x633512,.46,.52,0],
    cloth: [0x116074,.62,.04,0], silk: [0x199098,.43,.15,0],
    shade: [0x0b2936,.44,.16,0], black: [0x040c12,.68,.05,0],
    gem: [0x17c4cc,.19,.34,.45], light: [0x56ffff,.18,.2,2.15],
  },
  b: {
    stone: [0x33304e,.29,.31,0], edge: [0x575170,.27,.36,0],
    bevel: [0x171626,.37,.28,0], metal: [0xc3714c,.33,.68,0],
    gold: [0xffb575,.22,.62,0], recess: [0x49202a,.42,.53,0],
    cloth: [0x751c41,.57,.05,0], silk: [0xbc3852,.42,.1,0],
    shade: [0x290f21,.45,.21,0], black: [0x0b0610,.65,.08,0],
    gem: [0xf22258,.2,.39,.58], light: [0xff455e,.2,.14,2.3],
  },
}
const finish = new T.MeshStandardMaterial({vertexColors:true})
finish.name = 'Vesper • pedra, esmalte e ouro'
finish.onBeforeCompile = program => {
  program.vertexShader = 'attribute vec3 glaze; varying vec3 vGlaze;\n' + program.vertexShader.replace(
    '#include <begin_vertex>', '#include <begin_vertex>\n vGlaze = glaze;')
  program.fragmentShader = 'varying vec3 vGlaze;\n' + program.fragmentShader
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vGlaze.x;')
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vGlaze.y;')
    .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vGlaze.z;')
}
finish.customProgramCacheKey = () => 'vesper-glaze-v1'

function surface(rows, segments, point, closed = true) {
  const pos = [], indices = []
  for (let j=0; j<rows; j++) for (let i=0; i<segments; i++) {
    pos.push(...point(j,i,i / (closed ? segments : segments-1)))
    if (!j || (!closed && i === segments-1)) continue
    const a = (j-1)*segments+i, b = (j-1)*segments+(i+1)%segments
    indices.push(a,a+segments,b, b,a+segments,b+segments)
  }
  const g = new T.BufferGeometry()
  g.setIndex(indices)
  g.setAttribute('position', new T.Float32BufferAttribute(pos,3))
  g.computeVertexNormals()
  return g
}

class Atelier {
  constructor(color){ this.palette = glazes[color]; this.parts = [] }
  add(geo, slot, xyz, angles) {
    geo.deleteAttribute('uv')
    if (!geo.index) geo.setIndex(Array.from({length:geo.attributes.position.count}, (_,i) => i))
    if (angles) geo.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...angles,'YXZ')))
    if (xyz) geo.translate(...xyz)
    const {position:p,normal:n} = geo.attributes, pigment = [], values = []
    const [tone,r,m,e] = this.palette[slot], c = new T.Color(tone)
    for (let i=0; i<p.count; i++) {
      // Bake light occlusion into undercuts, with faint mineral marbling in the stone.
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
      const stone = slot==='stone' || slot==='edge'
      const vein = stone ? 1 - .14*Math.pow(.5+.5*sin(17*x+37*y-8*z+2.8*sin(14*z+10*x)+sin(19*y-33*x)),8) : 1
      const f = e ? 1 : (.88+.12*n.getY(i)) * vein
      pigment.push(c.r*f, c.g*f, c.b*f)
      values.push(r,m,e)
    }
    geo.setAttribute('color',new T.Float32BufferAttribute(pigment,3))
    geo.setAttribute('glaze',new T.Float32BufferAttribute(values,3))
    this.parts.push(geo)
  }
  // Cross-sections [height, widthRadius, depthRadius, zOffset, xOffset, pleatDepth].
  shape(slot, rings, n=24, folds=0, warp) {
    const geom = surface(rings.length,n,(j,i,t) => {
      const [y,rx,rz=rx,z=0,x=0,amp=0] = rings[j], a=t*TAU
      const r = 1+amp*cos(folds*a)
      const pt = [x+rx*sin(a)*r, y, z-rz*cos(a)*r]
      return warp ? warp(pt,j,a) : pt
    })
    this.add(geom,slot)
  }
  band(slot,y,r,h=.018,lip=.006,n=28) {
    this.shape(slot,[[y-h*.5,r-lip],[y-h*.26,r],[y+h*.26,r],[y+h*.5,r-lip]],n)
  }
  orb(slot, pos, scale, angles, n=12, m=8) {
    this.add(new T.SphereGeometry(1,n,m).scale(...scale),slot,pos,angles)
  }
  jewel(slot,pos,scale,angles) {
    this.add(new T.OctahedronGeometry(1).scale(...scale),slot,pos,angles)
  }
  tube(slot, path, radius=.008, sides=5, steps=path.length*2-1, loop=false) {
    const curve = new T.CatmullRomCurve3(path.map(p => V(...p)), loop)
    this.add(new T.TubeGeometry(curve, steps, radius, sides, loop),slot)
  }
  rod(slot, a, b, r1, r2=r1, n=10) {
    const A=V(...a), B=V(...b), axis = B.clone().sub(A), mid=A.clone().lerp(B,.5)
    const g = new T.CylinderGeometry(r2,r1,axis.length(),n)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0,1,0),axis.normalize()))
    this.add(g,slot,mid.toArray())
  }
  badge(a,y,r,wide,tall,slot='gem') {
    this.jewel('gold',polar(a,r,y),[wide,tall,.021],[0,-a,0])
    this.jewel(slot,polar(a,r+.014,y),[wide*.72,tall*.72,.021],[0,-a,0])
  }
  // Sculpted brass ribbon with beveled front; path runs along the center.
  ribbon(slot, path, breadth, side=[1,0,0], depth=.006) {
    const w=V(...side).normalize(), pts=path.map(p=>V(...p))
    const g=surface(pts.length,6,(j,i,t)=>{
      const dir=pts[Math.min(j+1,pts.length-1)].clone().sub(pts[Math.max(j-1,0)]).normalize()
      const front=dir.clone().cross(w).normalize()
      return pts[j].clone().addScaledVector(w,sin(t*TAU)*breadth[j]).addScaledVector(front,cos(t*TAU)*depth).toArray()
    })
    this.add(g,slot)
  }
  build(name, pivot=[0,0,0]) {
    const g=mergeGeometries(this.parts,false)
    for (const part of this.parts) part.dispose()
    this.parts = []
    g.translate(-pivot[0],-pivot[1],-pivot[2])
    g.computeBoundingSphere()
    const mesh = new T.Mesh(g,finish)
    mesh.castShadow = mesh.receiveShadow = true
    mesh.position.set(...pivot)
    mesh.name = name
    return mesh
  }
}
function plinth(a,r,pawn=false) {
  const n = pawn ? 24 : 36
  a.shape('stone',[
    [.004,.001],[.004,r-.033],[.01,r-.013],[.024,r],[.042,r-.002],[.063,r-.02],
    [.071,r-.023],[.087,r-.023],[.092,r-.017],[.106,r-.019],[.135,r-.058],[.144,r-.07],[.144,.001],
  ],n)
  a.band('metal',.021,r+.001,.016,.007,n)
  a.band('metal',.091,r-.015,.016,.008,n)
  a.band('cloth',.074,r-.021,.023,.004,n)
  for(let i=0; i<12; i++) a.jewel('gold',polar(i*TAU/12,r-.018,.075),[.022,.012,.005],[0,-i*TAU/12,0])
  a.band('gold',.133,r-.052,.012,.008,n)
}
function torso(a,type) {
  const king=type==='k', bishop=type==='b', pawn=type==='p'
  const top=pawn?.425:bishop?.765:king?.87:.835
  const h=pawn?.206:king?.273:.25, waist=pawn?.118:king?.145:.12
  const base=pawn?.21:king?.29:.26, span=top-.17
  // The gathered mantle merges into the flared outline of a traditional chessman.
  a.shape('stone',[
    [.132,base],[.155,base*1.012],[.178,base*.95,base*.95,0,0,.025],
    [.17+span*.23,base*.77,base*.77,0,0,.048],
    [.17+span*.46,waist*1.06,waist,0,0,.065],
    [.17+span*.59,waist,waist,0,0,.056],
    [.17+span*.78,h*.72,h*.62,0,0,.04],
    [top-.03,h*.93,h*.82],[top,h*.96,h*.82],[top+.02,.001],
  ],pawn?30:40,pawn?6:8)
  a.band('metal',.153,base+.005,.02,.009)
  a.band('bevel',.176,base*.976,.015,.008)
  for(const s of sides) {
    // Two edged stole panels frame the central crest on the chest.
    const z=s
    const p=[[0,.174,z*base*.988],[0,.17+span*.23,z*base*.797],[0,.17+span*.46,z*waist*1.11],
      [0,.17+span*.59,z*waist*1.05],[0,.17+span*.78,z*h*.655],[0,top-.024,z*h*.86]]
    const w=[.034,.049,.035,.033,.075,.012].map(v=>v*(pawn?.65:1))
    a.ribbon('cloth',p,w,[1,0,0],.012)
    for(const edge of sides) a.tube('metal',p.map(([x,y,z],i)=>[edge*w[i]*.86,y,z]),pawn?.005:.008,4,8)
    if(!pawn) {
      const [,,mid]=p, h=mid[1], d=mid[2]+s*.016
      a.jewel('gold',[0,h,d],[.014,.054,.005])
      for(const sign of sides) {
        const turn=sign*(s===1?2.38:.762)
        const ridge = [[.174,base*.982],[.17+span*.23,base*.811],[.17+span*.46,waist*1.104],
          [.17+span*.59,waist*1.053],[.17+span*.78,(king?.195:.183)],[top-.025,(king?.25:.222)]]
        a.tube('bevel',ridge.map(([y,r])=>polar(turn,r,y)),.007,4,8)
        a.tube('metal',ridge.slice(0,4).map(([y,r])=>polar(turn+.055,r,y)),.004,4,5)
      }
    }
  }
  if(!pawn) {
    for (const s of sides) {
      const x=s*h*.778
      // Laminated pauldrons. Each flared plate overlaps the one beneath it.
      const warp=([px,py,pz])=>[px,py-s*(px-x)*.33-Math.abs(pz)*.155,pz]
      a.shape('bevel',[[top-.147,.005,.005,0,x],[top-.113,.081,.121,0,x],[top-.072,.109,.141,0,x],[top-.018,.09,.13,0,x]],16,0,warp)
      a.shape('metal',[[top-.104,.094,.131,0,x],[top-.091,.118,.148,0,x],[top-.077,.116,.147,0,x]],16,0,warp)
      a.shape('stone',[[top-.083,.112,.145,0,x],[top-.053,.11,.147,0,x],[top-.035,.109,.148,0,x]],16,0,warp)
      a.shape('metal',[[top-.045,.113,.145,0,x],[top-.034,.127,.162,0,x],[top-.02,.124,.16,0,x]],16,0,warp)
      a.shape('stone',[[top-.024,.122,.156,0,x],[top+.018,.113,.14,0,x],[top+.053,.082,.106,0,x],[top+.068,.003,.005,0,x]],16,0,warp)
      a.jewel('gold',[x+s*.126,top-.066,0],[.016,.047,.046])
      a.jewel('gem',[x+s*.137,top-.066,0],[.01,.029,.028])
    }
    a.shape('metal',[[top-.02,h*.95],[top-.004,h*1.03],[top+.01,h*1.02],[top+.022,h*.8],[top+.024,.001]],24)
    a.shape('stone',[[top+.02,h*.82],[top+.052,h*.62],[top+.084,h*.58],[top+.085,.001]])
    a.band('gold',top+.049,h*.667,.017,.009)
  } else {
    a.shape('stone',[[top-.034,h*.89],[top-.017,h],[top+.007,h*1.06],[top+.02,h],[top+.032,h*.67],[top+.036,.004]])
    a.band('metal',top-.01,h*1.057,.019,.008)
  }
  a.badge(0,top-.037,h*.975,.063,.085,pawn?'gem':'light')
  a.badge(Math.PI,top-.037,h*.976,.055,.073,'gem')
  return top
}

function helmet(a,y,r,pawn=false) {
  const n=pawn?20:28
  const dome=(slot,pairs)=>a.shape(slot,pairs.map(([dy,k])=>[y+dy*r,k*r]),n)
  // The visor wraps under a single domed helm. The eye slits sit in the recess.
  dome('black',[[-.97,.42],[-.7,.78],[0,.98],[.3,.87],[.32,.01]])
  dome('stone',[[-1.03,.41],[-.84,.68],[-.43,.926],[-.25,.995],[-.2,.974],[-.19,.87]])
  dome('stone',[[.01,.87],[.035,1.02],[.13,1.01],[.4,.934],[.62,.8],[.82,.6],[.95,.38],[1.02,.14],[1.03,.001]])
  a.band('metal',y+.052*r,r*1.042,.023,.009,n)
  for(const s of sides) {
    a.orb('light',[s*r*.394,y-r*.106,-r*.89],[r*.24,r*.056,r*.037],[.04,-s*.415,s*.18],10,5)
    a.orb('metal',[s*r*.962,y-r*.11,0],[r*.105,r*.288,r*.27],null,10,6)
    a.orb('gem',[s*r*1.04,y-r*.11,0],[r*.052,r*.146,r*.146],null,8,5)
    a.tube('bevel',[[s*r*.27,y-.27*r,-r*.954],[s*r*.27,y-.46*r,-r*.864],[s*r*.22,y-.68*r,-r*.72]],.004,4,4)
  }
  a.ribbon('metal',[[0,y-r*.69,-r*.76],[0,y-r*.28,-r*1.02],[0,y+r*.08,-r*1.057],[0,y+r*.38,-r*.94],[0,y+r*.75,-r*.66],[0,y+r*.98,-.32*r],[0,y+1.034*r,0],[0,y+.907*r,.45*r],[0,y+.58*r,.82*r],[0,y+.14*r,r]], [.02,.106,.16,.105,.086,.08,.09,.08,.07,.05].map(w=>r*w),[1,0,0],.008)
  a.jewel('gem',[0,y+r*.24,-r*1.02],[r*.104,r*.17,.012])
}
function monarch(a,king) {
  const y=king?1.13:1.061, r=king?.18:.159
  helmet(a,y-.03,r)
  // Hammered circlet, then alternating raised tracery above its brim.
  a.shape('metal',[[y-.015,r*.99],[y+.015,r*1.12],[y+.052,r*1.165],[y+.064,r*1.117],[y+.064,r*.9]])
  a.band('gold',y+.052,r*1.174,.014,.005)
  a.band('cloth',y+.028,r*1.153,.018,.004)
  for (let i=0;i<8;i++) {
    const angle=i*TAU/8
    const peak=y+(king?(i%2?.095:.154):(i%2?.18:.222))
    const b=r*1.1, tip=r*(king?1.17:1.52)
    const path=[[y+.045,b],[y+.074,b*1.05],[peak-.025,tip],[peak,tip*1.025]]
    a.ribbon(i%2?'metal':'gold',path.map(([h,rad])=>polar(angle,rad,h)),[.066,.046,.017,.001],[cos(angle),0,sin(angle)],.014)
    a.jewel('gold',polar(angle,tip,peak),[.024,.031,.024])
    if(!king || !(i%2)) a.jewel('gem',polar(angle,tip*1.048,peak+.006),[.018,.021,.018])
    a.badge(angle,y+.034,r*1.14,.02,.033,i%2?'gem':'light')
  }
  if(king) {
    // The king's four arches converge beneath a split, lozenge-set cross.
    a.shape('cloth',[[y+.048,.174],[y+.089,.159],[y+.147,.109],[y+.162,.01]])
    for(let i=0; i<4; i++) a.tube('gold',[[.195,.104],[.148,.152],[.085,.174],[0,.176]].map(([r,h])=>polar(i*TAU/4,r,y+h)),.014,6,6)
    a.orb('metal',[0,1.318,0],[.063,.04,.063])
    for(let i=0;i<4;i++) {
      const t=i*TAU/4, l=i%2?.113:i===0?.12:.109
      a.rod('gold',[0,1.406,0],[sin(t)*l,1.406+cos(t)*l,0],.024,.046,4)
      a.jewel('metal',[sin(t)*l,1.406+cos(t)*l,0],[.023,.046,.035],[0,0,-t+Math.PI*.5])
    }
    a.jewel('gold',[0,1.406,0],[.06,.068,.044])
    for(const s of sides) a.jewel('light',[0,1.406,s*.032],[.029,.04,.017])
  } else {
    a.orb('edge',[0,y+.117,0],[.141,.112,.141])
    a.band('metal',y+.205,.079,.029,.017)
    a.jewel('gold',[0,y+.26,0],[.067,.095,.067])
    a.jewel('light',[0,y+.274,0],[.061,.084,.061])
  }
}
function mitre(a) {
  // Bishop's diagonal cut continues through the full thickness of the headdress.
  const levels=[[.966,.164],[.993,.191],[1.031,.199],[1.078,.196],[1.13,.174],[1.188,.134],[1.238,.079],[1.278,.027],[1.288,.001]]
  a.shape('black',[[.806,.102],[.877,.153],[.996,.154],[1,.001]])
  for(const s of sides) {
    a.orb('light',[s*.048,.934,-.141],[.037,.011,.007],[0,-s*.28,s*.15])
    a.ribbon('stone',[[s*.106,.822,-.046],[s*.116,.89,-.064],[s*.124,.942,-.059],[s*.111,1.025,-.047]],[.008,.055,.096,.075],[s*.74,0,.68],.048)
  }
  a.shape('stone',[[.965,.162],[.993,.19],[1.03,.2],[1.03,.001]])
  a.band('metal',.986,.195,.041,.015)
  a.band('gold',1.007,.202,.013,.007)
  for(const s of sides) {
    const rings=levels.slice(2)
    const angle = j => {
      const [y,r] = rings[j], x = (y-1.148)*1.56+s*.036
      return Math.asin(T.MathUtils.clamp(x/r,-1,1))
    }
    const map = (j,t,inset=0) => {
      const [y,r]=rings[j], b=angle(j)
      const theta=s===1 ? b+t*(Math.PI-2*b) : Math.PI-b+t*(Math.PI+2*b)
      return [(r-inset)*sin(theta),y,-(r-inset)*cos(theta)]
    }
    a.add(surface(rings.length,19,(j,i,t)=>map(j,t),false),'stone')
    const lips = rings.map((_,j)=>[map(j,0),map(j,1)])
    const cap=surface(lips.length,2,(j,i)=>lips[j][1-i],false)
    a.add(cap,'shade')
    for(const side of [0,1]) a.tube('gold',lips.slice(0,6).map(row=>row[side]),.007,5,7)
  }
  a.orb('gold',[0,1.294,0],[.043,.038,.043])
  a.jewel('gem',[0,1.335,0],[.033,.055,.033])
  a.badge(0,.978,.195,.036,.069,'gem')
  a.badge(Math.PI,.978,.195,.036,.069,'gem')
}
function rook(a) {
  a.shape('stone',[[.136,.265],[.175,.28],[.205,.256],[.251,.227],[.314,.218],[.64,.205],[.691,.238],[.709,.242],[.748,.275],[.785,.275],[.81,.3],[.87,.3],[.885,.285],[.885,.19],[.86,.18],[.816,.18],[.816,.003]],32)
  a.band('metal',.18,.284,.021,.012)
  a.band('metal',.714,.255,.027,.015)
  a.band('gold',.776,.282,.02,.01)
  a.band('cloth',.827,.303,.036,.006)
  a.band('gold',.855,.304,.016,.007)
  a.shape('shade',[[.825,.183],[.832,.178],[.832,.001]])
  a.band('light',.84,.182,.009,.004)
  for(let i=0;i<8;i++) {
    const angle = i*TAU/8
    // Narrow cathedral lights and raised piers supporting the merlons.
    const pier=[[.201,.253],[.24,.247],[.464,.219],[.612,.218],[.689,.252],[.754,.278],[.78,.268]]
    a.ribbon('stone',pier.map(([y,r])=>polar(angle,r,y)),[.068,.069,.043,.043,.053,.052,.046],[cos(angle),0,sin(angle)],.037)
    const q=angle+Math.PI/8, lateral=[cos(q),0,sin(q)]
    a.ribbon('metal',[[.323,.219],[.343,.218],[.547,.21],[.625,.207]].map(([y,r])=>polar(q,r,y)),[.039,.056,.056,.001],lateral,.012)
    a.ribbon('shade',[[.335,.227],[.35,.228],[.539,.22],[.603,.218]].map(([y,r])=>polar(q,r,y)),[.034,.04,.04,.001],lateral,.011)
    a.jewel('gem',polar(q,.236,.466),[.017,.097,.01],[0,-q,0])
    a.badge(angle,.839,.298,.037,.046,'gem')
    // Closed curved battlements, bevels kept crisp by the small inset steps.
    const edges=[[.873,.28,.188,.23],[.902,.30,.184,.226],[1.026,.30,.184,.21],[1.045,.288,.197,.189],[1.045,.242,.241,.189]]
    const wall = surface(edges.length,10,(j,k)=>{
      const [y,out,inside,span]=edges[j]
      const t=k<5?k/4:(9-k)/4
      return polar(angle+(t*2-1)*span,k<5?out:inside,y)
    })
    a.add(wall,'stone')
    a.tube('gold',[-1,0,1].map(d=>polar(angle+d*.19,.301,1.005)),.008,5,4)
  }
}

function steed(a) {
  // The body leans into the neck. Hind hooves and the end of the tail meet the plinth.
  a.shape('stone',[
    [.466,.046,.093,.069],[.493,.099,.201,.051],[.544,.151,.28,.04],
    [.61,.182,.313,.038],[.691,.186,.315,.03],[.757,.175,.306,.026],
    [.815,.143,.275,.018],[.845,.084,.22,.012],[.858,.002,.145,.02],
  ],22)
  for(const s of sides) {
    const x=s*.112, dz=s*.057
    a.orb('stone',[x,.596,.209],[.104,.178,.143],[.4,0,s*.095],14,8)
    a.shape('stone',[
      [.179,.052,.066,.135+dz,x],[.232,.042,.041,.18+dz,x],[.268,.04,.045,.218+dz,x],
      [.375,.042,.056,.249+dz*.85,x],[.42,.052,.052,.219+dz*.62,x],
      [.495,.072,.068,.151+dz*.54,x],[.556,.085,.099,.153+dz*.4,x],[.676,.074,.081,.186,x],
    ],12)
    a.shape('bevel',[[.139,.058,.081,.115+dz,x],[.151,.066,.087,.112+dz,x],[.203,.054,.065,.133+dz,x],[.207,.04,.03,.141+dz,x]],12)
    a.shape('metal',[[.168,.061,.081,.119+dz,x],[.177,.065,.083,.123+dz,x],[.201,.057,.068,.133+dz,x],[.206,.05,.061,.133+dz,x]],12)
    a.rod('metal',[x,.275,.219+dz],[x,.308,.229+dz],.049,.048)
    a.orb('stone',[x,.708,-.151],[.096,.155,.136],[.27,0,s*.155])
    // Saddlecloth, pleated edging, two carved drops on the caparison.
    const rows=[[s*.175,.474,.1],[s*.199,.571,.098],[s*.2,.69,.1],[s*.164,.8,.099],[s*.084,.843,.104],[0,.853,.099]]
    a.ribbon('cloth',rows,[.006,.13,.164,.148,.128,.107],[0,0,1],.018)
    for(const sign of sides) a.tube('metal',rows.map(([x,y,z],i)=>[x+s*.011,y,z+sign*[.006,.109,.13,.128,.099,.086][i]]),.009)
    a.jewel('gold',[s*.214,.633,.11],[.016,.098,.063])
    a.jewel('gem',[s*.229,.633,.11],[.014,.066,.038])
  }
  a.shape('shade',[[.79,.11,.185,.067],[.827,.145,.186,.064],[.875,.14,.155,.066],[.892,.105,.135,.072],[.894,.003,.003,.07]],16)
  a.orb('metal',[0,.871,.203],[.138,.058,.054],[.28,0,0])
  a.shape('stone',[[.621,.095,.124,-.146],[.719,.147,.178,-.154],[.792,.159,.178,-.164],
    [.901,.14,.16,-.179],[.994,.125,.129,-.192],[1.072,.111,.123,-.227],[1.126,.079,.11,-.25],[1.14,.006,.041,-.266]],20)
  // Swept mane with flowing layered locks, individually tapered.
  for (const s of sides) {
    for(let i=0;i<5;i++) {
      const h=1.147-i*.057,z=-.207+.025*i,x=(i===0?.057:i===1?.081:.107)*s
      const pts=[[x,h,z-.033],[x*1.22,h+.008,z+.054],[x*1.35,h-.029,z+.119],[x*1.66,h-.103,z+.145],[x*1.77,h-.153,z+.201]]
      a.ribbon(i%2?'bevel':'metal',pts,[.009,.031,.052,.036,.001],[s*.68,.73,0],.029)
      a.tube('gold',pts.slice(1).map(([x,y,z])=>[x+s*.018,y+.002,z+.01]),.004,4,6)
    }
    a.tube('metal',[[0,.6,-.311],[s*.11,.657,-.289],[s*.177,.731,-.247],[s*.167,.811,-.173],[s*.139,.848,-.061]],.016)
    a.tube('cloth',[[0,.638,-.32],[s*.11,.689,-.299],[s*.16,.75,-.251],[s*.15,.815,-.201]],.016)
  }
  a.jewel('gold',[0,.647,-.334],[.08,.106,.037])
  a.jewel('light',[0,.648,-.36],[.047,.062,.023])
  // Tail lock, widening behind the hock with two filigree streams.
  const tail=[[0,.751,.26],[0,.742,.332],[.032,.632,.379],[.052,.48,.361],[.034,.319,.322],[-.031,.226,.295],[-.064,.128,.227]]
  a.ribbon('bevel',tail,[.037,.086,.073,.076,.089,.07,.025],[1,0,0],.05)
  for(const s of sides) {
    a.ribbon('stone',tail.map(([x,y,z],i)=>[x+s*.035,y,z+(i<3?.035:.027)]),[.016,.041,.042,.043,.044,.046,.006],[1,0,0],.033)
    a.tube('metal',tail.map(([x,y,z],i)=>[x+s*(i===6?.012:.038),y,z+.055]),.006)
  }
}
function muzzle(a) {
  a.shape('stone',[
    [.844,.021,.019,-.434],[.855,.075,.065,-.439],[.892,.089,.081,-.431],[.928,.079,.081,-.414],
    [.977,.081,.089,-.373],[1.021,.098,.127,-.334],[1.073,.115,.125,-.317],
    [1.134,.104,.09,-.295],[1.158,.071,.072,-.275],[1.165,.01,.036,-.264],
  ],18)
  for(const s of sides) {
    a.orb('stone',[s*.066,1.024,-.277],[.063,.087,.094],[.24,0,0])
    a.shape('stone',[[1.095,.032,.044,-.258,s*.069],[1.166,.037,.04,-.255,s*.079],[1.212,.025,.027,-.243,s*.088],[1.266,.003,.005,-.231,s*.107]],10)
    a.jewel('bevel',[s*.089,1.193,-.276],[.02,.054,.008],[.24,0,-s*.2])
    a.orb('shade',[s*.063,.896,-.476],[.026,.013,.014],[.19,-s*.64,-s*.28],9,5)
    a.orb('black',[s*.095,1.059,-.369],[.018,.021,.039],[.3,-s*.27,0])
    a.orb('light',[s*.107,1.061,-.375],[.009,.011,.024],[.22,-s*.33,0],10,6)
    a.tube('bevel',[[s*.081,1.061,-.401],[s*.107,1.076,-.373],[s*.121,1.08,-.345]],.006,5,5)
    a.tube('metal',[[0,1.088,-.436],[s*.073,1.094,-.41],[s*.113,1.107,-.336],[s*.117,1.095,-.269],[s*.124,1.052,-.214]],.012)
    a.tube('metal',[[s*.088,.923,-.417],[s*.106,.972,-.338],[s*.131,1.026,-.29],[s*.126,1.086,-.282]],.009)
    a.tube('cloth',[[-s*.006,.928,-.496],[s*.058,.931,-.48],[s*.084,.921,-.427],[s*.068,.902,-.363],[0,.872,-.36]],.016,6,8)
    a.orb('gold',[s*.09,.911,-.418],[.017,.028,.027])
    a.orb('gem',[s*.105,.912,-.418],[.008,.016,.016],null,8,5)
    a.tube('shade',[[s*.094,.906,-.411],[s*.164,.868,-.315],[s*.204,.854,-.166],[s*.19,.893,-.067],[s*.129,.898,.044],[s*.082,.868,.082]],.009,5,10)
  }
  a.jewel('gold',[0,.927,-.513],[.021,.026,.01])
  a.tube('bevel',[[-.062,.875,-.489],[0,.872,-.513],[.062,.875,-.489]],.0038,4,6)
  a.ribbon('metal',[[0,.951,-.496],[0,1.002,-.474],[0,1.079,-.45],[0,1.108,-.426],[0,1.15,-.35],[0,1.166,-.265],[0,1.144,-.197]],[.012,.023,.051,.03,.025,.029,.01],[1,0,0],.009)
  a.jewel('light',[0,1.074,-.451],[.023,.048,.013])
}
function foreleg(a,s) {
  const x=s*.129, shift=s*.046, tip=.405+shift
  const joint=[x,.551+shift,-.346]
  a.rod('stone',[x,.714,-.167],joint,.078,.056,12)
  a.orb('stone',joint,[.062,.062,.072])
  a.rod('stone',joint,[x,tip,-.256],.047,.033)
  a.rod('metal',[x,.538+shift,-.341],[x,.496+shift,-.316],.055,.05)
  a.rod('gold',[x,.445+shift,-.289],[x,.424+shift,-.277],.042,.044)
  a.orb('stone',[x,tip,-.263],[.044,.061,.044],[.3,0,0])
  a.rod('bevel',[x,tip,-.249],[x,tip-.064,-.276],.045,.064)
  a.rod('metal',[x,tip-.052,-.272],[x,tip-.074,-.282],.063,.067)
}

function legPose(a,straight) {
  for(const s of sides) {
    const down=s===straight
    const knee=down ? [s*.079,-.137,-.018] : [s*.191,-.071,-.067]
    const ankle=down ? [s*.093,-.312,.048] : [s*.213,-.238,.021]
    const shin=f=>knee.map((v,i)=>v+(ankle[i]-v)*f)
    a.rod('shade',[s*.066,.021,.065],knee,.071,.057)
    a.orb('metal',knee,[.061,.065,.052])
    a.rod('black',knee,ankle,.051,.038)
    a.rod('metal',shin(.32),shin(.46),.052,.051)
    const foot=(x,y,z)=>[ankle[0]+s*x,ankle[1]+y,ankle[2]+z]
    a.orb('shade',foot(-.002,-.004,-.033),[.046,.045,.087],[.09,0,-s*.13])
    a.tube('gold',[foot(-.003,.042,.016),foot(.025,-.01,-.003),foot(.024,-.039,-.059),foot(-.008,-.041,-.081),foot(-.033,-.011,-.062)],.007,4,7)
  }
  return a.build('boots')
}
function boots(a) {
  // Each leg has an independent standing pose, so the near foot clears the
  // saddle before the far knee drops. Vertex and normal streams share topology.
  const mesh=legPose(a,0), g=mesh.geometry
  const poses=sides.map(s=>legPose(a,s).geometry)
  g.morphAttributes.position=poses.map(p=>p.attributes.position)
  g.morphAttributes.normal=poses.map(p=>p.attributes.normal)
  mesh.updateMorphTargets()
  g.computeBoundingSphere()
  return mesh
}
function pilgrim(a) {
  // This subassembly uses a local origin on the saddle. The client can raise it freely.
  a.shape('cloth',[[-.05,.109,.094,.072],[.044,.122,.105,.073],[.144,.098,.082,.07],
    [.226,.128,.103,.054],[.315,.146,.106,.035],[.348,.117,.09,.04],[.387,.078,.068,.043]],20)
  a.shape('metal',[[.106,.114,.093,.072],[.115,.119,.096,.072],[.15,.107,.09,.07],[.156,.099,.081,.07]],16)
  a.jewel('gold',[0,.133,-.03],[.031,.041,.013])
  for(const s of sides) {
    a.orb('silk',[s*.127,.305,.042],[.084,.077,.109],[0,0,s*.3])
    a.orb('metal',[s*.147,.313,.034],[.077,.072,.105],[0,0,s*.37])
    a.tube('gold',[[s*.145,.365,-.041],[s*.139,.317,-.076],[s*.063,.254,-.072],[0,.219,-.058]],.008)
    if(s===1) {
      a.rod('cloth',[s*.151,.317,.026],[s*.21,.184,.007],.061,.051)
      a.orb('silk',[s*.21,.184,.007],[.057,.057,.057])
      a.rod('silk',[s*.21,.184,.007],[s*.182,.131,-.132],.054,.045)
      a.rod('gold',[s*.187,.14,-.101],[s*.182,.13,-.138],.051,.047)
      a.orb('shade',[s*.171,.131,-.146],[.045,.038,.048])
    }
  }
  a.jewel('metal',[0,.226,-.069],[.037,.055,.018])
  a.jewel('light',[0,.226,-.082],[.022,.039,.015])
  // A peaked, backwards-folding hood with a recessed face and bright hem.
  a.shape('silk',[[.309,.094,.084,.057],[.347,.146,.129,.045],[.384,.138,.128,.044],
    [.429,.127,.129,.022],[.525,.128,.139,.019],[.584,.116,.13,.036],[.643,.089,.112,.046],
    [.681,.067,.083,.083],[.708,.034,.062,.13],[.717,.018,.038,.179],[.701,.002,.001,.258]],20,5,
    (p,j,t)=>[p[0],p[1]+.008*sin(t*5)*sin(j*.36),p[2]])
  a.orb('black',[0,.483,-.085],[.106,.127,.048],[.025,0,0],18,11)
  for(const s of sides) {
    const hem=[[0,.614,-.113],[s*.074,.568,-.121],[s*.105,.499,-.117],[s*.098,.407,-.106],[s*.042,.353,-.102],[0,.346,-.106]]
    a.tube('cloth',hem.map(([x,y,z])=>[x*1.12,y,z+.035]),.036,7,13)
    a.tube('gold',hem,.009,5,12)
    a.tube('silk',[[s*.048,.645,-.038],[s*.11,.566,-.044],[s*.125,.459,-.024],[s*.128,.372,.026]],.017)
    a.orb('light',[s*.039,.487,-.131],[.019,.009,.006],[0,-s*.18,s*.145],10,6)
  }
  a.jewel('gold',[0,.61,-.122],[.028,.043,.009])
  a.jewel('gem',[0,.609,-.128],[.019,.029,.008])
}
function mantle(a) {
  const rows=[[.349,.144,.086],[.318,.182,.116],[.246,.193,.186],[.126,.174,.242],[.016,.194,.291],[-.074,.236,.352],[-.131,.246,.402],[-.168,.253,.444]]
  const point=(j,t)=>{
    const [y,w,z]=rows[j], q=2*t-1
    return [w*q+.068*Math.pow(j/7,2),y+(j===7?.066*Math.abs(q)+.017*cos(3*Math.PI*q):0),
      z-.084*q*q+.021*cos(4*Math.PI*q+.44*j)+.014*cos(Math.PI*2*q)]
  }
  const g=surface(rows.length,25,(j,i,t)=>point(j,t),false)
  a.add(g,'cloth')
  const rev=g.clone(), idx=rev.index.array
  for(let i=0;i<idx.length;i+=3) [idx[i],idx[i+1]]=[idx[i+1],idx[i]]
  rev.computeVertexNormals()
  a.add(rev,'silk')
  for(const t of [.022,.978]) a.tube('gold',rows.map((_,j)=>point(j,t)),.008,5,15)
  a.tube('metal',Array.from({length:25},(_,i)=>point(7,i/24)),.008,5,30)
  for(const t of [.25,.75]) a.tube('silk',rows.map((_,j)=>point(j,t)),.008,4,12)
  a.jewel('metal',[0,.154,.259],[.068,.108,.019],[-.4,0,0])
  a.jewel('light',[0,.154,.267],[.036,.074,.015],[-.4,0,0])
}
function spellArm(a) {
  a.rod('cloth',[-.148,.308,.027],[-.238,.203,.006],.066,.06)
  a.orb('silk',[-.238,.205,.01],[.062,.06,.061])
  a.rod('silk',[-.237,.207,.01],[-.291,.32,-.096],.055,.06)
  a.rod('gold',[-.277,.296,-.077],[-.291,.32,-.096],.064,.068)
  a.orb('shade',[-.298,.346,-.122],[.046,.041,.058],[.15,0,.22])
  for(let i=0;i<4;i++) {
    const x=-.331+i*.016
    a.rod('shade',[x,.341,-.14],[x-.005,.377,-.176+Math.abs(i-1.5)*.007],.012,.009,6)
  }
  a.jewel('gem',[-.3,.45,-.118],[.048,.086,.048])
  a.jewel('light',[-.3,.459,-.118],[.044,.069,.044],[0,.79,0])
  a.add(new T.TorusGeometry(.068,.004,5,28),'gold',[-.3,.452,-.119],[1.17,.21,.1])
}

// The guardians' segmented vambraces unfold from under the mantle when casting.
// The wrists face down locally. At full extension the palms face the other rank.
function gauntlet(a,s) {
  const elbow=[s*.052,-.146,-.019], wrist=[s*.026,-.266,-.111]
  a.rod('shade',[0,.003,0],elbow,.071,.057,8)
  a.rod('stone',[0,-.006,0],[s*.038,-.107,-.016],.082,.067,10)
  a.rod('metal',[s*.034,-.09,-.012],[s*.041,-.112,-.017],.072,.07,10)
  a.orb('bevel',elbow,[.068,.065,.062],null,10,6)
  a.rod('cloth',elbow,wrist,.077,.05)
  a.rod('stone',[s*.049,-.156,-.028],[s*.033,-.231,-.089],.083,.063)
  a.rod('gold',[s*.047,-.161,-.033],[s*.042,-.183,-.05],.085,.079)
  a.rod('metal',[s*.032,-.237,-.094],[s*.026,-.264,-.112],.065,.064)
  a.orb('stone',[s*.023,-.294,-.127],[.068,.052,.076],[.17,0,0])
  a.jewel('gold',[s*.023,-.342,-.131],[.048,.012,.051])
  a.jewel('light',[s*.023,-.352,-.131],[.029,.01,.034])
  for(let i=0;i<4;i++) {
    const dx=i-1.5, x=s*(.023+dx*.031)
    const tip=[x+s*dx*.015,-.323,-.263+dx*dx*.012]
    a.rod('stone',[x,-.292,-.164],tip,.02,.014,7)
    a.orb('gold',tip,[.014,.014,.017],null,6,4)
  }
  a.rod('stone',[-s*.024,-.297,-.115],[-s*.073,-.326,-.152],.026,.014,7)
}

function beacon(a) {
  a.jewel('gem',[0,.154,0],[.098,.18,.098])
  a.jewel('light',[0,.154,0],[.094,.159,.094],[0,.785,0])
  for (const tilt of sides)
    a.add(new T.TorusGeometry(.148,.009,5,26),'gold',[0,.154,0],[tilt*.91,0,0])
}

function sculpture(type,color) {
  const master = new T.Group()
  master.rotation.y = (color==='w'?0:Math.PI) + (type==='n' ? -.34 : 0)
  const a=new Atelier(color)
  plinth(a,type==='p'?.292:type==='n'?.364:.35,type==='p')
  master.add(a.build('foot'))
  if (type==='n') {
    steed(a)
    const body=a.build('body')
    master.add(body)
    // Nested joint coordinates below are in board space at rest.

    muzzle(a)
    body.add(a.build('poll',[0,1.014,-.225]))
    for (const s of sides) {
      foreleg(a,s)
      body.add(a.build(s===1?'near':'far',[s*.129,.714,-.167]))
    }
    const rider=new T.Group()
    rider.position.y=.905
    rider.name='rider'
    rider.visible=false
    body.add(rider)
    pilgrim(a)
    rider.add(a.build('mage'),boots(a))
    mantle(a)
    rider.add(a.build('cloak',[0,.325,.107]))
    spellArm(a)
    rider.add(a.build('hand',[-.14,.312,.02]))
  } else {
    if(type==='r') rook(a)
    else {
      const y=torso(a,type)
      if(type==='p') helmet(a,y+.198,.182,true)
      if(type==='b') mitre(a)
      if(type==='k'||type==='q') monarch(a,type==='k')
    }
    master.add(a.build('body',[0,.14,0]))
    if(type==='r') {
      beacon(a)
      const core=a.build('beacon')
      core.visible=false
      core.position.y=.71
      master.add(core)
    } else {
      const shoulderY={p:.386,b:.708,q:.781,k:.817}[type]
      const shoulderX={p:.128,b:.187,q:.187,k:.202}[type]
      for(const s of sides) {
        gauntlet(a,s)
        const arm=a.build(s===1?'right':'left')
        arm.position.set(s*shoulderX,shoulderY-.14,0)
        arm.visible=false
        master.getObjectByName('body').add(arm)
      }
    }
  }
  return master
}

export function makePiece(type,color) {
  const key=color+type
  if (!designs.has(key)) designs.set(key,sculpture(type,color))
  const root = new T.Group(), art=designs.get(key).clone()
  root.name = key
  root.add(art)
  const part = name => art.getObjectByName(name)
  const body=part('body'), rider=part('rider')
  const poll=part('poll'), near=part('near'), far=part('far'), cloak=part('cloak'), hand=part('hand'), mage=part('mage')
  const arms=[part('left'),part('right')], core=part('beacon'), bootsMesh=part('boots')
  if (rider) root.userData.rider=rider
  root.userData.tick=(t,attack=0,walk=0)=>{
    const beat=sin(t*11)
    if(rider){
      const angle=.153*attack+.029*walk*beat
      body.rotation.x=angle
      body.position.y=.155*(1-cos(angle))+.156*sin(angle)
      body.position.z=.156*(1-cos(angle))-.155*sin(angle)
      poll.rotation.x=-.31*attack+.085*walk*beat+.018*sin(t*2.25)
      near.rotation.x=-.71*attack+.36*walk*beat
      far.rotation.x=-.52*attack-.38*walk*beat
      const lift=T.MathUtils.clamp(rider.position.z/.87,0,1)
      const jump=sin(lift*Math.PI), nearLeg=rider.position.x>0?1:0
      bootsMesh.morphTargetInfluences[nearLeg]=T.MathUtils.smoothstep(lift,.22,.75)
      bootsMesh.morphTargetInfluences[1-nearLeg]=T.MathUtils.smoothstep(lift,.46,.98)
      mage.rotation.x=-.125*attack+.027*walk*beat+.009*sin(t*2.6)-.095*jump
      hand.rotation.x=.26*attack+.06*sin(t*1.83)+.056*walk*beat+.721*lift-.29*jump
      hand.rotation.z=.37*jump
      cloak.rotation.x=-.09*attack-.23*walk+.034*sin(t*3.14)+.404*lift-.56*jump
      cloak.rotation.y=.047*sin(t*2.54)+.09*walk*sin(t*9)
    } else {
      body.rotation.x=-(type==='r'?.083:.173)*attack+.015*walk*beat
      body.rotation.y=(type==='r'?.393:.145)*attack+.035*walk*beat
      if(core) {
        core.visible=attack>.008
        core.position.y=.71+.389*attack
        core.rotation.y=t*7
        core.scale.setScalar(attack)
      } else for(let i=0;i<2;i++) {
        const arm=arms[i], s=i*2-1
        arm.visible=attack>.008
        if(!arm.visible)continue
        const rise=T.MathUtils.smoothstep(attack,0,.6)
        arm.scale.setScalar((type==='p'?.699:1)*rise)
        const pitch=type==='b'?.35*s:type==='k'?.19*s:type==='q'?.198:0
        arm.rotation.set(.21+(1.18+pitch)*attack, .215*s*attack, s*.36*(1-attack),'YXZ')
      }
    }
  }
  return root
}


