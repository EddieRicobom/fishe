import * as T from 'three';
import { waveShader } from './waves';
import coastUrl from './shore.png';
import { vec } from './shapes';

const noise = `
float hash(vec2 p){
 vec3 p3=fract(vec3(p.xyx)*.1031);
 p3+=dot(p3,p3.yzx+33.33);
 return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float fbm(vec2 p){
 return .55*noise(p)+.27*noise(p*2.15)+.13*noise(p*4.3)+.05*noise(p*9.);
}
`;
const sky = `
uniform float time,day,rain,under;
uniform sampler2D coastline;
uniform vec2 projection;
varying vec3 wp;
uniform vec3 sun;
uniform float dusk;
vec3 atmosphere(vec3 v){
 vec2 uv=vec2(.5+atan(v.x,-v.z)*projection.x+projection.y, .105+2.57*v.y);
 uv.y=min(.992,uv.y);
 vec3 sky=texture2D(coastline,uv).rgb;
 vec3 warmth=mix(vec3(1.35,.63,.34),vec3(.93,.71,.81),smoothstep(0.,.36,v.y));
 sky*=mix(vec3(1.),warmth,dusk);
 sky+=dusk*vec3(.35,.108,.018)*exp(-abs(v.y)*11.);
 vec3 cloud=vec3(.22,.31,.40)*(1.-.54*v.y);
 float l=dot(sky,vec3(.21,.72,.07));
 vec3 storm=mix(sky*vec3(.33,.44,.55)+vec3(.012,.023,.039),mix(l*vec3(.41,.53,.61),cloud,smoothstep(.13,.54,l)),.61);
 sky=mix(sky*1.15,storm,rain*.91);
 vec3 midnight=sky*vec3(.032,.071,.144);
 float stars=step(.9982,hash(floor(uv*1352.)))*smoothstep(.52,.8,uv.y);
 midnight+=.62*stars*(1.-rain);
 float beam=distance(uv,vec2(.259,.701));
 float village=step(.952,hash(floor(uv*vec2(340.,220.))))*(1.-smoothstep(0.,.038,abs(uv.y-.233)))*(1.-smoothstep(.26,.32,uv.x));
 midnight+=vec3(1.,.58,.18)*village*smoothstep(.21,.74,l);
 midnight+=vec3(1.,.77,.41)*pow(.004/max(.001,beam),2.)*(.65+.6*cos(time*2.4));
 float s=length(v-sun);
 float moonCore=1.-smoothstep(.016,.0178,s);
 float lunarHalo=.00058/(.002+s*s);
 float craters=.73+.36*noise(v.xy*297.);
 midnight+=vec3(.67,.81,1.)*(moonCore*craters*2.6+lunarHalo)*(1.-rain*.98);
 sky+=vec3(1.,.73,.42)*(.009/(.004+s*s)+9.*(1.-smoothstep(.012,.014,s)))*(1.-rain);
 return mix(midnight,sky,day);
}
`;
const ocean = `
uniform sampler2D reflection;
uniform mat4 mirrorVP;
uniform float splash,hullY;
uniform vec3 bob;
varying vec2 slope;
vec2 ripples(vec2 p,float dist){
 float attenuation=1.-smoothstep(9.,48.,dist);
 float footprint=max(length(dFdx(p)),length(dFdy(p)));
 float breeze=noise(p*.32-vec2(.084,.14)*time);
 vec2 drift=p+vec2(.13,.05)*sin(p.y*.65+p.x*.24-time*.45);
 vec2 facet=vec2(0.);
 float k=7.3,amp=.047;
 vec2 dir=vec2(.76,.65);
 for(int j=0;j<9;j++){
   float a=dot(dir,drift)*k-time*sqrt(9.81*k);
   float resolved=1.-smoothstep(.65,2.75,footprint*k);
   float steep=cos(a)*(.86+.36*sin(a));
   facet+=dir*steep*amp*resolved;
   drift+=dir*(.15/k)*sin(a);
   k*=1.487;
   amp*=.873;
   dir=mat2(.447,.894,-.894,.447)*dir;
 }
 return facet*(.54+.5*attenuation)*(.57+.74*breeze+rain*.67);
}
void main(){
 vec2 p=wp.xz;
 vec3 eye=normalize(cameraPosition-wp);
 float d=distance(cameraPosition,wp);
 vec2 small=ripples(p,d);
 if(rain>.5 && d<21.){
    vec2 cell=p*2.7;
    vec2 center=floor(cell);
    float offset=hash(center);
    vec2 local=fract(cell)-vec2(.23+.54*offset,.23+.54*hash(center+1.));
    float phase=fract(time*1.73+offset*91.);
    float r=length(local);
    float ripple=sin(52.*r-phase*19.)*(1.-smoothstep(.05,.29,r))*(1.-phase);
    small+=ripple*local/(r+.01)*.095*(1.-smoothstep(12.,21.,d));
 }
 vec2 delta=p-bob.xz;
 float ring=length(delta);
 float wavelet=sin(ring*23.-time*8.7+.6*small.x)*exp(-ring*3.)*splash*(.71+.29*cos(time*2.7));
 vec2 grad=slope+small+delta/(.01+ring)*wavelet*.32;
 vec3 n=normalize(vec3(-grad.x,1.,-grad.y));
 if(under>.5){
   float light=clamp(dot(n,normalize(vec3(.14,.94,.31)))-.7,0.,.3)*3.3;
   vec3 refr=refract(-eye,-n,1.333);
   vec3 surface=mix(vec3(.004,.035,.098),vec3(.055,.43,.51),light*.72+.09);
   surface+=vec3(.014,.09,.087)*smoothstep(.09,.28,grad.y-grad.x);
   float transmission=smoothstep(.58,.72,dot(-eye,n));
   surface=mix(surface,vec3(.27,.77,.92)*(1.+2.3*pow(max(0.,dot(refr,sun)),8.)),transmission);
   vec3 u=surface*(.08+day*.8)*(1.-rain*.53);
   gl_FragColor=vec4(mix(u,waterFog,1.-exp(-d*d*.0016)),1.);
   return;
 }
 vec3 ray=reflect(-eye,n);
 float facing=clamp(dot(n,eye),0.,1.);
 float fresnel=.024+.976*pow(1.-facing,5.);
 vec4 proj=mirrorVP*vec4(wp,1.);
 vec2 uv=.5+.5*proj.xy/proj.w;
 uv+=(slope+small*.79)*vec2(.106,.217)*smoothstep(0.,4.,d);
 uv=clamp(uv,.002,.998);
 vec3 reflectionColor=texture2D(reflection,clamp(uv,.002,.998)).rgb;
 float deep=smoothstep(3.,17.,d);
 float lobe=clamp(.41+wp.y*.97-grad.y*.68,.0,1.);
 vec3 sea=mix(vec3(.002,.215,.222),vec3(.0018,.061,.125),deep);
 sea*=.53+.91*lobe;
 sea+=vec3(.002,.058,.053)*smoothstep(.41,.69,noise(p*.32+time*.055))*(1.-deep);
 sea+=vec3(.0,.095,.069)*smoothstep(.05,.26,wp.y);
 sea*=mix(vec3(.09,.2,.36),vec3(1.),day)*(1.-.48*rain);
 vec3 color=mix(sea,reflectionColor,.08+.77*fresnel);
 float hull=length((p+vec2(.28,0))*vec2(.302,.88));
 float shadow=length((p+vec2(1.36,-.61))*vec2(.239,.53));
 color*=.27+.73*smoothstep(.55,1.25,shadow+small.x*.39);
 float crest=fbm(p*vec2(4.8,6.7)+small*1.1+slope*1.31-vec2(.13,.3)*time);
 float breaking=smoothstep(.012,.22,wp.y-hullY);
 float wake=exp(-abs(hull-1.-.14*small.x)*8.)*smoothstep(.38,.7,crest)*(.33+.83*breaking);
 float whitecaps=smoothstep(.805,.99,crest+wp.y*.108+rain*.044);
 color+=vec3(.69,.87,.89)*(wake+.76*whitecaps+abs(wavelet)*.28)*(.06+day);
 float spec=max(0.,dot(ray,sun));
 color+=mix(vec3(1.,.86,.62),vec3(1.,.48,.16),dusk)*(pow(spec,94.)*.28+pow(spec,887.)*8.5)*(1.-rain*.91)*(.12+.88*day);
 if(d>32.){
  vec3 shoreWater=atmosphere(-eye);
  color=mix(color,shoreWater,smoothstep(32.,116.,d));
 }
 gl_FragColor=vec4(color,1.);
}
`;
function oceanGrid() {
  // More triangles close to the camera, fewer samples on the horizon.
  const plane = new T.PlaneGeometry(2, 2, 298, 298).rotateX(-Math.PI / 2);
  const pos = plane.attributes.position;
  const grid = (v: number) => v * (13 + 122 * v * v);
  for (let i = 0; i < pos.count; i++) pos.setXYZ(i, grid(pos.getX(i)), 0, grid(pos.getZ(i)));
  return plane;
}
function coastalTexture() {
  const tex = new T.TextureLoader().load(coastUrl);
  tex.wrapS = T.MirroredRepeatWrapping;
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}
export class Ocean {
  shore = coastalTexture();
  skyLight = (() => {
    const sky = this.shore;
    sky.mapping = T.EquirectangularReflectionMapping;
    return sky;
  })();
  private mirror = new T.PerspectiveCamera();
  private buffer = new T.WebGLRenderTarget(640, 360);
  resize(level: number, aspect: number) {
    const width = [400, 768, 1120][level];
    this.buffer.setSize(width, Math.round(width / aspect));
  }
  reflect(renderer: T.WebGLRenderer, scene: T.Scene, camera: T.PerspectiveCamera) {
    const cam = this.mirror.copy(camera);
    cam.position.y *= -1;
    const dir = camera.getWorldDirection(vec());
    dir.y *= -1;
    cam.up.set(0, -1, 0);
    cam.lookAt(dir.add(cam.position));
    cam.updateMatrixWorld();
    this.uniforms.mirrorVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    this.sea.visible = false;
    renderer.setRenderTarget(this.buffer);
    renderer.render(scene, cam);
    this.sea.visible = true;
  }
  dispose() {
    this.buffer.dispose();
    this.shore.dispose();
  }
  uniforms = {
    sun: { value: vec(0.39, 0.25, -0.884) },
    dusk: { value: 0 },
    hullY: { value: 0 },
    coastline: { value: this.shore },
    projection: { value: new T.Vector2(0.615, 0.025) },
    splash: { value: 0 },
    bob: { value: vec() },
    reflection: { value: this.buffer.texture },
    mirrorVP: { value: new T.Matrix4() },
    time: { value: 0 },
    day: { value: 1 },
    rain: { value: 0 },
    under: { value: 0 },
    waterFog: { value: new T.Color() },
  };
  sky = new T.Mesh(
    new T.SphereGeometry(155, 32, 18),
    new T.ShaderMaterial({
      uniforms: this.uniforms,
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 wp;void main(){wp=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}`,
      fragmentShader:
        noise +
        sky +
        `void main(){gl_FragColor=vec4(atmosphere(normalize(wp-cameraPosition)),1.);}`,
    }),
  );
  sea = new T.Mesh(
    oceanGrid(),
    new T.ShaderMaterial({
      uniforms: this.uniforms,
      side: T.DoubleSide,
      vertexShader:
        `uniform float time,rain;varying vec3 wp;varying vec2 slope;` +
        waveShader +
        `
  void main(){wp=position;displace(wp,slope);gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}`,
      fragmentShader: noise + sky + 'uniform vec3 waterFog;' + ocean,
    }),
  );
}

// Reconstruct world-space paths through the water from the depth buffer.
const post = `
uniform sampler2D frame,depthMap;
uniform vec2 texel;
uniform mat4 invProj,cam;
uniform float time,under,damage,flash,light,dive,quality;
varying vec2 vUv;
void main(){
 vec2 uv=vUv;
 vec3 col=texture2D(frame,uv).rgb;
 // Subpixel edge smoothing on rigging, masts and specular crests.
 vec3 left=texture2D(frame,uv-vec2(texel.x,0.)).rgb;
 vec3 right=texture2D(frame,uv+vec2(texel.x,0.)).rgb;
 vec3 top=texture2D(frame,uv+vec2(0.,texel.y)).rgb;
 vec3 bottom=texture2D(frame,uv-vec2(0.,texel.y)).rgb;
 vec3 avg=(left+right+top+bottom)*.25;
 vec3 luma=vec3(.2126,.7152,.0722);
 float edge=abs(dot(avg-col,luma));
 col=mix(col,avg,.31*smoothstep(.032,.23,edge));
 vec3 bloom=vec3(0.);
 for(int i=0;i<12;i++){
   if(float(i)>=quality)break;
   float a=float(i)*2.4;
   vec3 c=texture2D(frame,uv+vec2(cos(a),sin(a))*texel*(2.+.86*float(i))).rgb;
   bloom+=max(c-.93,0.)/quality;
 }
 col+=bloom*.38;
 if(under>.5){
   float z=texture2D(depthMap,uv).r;
   vec4 p=invProj*vec4(uv*2.-1.,z*2.-1.,1.);
   vec3 end=(cam*vec4(p.xyz/p.w,1.)).xyz;
   vec3 origin=cam[3].xyz, ray=end-origin;
   float len=length(ray);
   ray/=len;
   float shafts=0.;
   float steps=quality+2.;
   float t=time*.11;
   for(int i=0;i<14;i++){
     if(float(i)>=steps)break;
     vec3 at=origin+ray*((float(i)+.5)/steps*min(len,24.));
     vec2 q=at.xz-at.y*vec2(.35,-.25);
     float aperture=noise(q*.46+t)*.74+noise(q*1.63-t)*.26;
     shafts+=(smoothstep(.48,.83,aperture)+.86*smoothstep(.68,.85,aperture))/steps;
   }
   vec2 q=(end.xz-end.y*vec2(.35,-.25))*1.55;
   vec2 warp=vec2(noise(q*.88+t),noise(q*.97-t));
   vec2 lens=q+warp*1.4;
   float lines=abs(noise(lens+t)+noise(lens*1.28-t)-1.);
   float caustic=1.-smoothstep(.004,.09+min(.16,fwidth(lines)),lines);
   vec3 transmission=exp(-vec3(.056,.019,.009)*min(len,22.));
   col*=mix(vec3(1.),transmission,.74);
   float below=1.-smoothstep(-.84,-.18,end.y);
   col*=.9+below*light*caustic*exp(-len*.089)*1.46;
   float scatter=1.-exp(-min(len,32.)*.076);
   float forwardSun=pow(max(0.,dot(ray,normalize(vec3(.35,1.,-.25)))),6.);
   col+=light*scatter*(vec3(.062,.201,.217)*shafts*(.93+forwardSun)+vec3(.018,.143,.155)*max(0.,ray.y+.22));
   col+=light*vec3(.23,.5,.46)*forwardSun;
 }
 // Screen-space contact shadows using a depth-scaled spiral.
 if(quality>3.){
   float z=texture2D(depthMap,uv).r;
   float dist=.055/(1.000305-z);
   float ao=0.;
   for(int i=0;i<10;i++){
     float a=float(i)*2.4;
     vec2 off=texel*vec2(cos(a),sin(a))*(2.+1.5*float(i));
     float adj=.055/(1.000305-texture2D(depthMap,uv+off).r);
     float delta=(dist-adj)/max(.1,dist);
     ao+=smoothstep(.004,.036,delta)*(1.-smoothstep(.047,.19,delta));
   }
   col*=1.-.055*ao;
 }
 float radius=dot(uv-.5,uv-.5);
 col*=1.-.68*radius;
 col+=damage*radius*vec3(1.6,.025,.015)+flash*vec3(.05,.22,.19);
 col=mix(col,vec3(.03,.55,.62),dive);
 gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}
`;
export class Look {
  target = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    depthTexture: new T.DepthTexture(1, 1),
    minFilter: T.LinearFilter,
  });
  uniforms = {
    frame: { value: this.target.texture },
    depthMap: { value: this.target.depthTexture! },
    texel: { value: new T.Vector2() },
    invProj: { value: new T.Matrix4() },
    cam: { value: new T.Matrix4() },
    time: { value: 0 },
    under: { value: 0 },
    light: { value: 1 },
    damage: { value: 0 },
    flash: { value: 0 },
    dive: { value: 0 },
    quality: { value: 8 },
  };
  scene = new T.Scene();
  camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  constructor(private renderer: T.WebGLRenderer) {
    if (!renderer.extensions.has('EXT_color_buffer_float'))
      this.target.texture.type = T.UnsignedByteType;
    const plane = new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        uniforms: this.uniforms,
        depthTest: false,
        depthWrite: false,
        vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
        fragmentShader: noise + post,
      }),
    );
    plane.position.copy(vec());
    this.scene.add(plane);
  }
  resize(w: number, h: number) {
    this.target.setSize(w, h);
    this.uniforms.texel.value.set(1 / w, 1 / h);
  }
  draw(world: T.Scene, camera: T.PerspectiveCamera) {
    this.renderer.setRenderTarget(this.target);
    this.renderer.render(world, camera);
    this.renderer.setRenderTarget(null);
    this.uniforms.cam.value.copy(camera.matrixWorld);
    this.uniforms.invProj.value.copy(camera.projectionMatrixInverse);
    this.renderer.render(this.scene, this.camera);
  }
}
