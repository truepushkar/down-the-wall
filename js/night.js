// The world-space moon follows the same azimuth as the baked ridge shadows.
// Evaluate before temporal AA and bloom so highlights remain stable in motion.
export const sky = `
float starHash(vec2 p){
  vec3 a=fract(p.xyx*.1031);
  a+=dot(a,a.yzx+33.33);
  return fract((a.x+a.y)*a.z);
}
vec3 nightSky(vec3 d){
  vec3 m=normalize(vec3(-.30,.14,-1.));
  float r=length(d-m), h=smoothstep(-.1,.55,d.y);
  vec3 col=mix(vec3(.052,.083,.155),vec3(.003,.007,.032),sqrt(h));
  col+=vec3(.55,.73,1.)*(.001/(.004+r*r)*.16+.22*exp(-r*37.));
  vec2 uv=d.xz/(1.+abs(d.y))*440.;
  float k=starHash(floor(uv));
  col+=smoothstep(.966,1.,k)*(1.-smoothstep(.03,.30,length(fract(uv)-.5)))*smoothstep(.01,.25,d.y)*.9;
  col+=vec3(2.1,2.35,2.65)*(1.-smoothstep(.016,.0175,r))*(.86+.14*starHash(floor(d.xy*360.)));
  // A distant, slow gold burst. The matching low report is scheduled in sound.js.
  float time=mod(uT,14.);
  if(time<3.1){
    vec3 axis=normalize(vec3(.27+.51*sin(floor(uT/14.)*5.),.108,-1.));
    vec2 p=d.xy-axis.xy;
    p.y+=.007*time*time;
    float rad=length(p);
    if(rad<.11 && d.z<0.){
      float theta=atan(p.y,p.x)*6.3662;
      float j=starHash(vec2(floor(theta),1.));
      float f=(.05+.043*j)*(1.-exp(-1.55*time));
      float line=abs(fract(theta)-.5)*rad;
      float tail=smoothstep(f-.026,f,rad)*(1.-smoothstep(f,f+.002,rad));
      col+=vec3(4.2,1.63,.36)*(1.-smoothstep(.001,.007,line))*tail*(1.-smoothstep(.7,3.,time));
    }
  }
  return col;
}
vec3 moonlit(vec3 o,vec3 d,float z,vec4 fog){
  float l=dot(o,vec3(.31,.58,.11));
  vec3 cool=mix(vec3(l),o,.38)*vec3(.084,.154,.33);
  // Compress specular daylight on water while preserving moon reflections.
  cool=cool/(1.+cool*.62);
  vec3 p=d*z;
  float warmth=0.;
  for(int i=0;i<2;i++){
    vec3 q=p-(uFlP[i].xyz-uCamW);
    warmth+=uFlP[i].w/(.42+dot(q,q));
  }
  vec3 lit=cool+vec3(.012,.016,.026)*(1.-smoothstep(4.,32.,z))+vec3(.95,.35,.058)*min(1.2,warmth)*(.16+min(l,1.));
  float ember=smoothstep(12.,20.,o.r/max(.002,o.g))*smoothstep(.36,1.6,o.r);
  lit=mix(lit,vec3(o.r,o.g*8.4,o.b*1.2),ember);
  float haze=min(.9,1.-exp(-z*.0006)*mix(.55,1.,fog.a));
  return mix(lit,vec3(.05,.081,.151),haze);
}
`
