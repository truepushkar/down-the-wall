// The night over the fort. Moonlight itself is made where the sun is (NIGHT in core.js); here are the sky and the air between.
// The moon stands in the direction of the baked ridge shadows. Everything is drawn before temporal AA and bloom so highlights stay calm in motion.
export const sky = `
float starHash(vec2 p){vec3 a=fract(p.xyx*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
const vec3 MOON=vec3(-.2848,.1329,-.9493);
vec3 horizon(vec3 d){
  float up=max(d.y,0.),side=dot(normalize(d.xz+1e-5),normalize(MOON.xz))*.5+.5;
  vec3 c=mix(vec3(.036,.052,.098),vec3(.0022,.0045,.017),1.-exp(-up*4.2));
  c+=vec3(.050,.072,.115)*exp(-up*6.)*side*side;
  // lamps of the towns below the ridges and the smoke of the feast
  c+=vec3(.075,.030,.012)*exp(-up*13.);
  return c+uBuC*.05*exp(-up*7.);
}
vec3 stars(vec3 d,float n,float th,float gain){
  vec2 uv=d.xz/(1.+abs(d.y))*n,i=floor(uv);float k=starHash(i);if(k<th)return vec3(0.);
  float m=starHash(i+71.),t=starHash(i+19.);vec2 c=.5+.3*(vec2(starHash(i+7.),starHash(i+3.))-.5);
  return mix(vec3(1.,.78,.56),vec3(.72,.86,1.25),t)*gain*(.12+m*m*m)*(1.-smoothstep(.04,.20+.16*m,length(fract(uv)-c)))*(.86+.14*sin(uT*(2.+3.*m)+k*900.));
}
vec3 nightSky(vec3 d){
  float r=length(d-MOON);vec3 col=horizon(d);
  float clear=smoothstep(.02,.30,d.y)*smoothstep(.10,.5,r);
  // the band of the Milky Way
  vec3 ax=normalize(vec3(.62,.42,.66));float b=dot(d,ax),band=exp(-b*b*22.);
  float dust=fb2(d.xz/(1.+d.y)*4.1+3.),fine=fb2(d.zx/(1.+d.y)*11.);
  col+=mix(vec3(.030,.034,.062),vec3(.060,.046,.044),dust)*band*smoothstep(.30,.75,dust*.6+fine*.5)*clear*1.1;
  col+=(stars(d,250.,.972,2.3)+stars(d,560.,.965-.03*band,.75)*(.6+band))*clear;
  // thin high cloud, silver near the moon and coloured by the fireworks
  if(d.y>0.){vec2 q=d.xz/(d.y+.16);float n=fb2(q*.72+uT*.0022),m=fb2(q*2.3-uT*.004+n*2.);
    float c=smoothstep(.46,.82,n*.72+m*.34)*smoothstep(.0,.14,d.y);
    col=mix(col,vec3(.017,.023,.041)+vec3(.30,.36,.46)*(.33*exp(-r*5.)+.03)+uBuC*.10,c*.72);}
  col+=vec3(.60,.76,1.)*(.00013/(.0006+r*r)*.12+.10*exp(-r*11.)+.030*exp(-r*3.5));
  // the face of the moon: seas and a softer rim
  if(r<.019){vec2 q=(d-MOON).xy*75.;float s=fb2(q*1.5+4.);col=mix(col,vec3(2.5,2.45,2.25)*mix(.55,1.05,smoothstep(.30,.62,s))*(1.-.25*dot(q,q)*.5),1.-smoothstep(.0165,.0178,r));}
  return col;
}
vec3 moonlit(vec3 o,vec3 d,float z,vec4 v){
  // a night eye sees little colour where there is little light
  float l=dot(o,vec3(.31,.58,.11));o=mix(vec3(l)*vec3(.82,.98,1.28),o,mix(.62,1.,smoothstep(.015,.16,l)));
  float far=1.-exp(-z*.00030-z*z*2.6e-8);
  return mix(o*v.a+v.rgb,horizon(vec3(d.x,max(.012,d.y),d.z)),min(.88,far));
}
`
