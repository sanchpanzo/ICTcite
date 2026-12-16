// =====================================================================
// Чёрная дыра — общий код для главной (мини-дыра) и страницы 404.
// Трассировка лучей в метрике Шварцшильда (WebGL): каждый луч от камеры
// изгибается гравитацией (x'' = -1.5·h²·x / r⁵, Rs = 1), пересекает аккреционный
// диск (может несколько раз — отсюда арки над и под тенью), падает за горизонт
// или улетает — и тогда берёт цвет искажённого звёздного неба.
//
//   BH.create(canvas, {mini:true})  → {gl, U, draw(uniforms)} или null без WebGL
//   mini: прозрачный фон без неба (для кнопки на главной);
//   полный вариант: звёздное небо, туманности, виньетка (страница 404).
// =====================================================================
(function(){
'use strict';
const VS='attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
const FS=`
precision highp float;
uniform vec2 uRes,uC;
uniform float uTime,uPpu,uPull,uSpin,uHover,uSteps,uOff;
float hash(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*noise(p);p=p*2.03+vec3(1.7,9.2,3.1);a*=.5;}return v;}
#ifdef MINI
  #define HOVER_DISK .45
  #define HOVER_GLOW .8
#else
  #define HOVER_DISK .35
  #define HOVER_GLOW .6
vec3 sky(vec3 d){
  float n=fbm(d*2.2+vec3(3.1,1.7,.4)), m=fbm(d*4.3+vec3(7.,2.,9.));
  vec3 c=vec3(.006,.014,.034);
  c+=vec3(.035,.07,.19)*smoothstep(.42,.85,n);                      // синяя туманность
  c+=vec3(.16,.05,.2)*smoothstep(.55,.92,m)*smoothstep(.35,.7,n)*.8; // фиолетовые облака
  c+=vec3(.3,.13,.05)*pow(smoothstep(.62,.95,n*m*1.55),2.)*.45;       // тёплые прожилки
  for(int l=0;l<3;l++){
    float s=90.+float(l)*85.; vec3 q=d*s, id=floor(q), f=fract(q)-.5;
    float h=hash(id+float(l)*17.);
    if(h>.982){
      vec3 o=(vec3(hash(id+1.3),hash(id+2.7),hash(id+4.1))-.5)*.55;
      float b=(h-.982)/.018, r=length(f-o);
      vec3 sc=mix(vec3(.62,.75,1.),vec3(1.,.83,.62),hash(id+8.));
      c+=sc*b*b*(smoothstep(.13,0.,r)*2.4+smoothstep(.35,0.,r)*.12);
    }
  }
  return c;
}
#endif
// аккреционный диск в точке пересечения плоскости y = 0
vec4 disk(vec3 p,vec3 rd){
  float r=length(p.xz), rin=2.6, rout=12.;
  if(r<rin-.05||r>rout) return vec4(0.);
  float w=uSpin*pow(r,-1.5);                         // кеплерово вращение: внутри быстрее
  float a=-uTime*w, ca=cos(a), sa=sin(a);
  vec2 q=vec2(ca*p.x-sa*p.z,sa*p.x+ca*p.z);
  float n=fbm(vec3(q*.85,r*1.9));
  float fine=fbm(vec3(q*3.2,r*6.));                  // мелкие волокна газа
  float bands=.78+.22*sin(r*5.3+n*6.)*(.6+.4*fine);
  float edge=smoothstep(rin-.05,rin+.5,r)*smoothstep(rout,rout-4.5,r);
  float heat=pow(rin/r,1.35);
  float dens=clamp((n*1.1-.12+fine*.35)*bands,0.,1.)*edge;
  vec3 v=normalize(vec3(-p.z,0.,p.x))*sqrt(.5/r);    // скорость вещества диска
  float dop=1.+1.4*dot(v,-rd);                       // лёгкое доплеровское усиление
  vec3 col=mix(vec3(1.,.32,.06),vec3(1.,.78,.48),clamp(heat*1.2,0.,1.));
  col=mix(col,vec3(1.,.96,.88),smoothstep(.75,1.,heat));
  col*=(.35+2.6*heat)*pow(clamp(dop,.4,1.8),2.6)*(1.+uHover*HOVER_DISK+uPull*.9);
  return vec4(col*dens*1.6,clamp(dens*1.3,0.,.96));
}
void main(){
  vec2 uv=(gl_FragCoord.xy-uC)/uPpu+vec2(0.,uOff);  // uOff: падение в верхнюю, открытую часть тени
  float inc=.13, D=24.;                             // наклон камеры к плоскости диска, расстояние
  vec3 cam=vec3(0.,D*sin(inc),D*cos(inc));
  vec3 f=normalize(-cam), rt=vec3(1.,0.,0.), up=cross(rt,f);
  vec3 vel=normalize(f*D+rt*uv.x+up*uv.y), pos=cam, col=vec3(0.);
  float A=0., glow=0.;
  vec3 hv=cross(pos,vel); float h2=dot(hv,hv);
  bool hole=false;
  for(int i=0;i<360;i++){
    if(float(i)>=uSteps) break;
    float r=length(pos), dt=clamp(.075*r,.025,2.2);
    vel+=-1.5*h2*pos/(r*r*r*r*r)*dt;
    vec3 np=pos+vel*dt;
    if(pos.y*np.y<0.){
      vec4 d=disk(pos+(np-pos)*(pos.y/(pos.y-np.y)),normalize(vel));
      col+=(1.-A)*d.rgb; A+=(1.-A)*d.a;
    }
    glow+=exp(-pow((r-1.55)*2.6,2.))*dt;            // свечение у фотонной сферы
    pos=np;
    if(r<1.){hole=true;break;}
    if(A>.985) break;
    if(r>45.&&dot(pos,vel)>0.) break;
  }
#ifndef MINI
  if(!hole) col+=(1.-A)*sky(normalize(vel));
#endif
  col+=vec3(1.,.62,.3)*glow*.035*(1.+uHover*HOVER_GLOW);
  col=1.-exp(-col*1.25);                            // мягкая тональная компрессия
  col=pow(col,vec3(.92));
#ifdef MINI
  // прозрачный фон: тень — непрозрачно-чёрная, диск и свечение — по своей яркости
  float a=hole?1.:max(A,max(col.r,max(col.g,col.b)));
  gl_FragColor=vec4(col,clamp(a,0.,1.));
#else
  float vg=1.-.35*pow(length((gl_FragCoord.xy-uRes*.5)/uRes.y),2.);
  gl_FragColor=vec4(col*vg*(1.-smoothstep(.82,1.,uPull)),1.);
#endif
}`;
const NAMES=['uRes','uC','uTime','uPpu','uPull','uSpin','uHover','uSteps','uOff'];

function create(canvas,opt={}){
  const mini=!!opt.mini;
  let gl=null;
  try{ gl=canvas.getContext('webgl',mini?{failIfMajorPerformanceCaveat:true,premultipliedAlpha:true,alpha:true,antialias:false}:{failIfMajorPerformanceCaveat:true,antialias:false,alpha:false}) }catch{ gl=null }
  if(!gl) return null;
  const sh=(t,s)=>{ const o=gl.createShader(t); gl.shaderSource(o,s); gl.compileShader(o); if(!gl.getShaderParameter(o,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o };
  try{
    const pr=gl.createProgram();
    gl.attachShader(pr,sh(gl.VERTEX_SHADER,VS));
    gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,(mini?'#define MINI\n':'')+FS));
    gl.linkProgram(pr);
    if(!gl.getProgramParameter(pr,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);  // один треугольник на весь экран
    const loc=gl.getAttribLocation(pr,'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
    const U={}; NAMES.forEach(n=>U[n]=gl.getUniformLocation(pr,n));
    return {
      gl, U,
      // u: {cx, cy (снизу, в пикселях канваса), time, ppu, pull, spin, hover, steps, off}
      draw(u){
        const w=canvas.width, h=canvas.height;
        gl.viewport(0,0,w,h);
        if(mini){ gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT) }
        gl.uniform2f(U.uRes,w,h); gl.uniform2f(U.uC,u.cx??w/2,u.cy??h/2);
        gl.uniform1f(U.uTime,u.time||0); gl.uniform1f(U.uPpu,u.ppu);
        gl.uniform1f(U.uPull,u.pull||0); gl.uniform1f(U.uSpin,u.spin??1); gl.uniform1f(U.uHover,u.hover||0);
        gl.uniform1f(U.uSteps,u.steps||(mini?260:340)); gl.uniform1f(U.uOff,u.off||0);
        gl.drawArrays(gl.TRIANGLES,0,3);
      },
    };
  }catch(e){ console.warn('black hole: WebGL unavailable —',e.message); return null }
}
window.BH={create};
})();
