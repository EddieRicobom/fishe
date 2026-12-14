import * as THREE from 'three';
import type { FishPattern, FishVisual } from '../data/species';

const clock = { value: 0 };
const swimMotion = { value: 1 };
const shapeIndex = {
  fusiform: 0,
  ribbon: 1,
  ray: 2,
  shark: 3,
  flat: 4,
  deep: 5,
  eel: 6,
  angler: 7,
} satisfies Record<FishVisual['shape'], number>;
const patterns: FishPattern[] = [
  'silver',
  'bands',
  'spots',
  'marble',
  'stripe',
  'rings',
  'lights',
  'scales',
];
export type FishMaterialRole = 'body' | 'fin' | 'iris' | 'pupil' | 'glint' | 'luminous' | 'detail';

export function updateFishTime(t: number, reducedMotion = false): void {
  clock.value = t;
  swimMotion.value = reducedMotion ? 0 : 1;
}

export function fishMaterial(
  visual: FishVisual,
  role: FishMaterialRole,
): THREE.MeshStandardMaterial {
  const accent = new THREE.Color(visual.colors[3]);
  const color =
    role === 'iris'
      ? new THREE.Color('#e4bc78').lerp(accent, 0.33)
      : role === 'pupil'
        ? new THREE.Color('#0e1525')
        : role === 'luminous'
          ? accent
          : new THREE.Color(role === 'glint' ? '#dfefff' : '#ffffff');
  const skin = role === 'body' || role === 'fin' || role === 'detail';
  const reflective = visual.pattern === 'silver';
  const material = new THREE.MeshStandardMaterial({
    color,
    roughness:
      role === 'pupil' || role === 'iris'
        ? 0.19
        : role === 'body'
          ? reflective
            ? 0.31
            : 0.43
          : role === 'fin'
            ? 0.51
            : 0.61,
    metalness: role === 'body' ? (reflective ? 0.18 : 0.08) : 0.02,
    side: role === 'fin' ? THREE.DoubleSide : THREE.FrontSide,
    emissive: role === 'luminous' ? accent : role === 'glint' ? '#becce8' : '#000000',
    emissiveIntensity: role === 'luminous' ? 0.75 : role === 'glint' ? 0.24 : 0,
  });
  material.customProgramCacheKey = () => role;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.fishTime = clock;
    shader.uniforms.swimMotion = swimMotion;
    shader.uniforms.fishSwim = { value: new THREE.Vector2(...visual.swim) };
    shader.uniforms.fishShape = { value: shapeIndex[visual.shape] };
    shader.uniforms.fishWidth = { value: visual.width };
    if (skin) {
      shader.uniforms.dorsalColor = {
        value: new THREE.Color(visual.colors[0]),
      };
      shader.uniforms.flankColor = { value: new THREE.Color(visual.colors[1]) };
      shader.uniforms.bellyColor = { value: new THREE.Color(visual.colors[2]) };
      shader.uniforms.markColor = { value: accent };
      shader.uniforms.fishGlow = { value: visual.glow ?? 0 };
      shader.uniforms.bodyHeight = { value: visual.height };
      shader.uniforms.fishPattern = { value: patterns.indexOf(visual.pattern) };
    }
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float fishTime;
        uniform float swimMotion;
        uniform vec2 fishSwim;
        uniform int fishShape;
        uniform float fishWidth;
        ${skin ? 'varying vec3 fishWorld;' : ''}
        varying vec3 fishLocal;
        varying vec2 finUv;
        ${role === 'fin' ? 'attribute float finFlex;' : ''}
        vec3 swimming(vec3 point, out vec3 axisX, out vec3 axisZ) {
          float rootPhase = dot(modelMatrix[3].xyz, vec3(0.145, 0.052, 0.101));
          #ifdef USE_INSTANCING
            rootPhase += float(gl_InstanceID) * 0.53;
          #endif
          float phase = fishTime * fishSwim.y + rootPhase;
          axisX = vec3(1.0, 0.0, 0.0);
          axisZ = vec3(0.0, 0.0, 1.0);
          if (swimMotion < 0.5) return point;
          if (fishShape == ${shapeIndex.ray}) {
            float span = abs(point.z);
            float wingPhase = phase + point.x * 6.4 + span * 5.0;
            float radius = max(0.0, span - 0.06) / fishWidth;
            float amplitude = radius * radius * fishSwim.x * 2.15;
            point.y += sin(wingPhase) * amplitude;
            axisX.y = cos(wingPhase) * 6.4 * amplitude;
            axisZ.y = sign(point.z) * (cos(wingPhase) * 5.0 * amplitude +
              sin(wingPhase) * 4.3 * fishSwim.x * radius / fishWidth);
            float tail = max(0.0, -point.x - 0.27);
            float tailPhase = phase + point.x * 8.0;
            point.z += tail * tail * 0.29 * sin(tailPhase);
            axisX.z = tail * 0.29 * (tail * 8.0 * cos(tailPhase) - 2.0 * sin(tailPhase));
          } else {
            bool ribbon = fishShape == ${shapeIndex.ribbon};
            bool eel = fishShape == ${shapeIndex.eel};
            bool shark = fishShape == ${shapeIndex.shark};
            bool flatFish = fishShape == ${shapeIndex.flat};
            bool angler = fishShape == ${shapeIndex.angler};
            float start = eel ? 0.29 : ribbon ? 0.23 : shark ? 0.10 : 0.17;
            if (fishShape == ${shapeIndex.deep} || angler) start = 0.05;
            float aft = max(0.0, start - point.x);
            float exponent = eel || ribbon ? 1.5 : 2.0;
            float slope = eel ? 12.0 : ribbon ? 15.0 : shark ? 5.0 : 7.3;
            float envelope = (eel || ribbon ? sqrt(aft) : aft) * fishSwim.x
              * (flatFish ? 0.68 : angler ? 1.35 : 2.08);
            float bend = phase + point.x * slope;
            point.z += sin(bend) * envelope * aft;
            axisX.z = envelope * (cos(bend) * slope * aft - sin(bend) * exponent);
            ${
              role === 'fin'
                ? `
            float tip = uv.y * uv.y;
            float side = sign(point.z);
            float finPhase = phase * (shark ? 0.8 : 1.54) + point.x * 7.4 + side * 0.72;
            float finSpan = tip * finFlex;
            point.y += sin(finPhase) * finSpan;
            axisX.y += cos(finPhase) * 7.4 * finSpan;
            axisZ.y += side * sin(finPhase) * 2.0 * uv.y * finFlex / (fishWidth + 0.12);
            if (flatFish && finFlex == 0.0) {
              float edge = smoothstep(0.35, 0.9, abs(point.z) / fishWidth);
              float ripple = phase * 2.1 + point.x * 19.0;
              point.y += sin(ripple) * edge * tip * 0.032;
              axisX.y += cos(ripple) * edge * tip * 0.608;
            }
            float trailing = smoothstep(0.16, 0.45, -point.x);
            float flutter = tip * (ribbon || eel ? 0.035 : 0.019 * trailing);
            float flutterPhase = phase * 1.26 + point.x * 18.0 + uv.x * 4.0;
            point.z += sin(flutterPhase) * flutter;
            axisX.z += cos(flutterPhase) * 18.0 * flutter;`
                : ''
            }
          }
          return point;
        }`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        vec3 dfX, dfZ;
        vec3 swimOrigin = swimming(position, dfX, dfZ);
        objectNormal = normalize(normal.x * cross(vec3(0.0, 1.0, 0.0), dfZ)
          + normal.y * cross(dfZ, dfX) + normal.z * cross(dfX, vec3(0.0, 1.0, 0.0)));`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        transformed = swimOrigin;
        fishLocal = position;
        finUv = uv;
        ${
          skin
            ? `vec4 posedFish = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          posedFish = instanceMatrix * posedFish;
        #endif
        fishWorld = (modelMatrix * posedFish).xyz;`
            : ''
        }`,
      );
    if (!skin) return;

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float fishTime;
        uniform float swimMotion;
        uniform vec3 dorsalColor;
        uniform vec3 flankColor;
        uniform vec3 bellyColor;
        uniform vec3 markColor;
        uniform float fishGlow;
        uniform float bodyHeight;
        uniform float fishWidth;
        uniform int fishShape;
        uniform int fishPattern;
        varying vec3 fishWorld;
        varying vec3 fishLocal;
        varying vec2 finUv;
        float hatch(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }
        float cellDot(vec2 p, float radius) {
          vec2 cell = floor(p);
          vec2 offset = vec2(hatch(cell), hatch(cell + 73.1)) * 0.38 - 0.19;
          return 1.0 - smoothstep(radius - 0.06, radius + 0.04, length(fract(p) - 0.5 + offset));
        }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 p = fishLocal;
        float topness = clamp(p.y / bodyHeight, -1.0, 1.0);
        float belly = smoothstep(0.03, 0.78, -topness + 0.05 * cos(p.x * 9.0));
        float shoulder = smoothstep(0.07, 0.88, topness + 0.07 * cos(p.x * 10.0));
        vec3 skin = mix(mix(flankColor, bellyColor, belly), dorsalColor, shoulder);
        float tint = sin(p.x * 17.0 + sin(topness * 5.0)) * sin(topness * 9.0 - p.x * 8.0);
        skin = mix(skin * (0.96 + 0.065 * tint), markColor, 0.028 + 0.028 * tint);
        float mark = 0.0;
        vec2 sideUv = vec2(p.x, topness * 0.4 + abs(p.z) * 1.8);
        if (fishPattern == 0) {
          mark = 0.48 * (1.0 - smoothstep(0.05, 0.18, abs(topness + 0.15)));
        } else if (fishPattern == 1) {
          float bands = sin((p.x + 0.042 * topness * topness) * 41.0 + topness * 1.1);
          mark = 0.72 * smoothstep(0.13, 0.47, bands);
        } else if (fishPattern == 2) {
          mark = cellDot(sideUv * vec2(10.0, 8.0), 0.29) * 0.79;
        } else if (fishPattern == 3) {
          vec2 rock = vec2(p.x * 25.0, (p.y + abs(p.z)) * 22.0);
          float mottling = sin(rock.x + sin(rock.y * 1.21)) + sin(rock.y * 2.31 - rock.x * 0.74);
          mark = smoothstep(0.15, 0.43, mottling) * (1.0 - smoothstep(0.92, 1.55, mottling));
        } else if (fishPattern == 4) {
          mark = 0.9 * smoothstep(0.46, 0.84, cos(topness * 17.0 + p.x * 3.1))
            * smoothstep(-0.95, -0.36, topness) * (1.0 - smoothstep(0.15, 0.92, topness));
        } else if (fishPattern == 5) {
          mark = 0.54 * smoothstep(0.26, 0.62, sin(p.x * 49.0 + topness * 3.4));
        } else if (fishPattern == 6) {
          float points = cellDot(sideUv * vec2(14.0, 6.4), fishGlow > 1.0 ? 0.23 : 0.18);
          mark = points * (1.0 - smoothstep(0.04, 0.26, topness));
          if (fishGlow > 1.0) mark = max(mark, 0.82 * cellDot(sideUv * vec2(18.0, 8.1) + 2.1, 0.15));
        }
        ${
          role === 'body'
            ? `
        float scaleRim = 0.0;
        float scaleFace = 0.0;
        bool smoothSkin = fishShape == ${shapeIndex.ray} || fishShape == ${shapeIndex.shark} || fishShape == ${shapeIndex.eel};
        vec2 scales = vec2(p.x * 48.0, topness * 10.5 + abs(p.z) * 14.0);
        float scaleBlur = max(fwidth(scales.x), fwidth(scales.y));
        if (!smoothSkin && scaleBlur < 0.63) {
          scales.x += 0.5 * mod(floor(scales.y), 2.0) + topness * topness * 0.95;
          vec2 cell = fract(scales) - vec2(0.76, 0.5);
          float curl = length(cell * vec2(1.0, 1.22)) - 0.58;
          float detail = (1.0 - smoothstep(0.17, 0.63, scaleBlur))
            * (1.0 - smoothstep(0.18, 0.36, p.x));
          scaleRim = (1.0 - smoothstep(0.025, 0.06 + scaleBlur * 0.43, abs(curl))) * detail;
          scaleFace = (1.0 - smoothstep(-0.29, -0.07, curl)) * detail;
          skin *= 1.0 + scaleRim * (fishPattern == 7 ? 0.34 : 0.15) - 0.09 * scaleFace;
        }
        float lateral = smoothstep(0.29, 0.61, abs(p.z) / fishWidth);
        float line = abs(topness + 0.08 - 0.08 * sin(p.x * 9.0));
        skin *= 1.0 - 0.19 * (1.0 - smoothstep(0.008, 0.029 + fwidth(topness), line)) *
          lateral * smoothstep(-0.34, -0.20, p.x) * (1.0 - smoothstep(0.09, 0.21, p.x));
        if (!smoothSkin && fishShape != ${shapeIndex.flat} && fishShape != ${shapeIndex.ribbon}) {
          float gillCurve = topness + 0.12;
          float gillX = 0.141 + 0.075 * gillCurve * gillCurve - 0.009 * topness;
          float gillOffset = p.x - gillX;
          float gillSpan = smoothstep(-0.67, -0.49, topness) * (1.0 - smoothstep(0.21, 0.41, topness));
          float gillBlur = min(0.018, fwidth(p.x));
          float gillShade = 1.0 - smoothstep(0.003, 0.026 + gillBlur, abs(gillOffset));
          float gillLip = 1.0 - smoothstep(0.001, 0.011 + gillBlur, abs(gillOffset - 0.016));
          skin *= 1.0 + lateral * gillSpan * (0.25 * gillLip - 0.35 * gillShade);
        }`
            : ''
        }
        ${
          role === 'fin'
            ? `float tip = finUv.y;
          float ribs = cos(finUv.x * 81.68 + tip * 4.3 * sin(finUv.x * 3.14));
          float ribVisibility = 1.0 - smoothstep(0.025, 0.11, fwidth(finUv.x));
          float membrane = smoothstep(0.14, 0.88, tip);
          float rib = smoothstep(0.42, 0.94, ribs) * ribVisibility;
          skin = mix(mix(dorsalColor, flankColor, 0.68), markColor, membrane * 0.59);
          skin *= 0.78 + 0.11 * tip + 0.34 * rib - 0.18 * smoothstep(0.87, 1.0, tip);
          skin = mix(skin, bellyColor, membrane * (1.0 - rib) * 0.16);
          mark *= tip * (fishPattern == 3 || fishPattern == 6 ? 1.0 : 0.44);`
            : ''
        }
        ${role === 'detail' ? 'skin *= 0.24; mark *= 0.12;' : ''}
        diffuseColor.rgb *= mix(skin, markColor, clamp(mark, 0.0, 1.0));`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        ${
          role === 'body'
            ? `
        float facing = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
        float grazing = 1.0 - facing;
        float fresnel = grazing * grazing;
        float wetFlank = (1.0 - belly) * (1.0 - shoulder) * (0.62 + 0.38 * lateral);
        float pearl = smoothstep(0.09, 0.86, facing + 0.16 * tint + 0.12 * scaleRim);
        vec3 reflectedTint = mix(vec3(0.38, 0.88, 1.12), vec3(1.19, 0.94, 0.53), pearl);
        float iridescence = wetFlank * fresnel * (fishPattern == 0 ? 0.38 : 0.19);
        diffuseColor.rgb += reflectedTint * (iridescence + 0.051 * fresnel * scaleRim);
        roughnessFactor = clamp(roughnessFactor + 0.12 * shoulder
          - wetFlank * 0.065 - scaleRim * 0.09 + scaleFace * 0.065, 0.22, 0.73);`
            : ''
        }
        ${
          role === 'body' || role === 'fin'
            ? `
        float depthLight = smoothstep(-16.0, -0.8, fishWorld.y) *
          (1.0 - smoothstep(-0.35, 0.0, fishWorld.y));
        vec2 q = (fishWorld.xz - fishWorld.y * vec2(0.36, -0.29)) * 6.8;
        float blur = max(fwidth(q.x), fwidth(q.y));
        if (depthLight > 0.01 && blur < 0.45) {
          float travel = fishTime * swimMotion * 0.72;
          float waveA = cos(q.x + sin(q.y * 0.87 - travel) * 1.28 + travel);
          float waveB = cos(q.y - q.x * 0.57 + sin(q.x * 0.72 + travel) - travel * 0.63);
          float lines = abs(waveA + waveB * 0.63);
          float caustic = (1.0 - smoothstep(0.029, 0.14 + blur, lines)) *
            (1.0 - smoothstep(0.16, 0.45, blur));
          float upLight = 0.32 + 0.68 * max(0.0, dot(normal, viewMatrix[1].xyz));
          diffuseColor.rgb *= 1.0 + vec3(0.12, 0.23, 0.26) * caustic * depthLight * upLight;
        }`
            : ''
        }`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += markColor * fishGlow * mark * mark * (0.75 + 0.25 * cos(p.x * 24.0));`,
      );
  };
  return material;
}
