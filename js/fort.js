// A fictional hill fort. All gates use the same local axes and passage limits as track.js.
import * as T from 'three'
import {mat,U} from './core.js'

const sandstone=[.49,.225,.096], buff=[.73,.44,.22], red=[.31,.085,.032]
const gold=[.95,.53,.13], windowLight=[3.5,.103,.035], flame=[14,.44,.09]
const stoneShader=`
vec3 local=vP+uCamW;
if(vC.r>1.){
  float pulse=.95+.05*sin(uT*7.+local.x*1.3+local.z);
  emi=vC*pulse;
  alb=vec3(.0);
}else{
  // Uneven sandstone courses and a worn edge on each block.
  vec2 face=vec2(abs(N.y)>.7?local.x:(abs(N.x)>.7?local.z:local.x),abs(N.y)>.7?local.z:local.y);
  vec2 block=face*vec2(1.5,3.4);
  block.x+=.5*mod(floor(block.y),2.);
  vec2 joint=min(fract(block),1.-fract(block));
  float grout=smoothstep(.0,.035,min(joint.x,joint.y)+.45*fwidth(block.y));
  float grain=fract(sin(dot(floor(face*93.),vec2(47.3,27.1)))*7943.);
  float tone=fract(sin(dot(floor(block),vec2(17.3,31.1)))*873.);
  alb=vC*(.8+.2*tone+.12*grain)*mix(.63,1.,grout);
  ro=.89;
  emi=alb*vec3(1.1,.32,.06)*(.61+.39*max(0.,N.y));
}`
const box=new T.BoxGeometry(), pillar=new T.CylinderGeometry(.5,.55,1,10)
const dome=new T.SphereGeometry(.5,18,8,0,Math.PI*2,0,Math.PI/2)
const finial=new T.ConeGeometry(.5,1,10)
const up=new T.Vector3(0,0,1)

// Merge non-moving parts of one gate into one mesh. No per-stone draw calls.
function gateway(K,w,index,material){
  const p=K.at(w.sm),depth=w.s1-w.s0,half=depth/2
  const points=[],normals=[],colors=[],indices=[]
  const scale=new T.Vector3(),q=new T.Quaternion(),v=new T.Vector3(),n=new T.Vector3()
  function piece(g,x,y,z,a,b,c,color,angle=0){
    const start=points.length/3
    q.setFromAxisAngle(up,angle)
    const {normal,position}=g.attributes
    for(let i=0;i<position.count;i++){
      v.fromBufferAttribute(position,i).multiply(scale.set(a,b,c)).applyQuaternion(q)
      points.push(v.x+x,v.y+y,v.z+z)
      n.fromBufferAttribute(normal,i).set(n.x/a,n.y/b,n.z/c).normalize().applyQuaternion(q)
      normals.push(n.x,n.y,n.z)
      colors.push(...color)
    }
    for(const i of g.index.array)indices.push(i+start)
  }
  const block=(...args)=>piece(box,...args)
  const height=[7.3,8.6,6.3,8,7,10][index]
  const width=index===5?7:5
  const stone=index%2?buff:sandstone
  // A shallow vault between the two arch surrounds.
  for(const side of [-1,1])for(let j=0;j<6;j++){
    const dx=.25*(j+.5),top=2.53+Math.sqrt(2.25-dx*dx)
    if(top<4)block(dx*side,(top+4)/2,0,.254,4.01-top,depth,buff)
  }
  block(0,-5.002,0,width*2,10,depth+.04,stone)
  block(0,(height+4)/2,0,3.02,height-4,depth,stone)
  for(const side of [-1,1]){
    block(side*(width+1.5)/2,2,0,width-1.5,4,depth,stone)
    block(side*(width+1.5)/2,(height+4)/2,0,width-1.5,height-4,depth,stone)
    for(let j=1;j<depth;j+=3){
      block(side*1.499,2,j-half,.012,1,.55,windowLight)
      for(let k=-2;k<=2;k++)block(side*1.487,2,j-half+k*.12,.018,1.04,.046,red)
      for(let k=-1;k<=1;k++)block(side*1.48,2+k*.27,j-half,.02,.05,.6,red)
      block(side*1.48,1.46,j-half,.07,.1,.82,red)
      block(side*1.49,2.6,j-half,.065,.1,.84,buff)
      block(side*1.49,2.77,j-half,.04,.29,.29,gold,Math.PI/4)
    }
  }
  // Cusped arch surrounds, carved balconies and projecting cornices on both elevations.
  for(const face of [-1,1]){
    const z=face*half
    for(let i=0;i<32;i++){
      const a=(i+.5)*Math.PI/32,r=1.78+.07*Math.cos(16*a)
      piece(box,Math.cos(a)*r,2.45+Math.sin(a)*r,z,.48,.19,.39,i%4?buff:gold,a)
    }
    // Scalloped surround and inset diamond tiles.
    for(let j=0;j<17;j++){
      const a=j*Math.PI/16
      block(2.1*Math.cos(a),2.45+2.1*Math.sin(a),z+face*.09,.24,.22,.22,gold,a+Math.PI/4)
    }
    for(const side of [-1,1]){
      const x=side*(width-.98)
      block(side*1.78,1.23,z,.5,2.46,.42,buff)
      for(const y of [.17,2.38])block(side*1.82,y,z,.64,.22,.59,red)
      block(side*2.41,3.52,z+face*.05,.52,.52,.32,red,.785)
      block(side*2.41,3.52,z+face*.1,.29,.29,.34,gold,.785)
      block(x,2.28,z,1.95,.28,1.63,buff)
      block(x,3.1,z+face*.02,1.39,1.4,.1,windowLight)
      for(let j=-3;j<=3;j++)block(x+j*.22,3.12,z+face*.14,.062,1.48,.16,red)
      for(const j of [-1,1])piece(pillar,x+j*.76,3.16,z+face*.6,.18,1.57,.18,buff)
      block(x,3.94,z,1.96,.18,1.74,red)
      block(x,2.53,z+face*.75,1.77,.29,.18,stone)
      for(let j=0;j<7;j++)block(x-.69+j*.23,2.56,z+face*.86,.11,.1,.06,gold)
    }
    for(const y of [4.56,5.93,height-.25])block(0,y,z,width*2+.52,.16,.75,buff)
    for(let i=-3;i<=3;i++){
      const x=i*1.23
      block(x,5.19,z+face*.035,.65,1.04,.09,red)
      for(let j=-1;j<=1;j++)block(x+j*.18,5.22,z+face*.1,.097,.83,.08,windowLight)
    }
    // Sculpted eaves and a repeating illuminated crest.
    for(let i=-8;i<=8;i++){
      const x=i*width/9
      block(x,height+.49,z,.32,.47,.38,buff)
      block(x,height+.72,z,.25,.25,.29,stone,Math.PI/4)
      block(x,height+.4,z+face*.21,.09,.145,.04,windowLight)
    }
    for(let i=-16;i<=16;i++){
      const x=i*(width-.22)/16
      block(x,4.81-.11*Math.abs(Math.sin(x*1.08)),z+face*.45,.094,.112,.09,flame)
    }
  }
  for(const [y,pad] of [[height,.54],[height+.23,.15]])block(0,y,0,2*width+pad,.21,depth+pad,red)
  function chhatri(x,y,z,r){
    piece(pillar,x,y+.13,z,2*r,.26,2*r,buff)
    for(let j=0;j<8;j++){
      const a=j*Math.PI/4
      piece(pillar,x+.73*r*Math.cos(a),y+.24+.57*r,z+.73*r*Math.sin(a),.13*r,1.14*r,.13*r,buff)
    }
    piece(pillar,x,y+.22+.57*r,z,r*.4,r*.84,r*.4,windowLight)
    piece(pillar,x,y+.23+1.14*r,z,2.03*r,.17*r,2.03*r,red)
    piece(dome,x,y+.25+1.18*r,z,1.78*r,1.93*r,1.78*r,buff)
    piece(finial,x,y+.23+2.36*r,z,.26*r,.65*r,.26*r,gold)
  }
  for(const side of [-1,1])for(const end of [-1,1])
    chhatri(side*(width-1.13),height+.29,end*(half-1.3),index===2 ? .84 : 1.25)
  if(index!==2)chhatri(0,height+.3,0,1.7+index*.21)
  const geo=new T.BufferGeometry()
  for(const [key,arr] of [['position',points],['normal',normals],['aC',colors]])geo.setAttribute(key,new T.Float32BufferAttribute(arr,3))
  geo.setIndex(indices)
  const mesh=new T.Mesh(geo,material)
  mesh.position.set(p.x,p.y,p.z)
  mesh.rotation.y=-p.h
  return mesh
}

// Group lamps by distance along the course, so off-screen stretches are cheap.
function lamps(root,K,material,anchors){
  const groups=new Map(),lights=[]
  const matrix=new T.Matrix4(),place=new T.Vector3(),rotation=new T.Quaternion(),size=new T.Vector3()
  const put=(id,x,y,z,a,b,c,power)=>{
    let group=groups.get(id)
    if(!group)groups.set(id,group=[])
    group.push([x,y,z,a,b,c,power])
  }
  for(const [s,side,x,y,z] of anchors){
    const id=Math.floor(s/80)
    put(id,x,y+.034,z,.255,.082,.255,0)
    put(id,x,y+.144,z,.10,.152,.10,1)
    lights.push({x,y:y+.24,z,s,side})
  }
  lights.sort((a,b)=>a.s-b.s)
  // Tiny settlements on the hills, at terrain height.
  for(let j=0;j<60;j++){
    const p=K.at(30+j*28,(j%2?1:-1)*(110+80*(1+Math.cos(j*5))))
    for(let i=0;i<55;i++){
      const x=p.x+Math.sin(i*7.1)*i,z=p.z+Math.cos(i*4.1)*i*.62,y=K.terrain(x,z)
      if(y>124 && Number.isFinite(y))put('hills',x,y+5.1,z,1.32,.78,1.05,.48+.19*Math.cos(i))
    }
  }
  for(const [id,a] of groups){
    const geo=id==='hills'?new T.BoxGeometry():new T.CylinderGeometry(.43,.19,1,8)
    const obj=new T.InstancedMesh(geo,material,a.length),attr=[]
    a.forEach(([x,y,z,w,h,d,power],i)=>{
      obj.setMatrixAt(i,matrix.compose(place.set(x,y,z),rotation,size.set(w,h,d)))
      attr.push(power,x,z,1)
    })
    geo.setAttribute('aI',new T.InstancedBufferAttribute(new Float32Array(attr),4))
    obj.userData.noShadow=true
    root.add(obj)
  }
  const rows=[lights.filter(l=>l.side===-1),lights.filter(l=>l.side===1)]
  return s=>{
    for(let i=0;i<2;i++){
      const row=rows[i]
      let lo=0,hi=row.length-1
      while(lo<hi){const m=(lo+hi)>>1;if(row[m].s<s)lo=m+1;else hi=m}
      if(!row.length)continue
      const a=row[Math.max(0,lo-1)],b=row[lo],at=U.uFlP.value[i]
      if(b.s-a.s>4||Math.abs(b.s-s)>4){
        const p=K.at(s,(i?1:-1)*1.52)
        at.set(p.x,p.y+1.9,p.z, K.zoneAt(s).kind==='T'?3:0)
      }else{
        const t=Math.min(1,Math.max(0,(s-a.s)/(b.s-a.s||1)))
        at.set(a.x+t*(b.x-a.x),a.y+t*(b.y-a.y),a.z+t*(b.z-a.z),1.45)
      }
    }
  }
}
export async function build({K}){
  const root=new T.Group(),stone=mat({color:true,frag:stoneShader})
  for(const [i,w] of K.TOWERS.entries()){
    root.add(gateway(K,w,i,stone))
    await new Promise(resolve=>setTimeout(resolve,0))
  }
  const oil=mat({vert:`if(vI.x>.99){p.xz*=1.-1.65*p.y;p.x+=.092*sin(uT*6.+vI.z)*(p.y+.5);}`,frag:`
    alb=vec3(.36,.095,.033);
    if(vI.x>0.){
      float flicker=.93+.07*sin(vI.y+uT*6.)+.035*sin(uT*11.+vI.z);
      emi=vec3(17.,.51,.16)*vI.x*flicker;
    }`})
  let illuminate
  return {root,
    mountLights(anchors){illuminate=lamps(root,K,oil,anchors)},
    update(t,dt,st){illuminate?.(st.s+1.6)}
  }
}
