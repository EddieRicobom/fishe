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
export type FishMaterialRole = 'body' | 'fin' | 'iris' | 'pupil' | 'glint' | 'luminous' | 'detail';

export function updateFishTime(t: number): void {
  clock.value = t;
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
  const material = new THREE.MeshStandardMaterial({
    color,
    roughness: role === 'pupil' || role === 'iris' ? 0.19 : role === 'body' ? 0.43 : 0.61,
    metalness: role === 'body' ? 0.09 : 0.02,
    side: role === 'fin' ? THREE.DoubleSide : THREE.FrontSide,
    emissive: role === 'luminous' ? accent : role === 'glint' ? '#becce8' : '#000000',
    emissiveIntensity: role === 'luminous' ? 0.75 : role === 'glint' ? 0.24 : 0,
  });
  material.customProgramCacheKey = () => role;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.fishTime = clock;
    shader.uniforms.fishSwim = { value: new THREE.Vector2(...visual.swim) };
    shader.uniforms.fishShape = {
      value:
        visual.shape === 'ray'
          ? 2
          : visual.shape === 'ribbon' || visual.shape === 'eel'
            ? 1
            : visual.shape === 'shark'
              ? 3
              : 0,
    };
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
        uniform vec2 fishSwim;
        uniform float fishShape;
        uniform float fishWidth;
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
          if (fishShape == 2.0) {
            float span = abs(point.z);
            float wingPhase = phase + point.x * 6.4 + span * 5.0;
            float radius = max(0.0, span - 0.06) / fishWidth;
            float amplitude = radius * radius * fishSwim.x * 1.75;
            point.y += sin(wingPhase) * amplitude;
            axisX.y = cos(wingPhase) * 6.4 * amplitude;
            axisZ.y = sign(point.z) * (cos(wingPhase) * 5.0 * amplitude +
              sin(wingPhase) * 3.5 * fishSwim.x * radius / fishWidth);
            float tail = max(0.0, -point.x - 0.27);
            float tailPhase = phase + point.x * 8.0;
            point.z += tail * tail * 0.29 * sin(tailPhase);
            axisX.z = tail * 0.29 * (tail * 8.0 * cos(tailPhase) - 2.0 * sin(tailPhase));
          } else {
            float start = fishShape == 1.0 ? 0.34 : fishShape == 3.0 ? 0.04 : 0.22;
            float aft = max(0.0, start - point.x);
            float exponent = fishShape == 1.0 ? 1.45 : 2.0;
            float slope = fishShape == 1.0 ? 12.3 : fishShape == 3.0 ? 4.5 : 6.5;
            float envelope = pow(aft, exponent - 1.0) * fishSwim.x * 1.8;
            float bend = phase + point.x * slope;
            point.z += sin(bend) * envelope * aft;
            axisX.z = envelope * (cos(bend) * slope * aft - sin(bend) * exponent);
            ${
              role === 'fin'
                ? `
            float finBeat = sin(phase * 1.7 + point.x * 3.5 + sign(point.z) * 0.7);
            point.y += finBeat * uv.y * uv.y * finFlex;
            axisX.y += cos(phase * 1.7 + point.x * 3.5 + sign(point.z) * 0.7) * 3.5 * uv.y * uv.y * finFlex;`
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
        float belly = smoothstep(0.03, 0.73, -topness);
        vec3 skin = mix(flankColor, bellyColor, belly);
        skin = mix(skin, dorsalColor, smoothstep(0.04, 0.90, topness));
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
        ${
          role === 'body'
            ? `
        float scaleRim = 0.0;
        vec2 scales = vec2(p.x * 57.0, p.y * 91.0 + abs(p.z) * 19.0);
        float scaleBlur = max(fwidth(scales.x), fwidth(scales.y));
        if (scaleBlur < 0.65) {
          scales.x += mod(floor(scales.y), 2.0) * 0.5;
          vec2 cell = fract(scales) - vec2(0.76, 0.5);
          float curl = length(cell * vec2(1.0, 1.22)) - 0.58;
          scaleRim = (1.0 - smoothstep(0.045, 0.06 + scaleBlur * 0.43, abs(curl))) *
            (1.0 - smoothstep(0.15, 0.65, scaleBlur));
          skin *= 1.0 + scaleRim * (fishPattern == 7 ? 0.28 : 0.10) - 0.04 * smoothstep(-0.24, -0.09, curl);
        }
        float line = abs(topness + 0.08 - 0.08 * sin(p.x * 9.0));
        skin *= 1.0 - 0.13 * (1.0 - smoothstep(0.008, 0.025 + fwidth(topness), line)) *
          smoothstep(-0.32, -0.21, p.x) * (1.0 - smoothstep(0.13, 0.28, p.x));`
            : ''
        }
        ${
          role === 'fin'
            ? `float tip = finUv.y;
          float ribs = cos(finUv.x * 81.68 + tip * 2.7 * sin(finUv.x * 3.14));
          float ribVisibility = 1.0 - smoothstep(0.025, 0.11, fwidth(finUv.x));
          skin = mix(mix(dorsalColor, flankColor, 0.73), markColor, smoothstep(0.16, 0.95, tip) * 0.64);
          skin *= 0.68 + 0.22 * tip + 0.25 * smoothstep(0.42, 0.94, ribs) * ribVisibility;
          mark *= tip * (fishPattern == 3 || fishPattern == 6 ? 1.0 : 0.44);`
            : ''
        }
        ${role === 'detail' ? 'skin *= 0.24; mark *= 0.12;' : ''}
        diffuseColor.rgb *= mix(skin, markColor, mark);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        ${
          role === 'body'
            ? `
        float fresnel = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.6);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.73, 1.10, 1.24) +
          vec3(0.035, 0.064, 0.075), fresnel * (0.45 + scaleRim * 0.22));
        roughnessFactor = clamp(roughnessFactor + 0.10 * smoothstep(0.12, 0.89, topness) - scaleRim * 0.08, 0.24, 0.78);`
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
