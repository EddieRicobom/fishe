import * as THREE from 'three';
import type { FishPattern, FishVisual } from '../data/species';

const clock = { value: 0 };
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
type FishMaterialRole = 'body' | 'fin' | 'iris' | 'pupil' | 'luminous' | 'detail';

export function updateFishTime(t: number): void {
  clock.value = t;
}

export function fishMaterial(visual: FishVisual, role: FishMaterialRole): THREE.MeshStandardMaterial {
  const accent = new THREE.Color(visual.colors[3]);
  const color =
    role === 'iris'
      ? new THREE.Color('#e4bc78').lerp(accent, 0.33)
      : role === 'pupil'
        ? new THREE.Color('#0e1525')
        : role === 'luminous'
          ? accent
          : new THREE.Color('#ffffff');
  const skin = role === 'body' || role === 'fin' || role === 'detail';
  const material = new THREE.MeshStandardMaterial({
    color,
    roughness: role === 'pupil' ? 0.27 : role === 'body' ? 0.48 : 0.61,
    metalness: role === 'body' ? 0.13 : 0.04,
    side: role === 'fin' ? THREE.DoubleSide : THREE.FrontSide,
    emissive: role === 'luminous' ? accent : '#000000',
    emissiveIntensity: role === 'luminous' ? 0.75 : 0,
  });
  material.customProgramCacheKey = () => role;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.fishTime = clock;
    shader.uniforms.fishSwim = { value: new THREE.Vector2(...visual.swim) };
    shader.uniforms.fishShape = {
      value: visual.shape === 'ray' ? 2 : visual.shape === 'ribbon' || visual.shape === 'eel' ? 1 : 0,
    };
    if (skin) {
      shader.uniforms.dorsalColor = { value: new THREE.Color(visual.colors[0]) };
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
        uniform vec2 fishSwim;
        uniform float fishShape;
        varying vec3 fishLocal;
        varying vec2 finUv;
        vec3 swimming(vec3 point) {
          float rootPhase = dot(modelMatrix[3].xyz, vec3(0.145, 0.052, 0.101));
          #ifdef USE_INSTANCING
            rootPhase += float(gl_InstanceID) * 0.53;
          #endif
          float phase = fishTime * fishSwim.y + rootPhase;
          float aft = clamp((0.31 - point.x) * 1.15, 0.0, 1.0);
          float displacement = pow(aft, fishShape == 1.0 ? 1.31 : 2.11) * fishSwim.x;
          point.z += sin(phase + point.x * (fishShape == 1.0 ? 10.0 : 5.5)) * displacement;
          if (fishShape == 2.0) {
            point.y += pow(abs(point.z) * 2.28, 1.45) * sin(phase + point.x * 5.2 - abs(point.z) * 4.4) * 0.127;
          }
          return point;
        }`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        vec3 swimOrigin = swimming(position);
        vec3 dfX = (swimming(position + vec3(0.003, 0.0, 0.0)) - swimOrigin) / 0.003;
        vec3 dfZ = (swimming(position + vec3(0.0, 0.0, 0.003)) - swimOrigin) / 0.003;
        objectNormal = normalize(normal.x * cross(vec3(0.0, 1.0, 0.0), dfZ)
          + normal.y * cross(dfZ, dfX) + normal.z * cross(dfX, vec3(0.0, 1.0, 0.0)));`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        transformed = swimOrigin;
        fishLocal = position;
        finUv = uv;`,
      );
    if (!skin) return;

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 dorsalColor;
        uniform vec3 flankColor;
        uniform vec3 bellyColor;
        uniform vec3 markColor;
        uniform float fishGlow;
        uniform float bodyHeight;
        uniform int fishPattern;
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
        vec3 skin = mix(flankColor, bellyColor, smoothstep(0.00, 0.89, -topness));
        skin = mix(skin, dorsalColor, smoothstep(-0.03, 0.92, topness));
        float mark = 0.0;
        vec2 sideUv = vec2(p.x, topness * 0.4 + abs(p.z) * 1.8);
        if (fishPattern == 0) {
          mark = 0.48 * (1.0 - smoothstep(0.05, 0.18, abs(topness + 0.15)));
          mark += 0.14 * cellDot(sideUv * vec2(46.0, 29.0), 0.40);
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
        vec2 scales = sideUv * vec2(38.0, 24.0);
        scales.x += mod(floor(scales.y), 2.0) * 0.5;
        float rim = abs(length((fract(scales) - vec2(0.28, 0.5)) * vec2(1.0, 1.2)) - 0.54);
        skin *= 1.0 + (1.0 - smoothstep(0.006, 0.08, rim)) * (fishPattern == 7 ? 0.37 : 0.11);
        ${
          role === 'fin'
            ? `float tip = finUv.y;
          float ribs = smoothstep(0.60, 0.91, cos(finUv.x * 62.8 + tip * 1.3));
          skin = mix(mix(dorsalColor, flankColor, 0.68), markColor, smoothstep(0.18, 0.96, tip) * 0.84);
          skin *= 0.70 + 0.37 * ribs + 0.23 * smoothstep(0.90, 1.0, tip);
          mark *= tip * (fishPattern == 3 || fishPattern == 6 ? 1.0 : 0.44);`
            : ''
        }
        ${role === 'detail' ? 'skin *= 0.24; mark *= 0.12;' : ''}
        diffuseColor.rgb *= mix(skin, markColor, mark);`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += markColor * fishGlow * mark * mark * (0.75 + 0.25 * cos(p.x * 24.0));`,
      );
  };
  return material;
}
