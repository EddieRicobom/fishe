import * as T from 'three';

type Surface = 'enamel' | 'wood' | 'metal' | 'rubber' | 'fiber';

function finish(color: number, surface: Surface, roughness: number, metalness: number, wear = 1) {
  const material = new T.MeshStandardMaterial({ color, roughness, metalness, envMapIntensity: 0.95 });
  material.customProgramCacheKey = () => `boat-${surface}`;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.boatWear = { value: wear };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 boatPoint;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nboatPoint = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 boatPoint;
        uniform float boatWear;
        float saltHash(vec3 p) {
          p = fract(p * 0.1031);
          p += dot(p, p.yxz + 33.33);
          return fract((p.x + p.y) * p.z);
        }
        float saltNoise(vec3 p) {
          vec3 i = floor(p);
          vec3 u = fract(p);
          u = u * u * (3.0 - 2.0 * u);
          return mix(mix(mix(saltHash(i), saltHash(i+vec3(1,0,0)), u.x),
              mix(saltHash(i+vec3(0,1,0)), saltHash(i+vec3(1,1,0)), u.x), u.y),
            mix(mix(saltHash(i+vec3(0,0,1)), saltHash(i+vec3(1,0,1)), u.x),
              mix(saltHash(i+vec3(0,1,1)), saltHash(i+vec3(1,1,1)), u.x), u.y), u.z);
        }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 p = boatPoint;
        float blotch = saltNoise(p * 6.0) * 0.6 + saltNoise(p * 26.0) * 0.4;
        float grain = saltNoise(p * vec3(9.0, 330.0, 230.0) + saltNoise(p * 5.3) * 2.2);
        float micro = saltNoise(p * 500.0);
        float relief;
        float scald;
        ${
          surface === 'enamel'
            ? `
          float streak = saltNoise(p * vec3(78.0, 5.2, 78.0));
          float tide = 1.0 - smoothstep(0.01, 0.33, abs(p.y - 0.015));
          float chips = smoothstep(0.65, 0.79, grain) * smoothstep(0.39, 0.76, blotch) * boatWear;
          scald = (tide * 0.37 + 0.39 * smoothstep(0.66, 0.9, streak)) * boatWear;
          diffuseColor.rgb *= (0.89 + blotch * 0.21) * mix(vec3(1.0), vec3(0.54, 0.46, 0.35), scald);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.12, 0.078, 0.047), chips * 0.8);
          relief = (grain * 0.00022 + micro * 0.00011 + chips * 0.00033) * boatWear;`
            : surface === 'wood'
              ? `
          float fibers = sin(p.z * 268.0 + p.y * 105.0 + saltNoise(p * vec3(7.5, 38.0, 38.0)) * 9.0);
          float longShade = saltNoise(p * vec3(2.1, 20.0, 25.0));
          scald = (1.0 - longShade) * boatWear;
          diffuseColor.rgb *= 0.66 + longShade * 0.47 + grain * 0.19 + fibers * 0.044;
          relief = (grain * 0.00065 + fibers * 0.00013 + blotch * 0.0012) * boatWear;`
              : surface === 'metal'
                ? `
          float grinder = saltNoise(p * vec3(22.0, 490.0, 240.0));
          scald = smoothstep(0.43, 0.79, blotch) * boatWear;
          diffuseColor.rgb *= (0.83 + grinder * 0.26) * mix(vec3(1.0), vec3(0.50, 0.43, 0.37), scald);
          relief = (micro * 0.00010 + grinder * 0.00016) * boatWear;`
                : surface === 'rubber'
                  ? `
          scald = blotch * boatWear;
          diffuseColor.rgb *= 0.68 + blotch * 0.45 + grain * 0.10;
          relief = (micro * 0.00039 + blotch * 0.0017) * boatWear;`
                  : `
          scald = blotch * boatWear;
          diffuseColor.rgb *= 0.75 + grain * 0.22 + micro * 0.18;
          relief = (grain * 0.00018 + micro * 0.00010) * boatWear;`
        }
      `,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + (scald - 0.22) * 0.28, 0.14, 0.98);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        vec3 surfX = dFdx(-vViewPosition);
        vec3 surfY = dFdy(-vViewPosition);
        vec3 rX = cross(surfY, normal);
        vec3 rY = cross(normal, surfX);
        float det = dot(surfX, rX);
        vec3 bumpGradient = sign(det) * (dFdx(relief) * rX + dFdy(relief) * rY);
        normal = normalize(max(abs(det), 1e-9) * normal - bumpGradient);`,
      );
  };
  return material;
}

export function boatMaterials() {
  return {
    ivory: finish(0xc6b99d, 'enamel', 0.52, 0.04, 0.85),
    yellow: finish(0xba7730, 'enamel', 0.47, 0.08),
    blue: finish(0x26464e, 'enamel', 0.49, 0.08, 0.75),
    oxide: finish(0x8b3a27, 'enamel', 0.73, 0.06, 1.45),
    orange: finish(0xd95624, 'enamel', 0.37, 0.02, 0.36),
    green: finish(0x396047, 'enamel', 0.58, 0.04),
    teak: finish(0x885631, 'wood', 0.57, 0.0),
    deck: finish(0x997655, 'wood', 0.76, 0.0),
    deckDark: finish(0x86664b, 'wood', 0.73, 0.0),
    woodDirty: finish(0x584634, 'wood', 0.85, 0.0),
    rubber: finish(0x20262a, 'rubber', 0.76, 0.0),
    tire: finish(0x343437, 'rubber', 0.74, 0.0),
    rope: finish(0x9c835d, 'fiber', 0.91, 0.0, 0.7),
    linen: finish(0xc7b9a0, 'fiber', 0.79, 0.0, 0.75),
    steel: finish(0x9b9c92, 'metal', 0.29, 0.77, 0.5),
    iron: finish(0x4a4c47, 'metal', 0.61, 0.68, 0.95),
    brass: finish(0x9f7c45, 'metal', 0.34, 0.72),
    glass: new T.MeshPhysicalMaterial({
      color: 0x728e92,
      roughness: 0.13,
      metalness: 0.12,
      clearcoat: 0.86,
      clearcoatRoughness: 0.14,
      envMapIntensity: 1.35,
      opacity: 0.6,
      transparent: true,
      side: T.DoubleSide,
      depthWrite: false,
    }),
    navigationRed: new T.MeshPhysicalMaterial({
      color: 0xab3226,
      clearcoat: 1,
      roughness: 0.21,
      emissive: 0x9b2819,
      emissiveIntensity: 0.23,
    }),
    navigationGreen: new T.MeshPhysicalMaterial({
      color: 0x32795b,
      clearcoat: 1,
      roughness: 0.21,
      emissive: 0x16683f,
      emissiveIntensity: 0.24,
    }),
  };
}

export type BoatMaterials = ReturnType<typeof boatMaterials>;
