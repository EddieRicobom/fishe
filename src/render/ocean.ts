import * as T from "three";
import { vec } from "./shapes";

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
varying vec3 wp;
const vec3 sun=vec3(.46,.32,-.83);
vec3 atmosphere(vec3 v){
 float h=max(.0,v.y);
 vec3 clear=mix(vec3(1.1,.85,.56),vec3(.048,.4,.92),smoothstep(.0,.43,h));
 vec3 base=mix(vec3(.016,.037,.112)*(1.5-h),clear,day);
 vec2 at=v.xz/(h+.055);
 float clouds=smoothstep(.46,.71,fbm(at*1.65+vec2(time*.022,0.)));
 base=mix(base,vec3(1.35,1.14,.93)*(.08+day),clouds*smoothstep(.0,.14,h));
 float dist=length(v-sun);
 base+=vec3(1.,.8,.5)*(.022/(.01+dist*dist)+5.*(1.-smoothstep(.029,.032,dist)));
 base+=step(.9985,hash(floor(at*118.)))*(1.-day);
 return mix(base,mix(vec3(.1,.2,.27),vec3(.39,.5,.53),clouds)*(.2+day),rain*.88);
}
`;
const waves = `
float swell(vec2 p){
 return (.085*sin(p.x*.83+p.y*.91+time*1.54)+.061*cos(1.34*p.y-time*1.2)+.047*sin(p.x*2.09-p.y*.72+time*2.57))*(1.+rain*.52);
}
`;
const ocean = `
float heightAt(vec2 p){
 return swell(p)+.079*noise(p*4.5+time*.43)+.033*noise(p*11.-time*.77);
}
void main(){
 vec2 p=wp.xz;
 float h=heightAt(p);
 vec3 n=normalize(vec3(h-heightAt(p+vec2(.035,0)),.052,h-heightAt(p+vec2(0,.035))));
 vec3 eye=normalize(cameraPosition-wp);
 float d=distance(cameraPosition,wp);
 float f=pow(1.-max(0.,dot(eye,n)),3.);
 vec3 r=reflect(-eye,n);
 float glitter=pow(max(0.,dot(r,sun)),108.);
 float streak=fbm(vec2(p.x*1.2,p.y*4.)+time*.32);
 float froth=smoothstep(.68,.775,streak+.27*h);
 float wake=1.-smoothstep(.04,.54,abs(length((p+vec2(.1,0))*vec2(.33,.91))-1.));
 vec3 sea=mix(vec3(.008,.14,.24),vec3(.018,.61,.55),clamp(.31+h*1.3+.32*streak+.18*n.y,0.,1.));
 vec3 color=mix(sea,vec3(.65,.91,1.)*(.48+.52*n.y),f*.84);
 color+=vec3(.69,.89,.83)*(froth*.8+wake*smoothstep(.42,.76,streak));
 color*=mix(vec3(.14,.21,.29),vec3(1.),day)*(1.-rain*.53);
 color+=vec3(3.,2.1,1.3)*glitter*(1.-rain*.9);
 color=mix(color,atmosphere(vec3(0.,0.,-1.)),smoothstep(29.,118.,d)*.94);
 if(under>.5){
    float light=clamp(.28+.8*n.y+.32*streak-dot(eye,vec3(.2,.7,0.)),0.,2.);
    color=mix(vec3(.005,.17,.26),vec3(.15,.93,.98),max(0.,light-1.1))*(.25+day*.8);
    color=mix(color,waterFog,1.-exp(-d*d*.0022));
 }
 gl_FragColor=vec4(color,1.);
}
`;
export class Ocean {
  uniforms = {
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
    new T.PlaneGeometry(270, 270, 240, 240).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      uniforms: this.uniforms,
      side: T.DoubleSide,
      vertexShader:
        `uniform float time,rain;varying vec3 wp;` +
        waves +
        `
  void main(){wp=position;wp.y=swell(wp.xz);gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}`,
      fragmentShader: noise + sky + waves + "uniform vec3 waterFog;" + ocean,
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
     vec2 q=at.xz+at.y*vec2(-.47,.19);
     shafts+=smoothstep(.46,.84,noise(q*.65+t)*.72+noise(q*1.43-t)*.28)/steps;
   }
   vec2 q=end.xz+end.y*.43;
   float caustic=1.-smoothstep(.006,.082,abs(noise(q*1.6+t)+noise(q*1.94-t)-1.));
   col+=light*(vec3(.055,.28,.28)*shafts*min(1.,len/14.) + vec3(.09,.16,.14)*caustic*exp(-len*.108));
   col+=vec3(.02,.1,.14)*light*max(0.,ray.y+.15);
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
    if (!renderer.extensions.has("EXT_color_buffer_float"))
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
