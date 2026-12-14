import * as T from 'three';
import textureUrl from './reef.png';
import type { XYZ, Part } from './shapes';

export function stone(p: Part, color: number, center: XYZ, size: XYZ, angle: number, detail = 1) {
  const shape = new T.IcosahedronGeometry(1, detail);
  const pos = shape.attributes.position;
  // Erode each boulder before scaling. Noise is continuous across duplicated face vertices.
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i);
    const h =
      1 +
      0.12 * Math.sin(x * 4 + angle) * Math.cos(y * 4.1 - z * 5.13) +
      0.063 * Math.cos(y * 9.1 + angle * 0.49) * Math.sin(z * 11 + x * 7.5);
    pos.setXYZ(i, x * h, y * (0.94 * h + 0.055), z * h);
  }
  shape.computeVertexNormals();
  for (let i = 0; i < pos.count; i++) {
    const normal = shape.attributes.normal;
    const n = new T.Vector3()
      .fromBufferAttribute(normal, i)
      .lerp(new T.Vector3().fromBufferAttribute(pos, i), 0.75)
      .normalize();
    normal.setXYZ(i, n.x, n.y, n.z);
  }
  p.put(shape.scale(...size), color, center, [0.05, angle, 0.045]);
}

export function reefMap(url = textureUrl) {
  const tex = new T.TextureLoader().load(url);
  tex.colorSpace = T.SRGBColorSpace;
  tex.wrapS = tex.wrapT = T.MirroredRepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

// Triplanar projection avoids seams on stacked rocks, coral fingers and overhangs.
export function marineSurface(tex: T.Texture, colonies: T.Texture, flora = false, deep = false) {
  const material = new T.MeshStandardMaterial({
    roughness: 0.91,
    vertexColors: true,
    side: flora ? T.DoubleSide : T.FrontSide,
  });
  material.customProgramCacheKey = () => `reef-${flora}-${deep}`;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.colonies = { value: colonies };
    shader.uniforms.reefMap = { value: tex };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `
    #include <common>
    varying vec3 reefPos;
    varying vec3 reefNorm;`,
      )
      .replace(
        '#include <begin_vertex>',
        `
    #include <begin_vertex>
    reefPos=(modelMatrix*vec4(position,1.)).xyz;
    reefNorm=normalize(mat3(modelMatrix)*normal);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `
    #include <common>
    uniform sampler2D reefMap, colonies;
    varying vec3 reefPos;
    varying vec3 reefNorm;`,
      )
      .replace(
        '#include <color_fragment>',
        `
    #include <color_fragment>
    vec3 w=pow(abs(reefNorm),vec3(4.));
    w/=max(.0001,w.x+w.y+w.z);
    vec3 p=reefPos*${flora ? '1.41' : '.53'};
    vec3 grain=texture2D(reefMap,p.xy).rgb*w.z+texture2D(reefMap,p.xz).rgb*w.y+texture2D(reefMap,p.zy).rgb*w.x;
    // Broad patches follow slope and depth, with fine relief from the living surface.
    vec3 c=reefPos*.32;
    float cover=smoothstep(-.5,.52,sin(c.x*3.+sin(c.y*4.))+cos(c.z*4.8-c.y*2.)+reefNorm.y*.8);
    cover*=smoothstep(-22.,-9.,reefPos.y)*smoothstep(-.43,.24,reefNorm.y);
    vec3 polyps=vec3(0.);
    if(reefPos.y > -22.) polyps=texture2D(colonies,c.xy).rgb*w.z+texture2D(colonies,c.xz).rgb*w.y+texture2D(colonies,c.zy).rgb*w.x;
    float relief=dot(grain,vec3(.28,.64,.08));
    vec3 base=diffuseColor.rgb;
    float algae=smoothstep(-.05,.93,reefNorm.y);
    float coral=step(.19,base.r)+step(.49,base.b);
    vec3 mineral=mix(vec3(.51,.58,.6),vec3(.64,.81,.55),algae);
    vec3 limestone=grain*mineral*1.02+base*.17;
    diffuseColor.rgb=mix(limestone,base*(.24+relief*2.76),min(1.,coral+${flora ? '.74' : '.0'}));
    float living=cover*(1.-min(1.,coral))*${flora ? '.6' : '.91'};
    diffuseColor.rgb=mix(diffuseColor.rgb,polyps*vec3(1.32,1.06,.96),living);
    relief=mix(relief,dot(polyps,vec3(.36,.54,.1)),living);
    diffuseColor.rgb*=mix(.43,1.03,smoothstep(-.62,.3,reefNorm.y));`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `
    #include <normal_fragment_maps>
    vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);
    vec3 u=cross(sy,normal),v=cross(normal,sx);
    float det=dot(sx,u);
    vec3 g=sign(det)*(dFdx(relief)*u+dFdy(relief)*v);
    normal=normalize(normal-.023*g/max(1.e-7,abs(det)));`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `
     #include <emissivemap_fragment>
     totalEmissiveRadiance+=base*step(.47,base.b)*(.16+relief)*${deep ? '1.7' : '.36'};`,
      );
  };
  return material;
}
