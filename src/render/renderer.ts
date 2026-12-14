import { CoastLife } from './coast-life';
import { Medusae } from './medusae';
import { GearCast } from './cast';
import { tide } from './strata';
import * as T from 'three';
import { BOSSES } from '../data/bosses';
import { terrain, blocksSight } from '../core/terrain';
import { SPECIES } from '../core/fish';
import type {
  BossEntity,
  FishEntity,
  GameState,
  PlayerStats,
  PredatorEntity,
  Vec3,
  Quality,
  GameEvent,
} from '../core/types';
import { distance, clamp } from '../core/world';
import { vec, dispose } from './shapes';
import { Buoyancy, waterLevel } from './waves';
import { Ocean, Look } from './ocean';
import { vessel, FishingLine } from './boat';
import coralUrl from './coral.png';
import { reefMap } from './reef-material';
import { Diver, reef, Drifts } from './dive';
import { makeFish, makeSchool, updateFishTime } from './fish';

const forward = vec(1, 0, 0);
const up = new T.Vector3(0, 1, 0);
const fogDay = new T.Color(0x025f80),
  fogNight = new T.Color(0x0b345a),
  abyss = new T.Color(0x101745),
  kelp = new T.Color(0x065145),
  vents = new T.Color(0x441e21),
  trench = new T.Color(0x070e2a);
const shoreFog = new T.Color(0x88bdd4),
  rainFog = new T.Color(0x567394),
  sunKelp = new T.Color(0xb6ffd6),
  sunThermal = new T.Color(0xff8956),
  sunAbyss = new T.Color(0x659bff),
  sunDay = new T.Color(0xffedc6),
  sunDusk = new T.Color(0xff9760),
  sunUnder = new T.Color(0xfff5da),
  sunShore = new T.Color(0x92bfff),
  fillUnder = new T.Color(0xb7f7ff),
  fillGroundUnder = new T.Color(0x468caf),
  fillShore = new T.Color(0xfff6f0),
  fillGroundShore = new T.Color(0x9ababd);
const tiers = { low: 0, medium: 1, high: 2 };
type Placed = FishEntity | PredatorEntity | BossEntity;
class FishPool {
  root = new T.Group();
  private groups = new Map<string, T.Object3D[]>();
  private counts = new Map<string, number>();
  begin() {
    this.counts.clear();
  }
  get(id: string, distant = false) {
    const key = distant ? 'far:' + id : id;
    let models = this.groups.get(key);
    if (!models) {
      models = [];
      this.groups.set(key, models);
    }
    const index = this.counts.get(key) ?? 0;
    this.counts.set(key, index + 1);
    if (!models[index]) {
      const model = models[0]?.clone() ?? makeFish(id, undefined, distant);
      model.traverse((o) => {
        if (o instanceof T.Mesh) o.receiveShadow = true;
      });
      models.push(model);
      this.root.add(model);
    }
    const model = models[index];
    model.visible = true;
    return model;
  }
  end() {
    for (const [id, models] of this.groups) {
      const count = this.counts.get(id) ?? 0;
      for (let i = count; i < models.length; i++) models[i].visible = false;
    }
  }
  clear() {
    dispose(this.root);
    this.root.clear();
    this.groups.clear();
    this.counts.clear();
  }
}
export class World {
  private view = new T.Frustum();
  private clip = new T.Matrix4();
  private bounds = new T.Sphere(new T.Vector3(), 2.2);
  private renderer: T.WebGLRenderer;
  private look: Look;
  private camera = new T.PerspectiveCamera(52, 1, 0.055, 180);
  private scene = new T.Scene();
  private ocean = new Ocean();
  private fog = new T.FogExp2(0x8ed3e6, 0.012);
  private sun = new T.DirectionalLight(0xffe6b3, 2.5);
  private fill = new T.HemisphereLight(0xd4f6ff, 0xfec08e, 1.7);
  private boat = vessel();
  private deckLight = new T.PointLight(0xffb458, 0, 4.5, 2);
  private cabinLight = new T.PointLight(0xffb958, 0, 3.8, 2);
  private windows: T.MeshPhysicalMaterial[] = [];
  private lanterns: T.MeshPhysicalMaterial[] = [];
  private buoyancy = new Buoyancy();

  private line = new FishingLine();
  private diver = new Diver();
  private reef?: T.Group;
  private colonies = reefMap(coralUrl);
  private stoneTexture = reefMap();
  private drifts = new Drifts();
  private coast = new CoastLife();
  private medusae = new Medusae();
  private schools = [
    ['sardinha', -2, -3.6, -12],
    ['donzela', 4, -18, 3],
    ['lanterna', -3, -32, -9],
    ['filete-esmeralda', 4, -50, -5],
    ['carvao-vivo', -2, -65, -10],
    ['lanterna', 3, -85, -8],
    ['lanterna', -4, -96, 5],
  ].map(([id, x, y, z], i) => {
    const school = makeSchool(String(id), 7824327 + 31 * i);
    school.object.position.set(Number(x), Number(y), Number(z));
    return school;
  });
  private pool = new FishPool();
  private cast = new GearCast();
  private t = 0;
  private mode = '';
  private mobile = matchMedia('(pointer:coarse)').matches || navigator.maxTouchPoints > 0;
  private level = this.mobile ? 0 : 1;
  private requested: Quality = 'auto';
  private frames = 0;
  private elapsed = 0;
  private size = '';
  private shadowFrame = 0;
  private shadowDirty = true;
  private reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private tmpDir = new T.Vector3();
  private tmpLook = new T.Vector3();
  private tmpOffset = new T.Vector3();
  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new T.WebGLRenderer({
      canvas,
      powerPreference: 'high-performance',
    });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.scene.environment = this.ocean.skyLight;
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.normalBias = 0.014;
    this.sun.shadow.bias = -0.00022;
    this.sun.shadow.camera.near = 0.1;
    this.sun.shadow.camera.far = 65;
    this.scene.add(this.sun.target);
    this.deckLight.position.set(0.71, 2.03, 0.77);
    this.cabinLight.position.set(-0.84, 1.83, 0.14);
    this.boat.add(this.deckLight, this.cabinLight);
    this.boat.traverse((o) => {
      if (!(o instanceof T.Mesh) || !(o.material instanceof T.MeshPhysicalMaterial)) return;
      if (o.name === 'glass') {
        o.material.emissive.set(0xffa237);
        this.windows.push(o.material);
      } else if (o.name.startsWith('navigation')) this.lanterns.push(o.material);
    });
    for (const object of [this.diver.root, this.line.root]) {
      object.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.castShadow = true;
          o.receiveShadow = true;
        }
      });
    }
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.look = new Look(this.renderer);
    this.scene.fog = this.fog;
    this.sun.position.set(9, 12, 4);
    this.scene.add(
      this.ocean.sky,
      this.ocean.sea,
      this.sun,
      this.fill,

      this.boat,
      this.line.root,
      this.diver.root,
      this.drifts.root,
      ...this.schools.map((s) => s.object),
      this.medusae.root,
      this.coast.root,
      this.pool.root,
      this.cast.root,
    );
  }
  private adapt(requested: Quality, dt: number) {
    if (this.requested !== requested) {
      this.requested = requested;
      this.level = requested === 'auto' ? (this.mobile ? 0 : 1) : tiers[requested];
      this.elapsed = this.frames = 0;
      this.shadowDirty = true;
    }
    if (requested === 'auto' && dt > 0) {
      this.frames++;
      this.elapsed += dt;
      if (
        this.elapsed > 4 ||
        (this.frames >= 4 && this.elapsed / this.frames > 0.08 && this.level > 0)
      ) {
        const fps = this.frames / this.elapsed;
        this.level = clamp(this.level + (fps < 43 ? -1 : fps > 58 ? 1 : 0), 0, this.mobile ? 1 : 2);
        this.elapsed = this.frames = 0;
      }
    }
    const size = [innerWidth, innerHeight, this.level, devicePixelRatio].join('/');
    if (size === this.size) return;
    this.size = size;
    this.shadowDirty = true;
    const dpr = Math.min(
      devicePixelRatio,
      (this.mobile ? [0.9, 1.18, 1.55] : [0.72, 1, 1.5])[this.level],
    );
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
    this.look.resize(this.renderer.domElement.width, this.renderer.domElement.height);
    this.look.uniforms.quality.value = [3, 7, 12][this.level];
    this.ocean.resize(this.level, this.camera.aspect);
    const shadow = this.sun.shadow;
    const res = (this.mobile ? [512, 1024, 1536] : [768, 1536, 2048])[this.level];
    if (shadow.mapSize.x !== res) {
      shadow.map?.dispose();
      shadow.map = null;
      shadow.mapSize.set(res, res);
    }
  }
  event(e: GameEvent) {
    if (e.type === 'damage') this.look.uniforms.damage.value = 1;
    if (e.type === 'catch' && e.record?.method === 'rod') this.look.uniforms.flash.value = 0.9;
    if (e.type === 'shot' && e.target && e.weapon) this.cast.start(e.weapon, e.target);
    if (
      e.type === 'catch' &&
      e.record &&
      e.position &&
      e.record.method !== 'rod' &&
      this.cast.root.visible
    ) {
      const id = e.record.speciesId;
      const length = SPECIES[id]?.size[1];
      const size = length
        ? Math.min(2.88, 0.66 + length * 0.009)
        : (BOSSES[id as keyof typeof BOSSES]?.scale ?? (id === 'shark' ? 3.42 : 2.81));
      this.cast.landed.push({ id, from: vec().copy(e.position), size });
    } else if (e.position && ['damage', 'repel', 'dodge', 'distract', 'catch'].includes(e.type))
      this.drifts.burst(e.position, 30);
  }
  bobScreen() {
    return this.screen(this.line.waterAnchor);
  }
  screen(p: Vec3) {
    const v = vec().copy(p).project(this.camera);
    return {
      x: (v.x + 1) * 50,
      y: (1 - v.y) * 50,
      inView: v.z > 0 && v.z < 1 && Math.max(Math.abs(v.x), Math.abs(v.y)) < 0.96,
    };
  }
  private present(entity: Placed, id: string, scale: number, playerPosition: Vec3, pulse = 1) {
    const gap = distance(entity.position, playerPosition);
    if (gap > [19, 26, 32][this.level]) return;
    this.bounds.center.copy(entity.position);
    this.bounds.radius = id in BOSSES ? 4.6 : 2.2;
    if (!this.view.intersectsSphere(this.bounds)) return;
    const distant = 'speciesId' in entity && gap > [9, 13, 18][this.level] && scale < 2.4;
    const model = this.pool.get(id, distant);
    model.position.copy(entity.position);
    model.scale.setScalar(scale * pulse);
    model.rotation.set(
      0,
      entity.yaw + Math.PI / 2,
      clamp(entity.velocity.y * 0.22, -0.62, 0.62),
      'YXZ',
    );
  }
  frame(state: GameState, stats: PlayerStats, tank: string[] | null, dt: number, pulling = false) {
    this.adapt(state.settings.quality, dt);
    const dive = state.scene === 'dive',
      boat = state.scene === 'boat',
      under = dive || !!tank;
    const mode = tank ? 'tank' : state.scene;
    const exp = state.expedition,
      p = exp?.player;
    const fx = this.look.uniforms,
      u = this.ocean.uniforms;
    const t = (this.t += dt),
      calm = state.settings.reducedMotion || this.reducedMotion,
      sway = calm ? 0 : 1;
    const depth = dive && p ? -p.position.y : 0,
      deep = T.MathUtils.smoothstep(depth, 14, 29);
    const rain = !tank && (exp?.weather ?? state.forecast) === 'rain';
    const day = tank
      ? 1
      : T.MathUtils.smoothstep(Math.sin((((exp?.hour ?? 10) - 6) * Math.PI) / 12), -0.26, 0.21);
    const portrait = clamp((1.22 - this.camera.aspect) / 0.72, 0, 1);
    const fov = dive ? 66 + 12 * portrait : boat ? 52 + 15 * portrait : 46 + 12 * portrait;
    if (this.camera.fov !== fov) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
    if (this.mode !== mode) {
      const extent = under ? 14 : 5.6;
      const shadow = this.sun.shadow.camera;
      shadow.left = shadow.bottom = -extent;
      shadow.right = shadow.top = extent;
      shadow.updateProjectionMatrix();
      if (under && !this.reef) {
        this.reef = reef(this.stoneTexture, this.colonies);
        this.scene.add(this.reef);
      }
      if (this.mode === 'dive' || dive) fx.dive.value = 0.94;
      if (!under) {
        this.pool.clear();
        this.scene.add(this.pool.root);
      }
      this.cast.reset();
      this.line.reset();
      this.mode = mode;
      this.shadowDirty = true;
    }
    this.ocean.sky.visible = this.boat.visible = !under;
    this.line.root.visible = boat;
    this.diver.root.visible = dive;
    this.medusae.root.visible = dive;
    if (!dive) for (const school of this.schools) school.object.visible = false;
    if (this.reef) this.reef.visible = under;
    u.time.value = fx.time.value = t;
    u.day.value = day;
    const solar = Math.sin((((exp?.hour ?? 9) - 6) * Math.PI) / 12);
    u.dusk.value = (1 - T.MathUtils.smoothstep(Math.abs(solar), 0.01, 0.48)) * (rain ? 0.18 : 1);
    u.sun.value
      .set(0.29 + 0.12 * solar, 0.085 + (0.069 + 0.12 * day) * Math.abs(solar), -0.92)
      .normalize();
    const lamps = 1 - day * 0.99;
    this.deckLight.intensity = lamps * 3.8;
    this.cabinLight.intensity = lamps * 3.2;
    for (const material of this.windows) material.emissiveIntensity = 0.87 * lamps;
    for (const material of this.lanterns) material.emissiveIntensity = 0.24 + lamps * 3.1;
    u.rain.value = Number(rain);
    u.under.value = fx.under.value = Number(under);
    fx.light.value = (0.28 + day * 0.72) * (1 - 0.84 * deep) * (rain ? 0.68 : 1);
    fx.damage.value = Math.max(0, fx.damage.value - dt * 1.9);
    fx.flash.value = Math.max(0, fx.flash.value - dt * 3);
    fx.dive.value = Math.max(0, fx.dive.value - dt * 1.65);

    tide(t);
    const forest = T.MathUtils.smoothstep(depth, 40, 49),
      thermal = T.MathUtils.smoothstep(depth, 59, 67),
      midnight = T.MathUtils.smoothstep(depth, 77, 86);
    this.fog.color
      .copy(fogNight)
      .lerp(fogDay, day)
      .lerp(abyss, deep)
      .lerp(kelp, forest)
      .lerp(vents, thermal)
      .lerp(trench, midnight);
    if (!under) this.fog.color.copy(shoreFog).lerp(rainFog, rain ? 0.7 : 1 - day);
    this.fog.density = under ? 0.038 + 0.016 * deep : rain ? 0.024 : 0.013;
    this.scene.background = this.fog.color;
    u.waterFog.value.copy(this.fog.color);
    this.fill.color.copy(under ? fillUnder : fillShore);
    this.fill.groundColor.copy(under ? fillGroundUnder : fillGroundShore);
    this.scene.environmentIntensity = under ? 0.135 : 0.18 + 0.47 * day;
    this.shadowFrame = (this.shadowFrame + 1) % [2, 2, 1][this.level];
    if (this.shadowDirty || this.shadowFrame === 0) {
      this.renderer.shadowMap.needsUpdate = true;
      this.shadowDirty = false;
    }
    this.sun.target.position.set(0, 1, 0);
    if (under) {
      if (dive && p) this.sun.target.position.copy(p.position);
      else this.sun.target.position.set(0, -7, -4);
    }
    this.sun.position
      .copy(this.sun.target.position)
      .add(under ? this.tmpOffset.set(7, 20, -5) : this.tmpOffset.set(15, 11, 6));
    this.sun.color.copy(under ? sunUnder : sunShore);
    if (under)
      this.sun.color
        .lerp(kelp, deep * 0.55)
        .lerp(sunKelp, forest)
        .lerp(sunThermal, thermal)
        .lerp(sunAbyss, midnight);
    if (!under) this.sun.color.lerp(sunDay, day).lerp(sunDusk, u.dusk.value * 0.85);
    this.fill.intensity = under ? 0.58 + forest * 0.68 + fx.light.value * 0.46 : 0.21 + day * 0.53;
    this.sun.intensity = under
      ? 0.63 + fx.light.value * 4.05 + forest * 0.83
      : 0.36 + day * (rain ? 1.21 : 3.48);
    u.projection.value.set(boat ? 0.527 : 0.596, boat ? 0.091 : 0.027);
    const height = (x: number, z: number) => waterLevel(x, z, t, u.rain.value);
    this.coast.root.visible = !under;
    if (!under) this.coast.update(t, day, rain, calm, this.level, height);
    this.buoyancy.update(dt, height);
    const { roll, pitch, y } = this.buoyancy;
    this.boat.position.y = y;
    this.boat.rotation.set(roll * sway, 0, pitch * sway);
    u.hullY.value = y;
    u.splash.value = 0;
    const cam = this.camera;
    this.pool.begin();
    updateFishTime(t, calm);
    if (dive && p && exp) {
      this.diver.update(p, dt, stats.lamp, calm ? 0 : this.cast.reach);
      if (this.cast.tick(dt, this.diver, this.drifts, calm) && !calm) fx.flash.value = 0.62;
      const u = this.cast.progress;
      for (const [index, catching] of this.cast.landed.entries()) {
        const fish = this.pool.get(catching.id);
        const gather = T.MathUtils.smoothstep(u, 0.24, 0.57);
        fish.position.copy(catching.from).lerp(this.cast.head.position, calm ? 0 : gather);
        if (!calm && index) fish.position.y += (index === 1 ? 0.36 : -0.36) * gather;
        fish.rotation.set(0, p.yaw, calm ? 0 : 0.16 * Math.sin(u * 13));
        fish.scale.setScalar(
          T.MathUtils.lerp(catching.size, Math.min(1.24, catching.size), gather) *
            (1 - T.MathUtils.smoothstep(u, 0.62, 0.97)),
        );
        fish.children.forEach((child) => (child.visible = true));
      }
      const dir = this.tmpDir.set(
        -Math.sin(p.yaw) * Math.cos(p.pitch),
        Math.sin(p.pitch),
        -Math.cos(p.yaw) * Math.cos(p.pitch),
      );
      cam.position.copy(p.position).addScaledVector(dir, -4.15);
      cam.position.add(
        this.tmpOffset.set(1.27 - 0.64 * portrait, 0.8, 0).applyAxisAngle(up, p.yaw),
      );
      cam.position.y = clamp(cam.position.y, -100.6, -0.38);
      this.tmpLook.copy(p.position).addScaledVector(dir, 5.2);
      this.tmpLook.y -= 0.29;
      cam.lookAt(this.tmpLook);
      cam.updateMatrixWorld();
      this.view.setFromProjectionMatrix(
        this.clip.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse),
      );
      // Avoid putting an opaque rock between the diver and their shoulder camera.
      terrain.forEach((rock, i) => {
        const group = this.reef!.children[i + 1];
        group.visible =
          Math.hypot(rock.x - p.position.x, rock.z - p.position.z) < [25, 35, 45][this.level] &&
          !blocksSight(p.position, cam.position, rock, 0.24);
        if (group.visible) {
          group.children[0].visible = depth < 68;
          group.children[1].visible = depth < 63;
          for (let j = 0; j < 3; j++) {
            const layer = group.children[j + 2];
            const range = Math.hypot(rock.x - p.position.x, rock.z - p.position.z);
            layer.visible =
              Math.abs(depth - 53 - 19 * j) < [19, 24, 28][this.level] &&
              range < [21, 27, 33][this.level];
            layer.children[1].visible = i % 3 !== 1 && range < [13, 18, 24][this.level];
          }
        }
      });
      this.medusae.update(calm ? 0 : t, p.position, this.level);
      for (const school of this.schools) {
        const group = school.object;
        const gap = distance(group.position, p.position);
        group.visible = gap < [17, 21, 26][this.level];
        if (!group.visible) continue;
        const fade =
          1 - T.MathUtils.smoothstep(gap, [13, 16, 21][this.level], [17, 21, 26][this.level]);
        school.update(
          calm ? 0 : t,
          calm ? 0 : dt,
          Math.ceil(fade * [14, 26, 38][this.level]),
          p.position,
          this.cast.root.visible ? this.cast.head.position : undefined,
        );
      }
      for (const f of exp.fish) {
        const size = SPECIES[f.speciesId]?.size[1];
        this.present(f, f.speciesId, size ? Math.min(2.88, 0.66 + size * 0.009) : 1.4, p.position);
      }
      for (const f of exp.predators) {
        const id =
          f.kind === 'territorial' ? 'shark' : f.kind === 'stalker' ? 'barracuda-ghost' : 'eel';
        this.present(f, id, id === 'shark' ? 3.42 : 2.81, p.position);
      }
      for (const f of exp.bosses) {
        if (f.phase === 'defeated') continue;
        const definition = BOSSES[f.bossId];
        const pulse = f.enraged && !calm ? 1 + Math.sin(this.t * 8) * 0.035 : 1;
        this.present(f, definition.id, definition.scale, p.position, pulse);
      }
      if (exp.distraction) this.drifts.burst(exp.distraction.position, 2);
    } else if (tank) {
      if (this.reef)
        this.reef.children.forEach((group) => {
          group.visible = true;
          group.children.forEach((child, i) => (child.visible = i < 2));
        });
      cam.position.set(-2.5 + portrait * 2.5, -6, -1 + portrait * 3);
      cam.lookAt(-3.1 + portrait * 3.1, -6 + portrait * 4, -8);
      tank.forEach((id, i) => {
        const m = this.pool.get(id),
          a = t * 0.42 + i * 2.4;
        this.tmpDir.set(2.6 * Math.cos(a), 0.19 * Math.cos(a), -0.95 * Math.sin(a));
        m.position.set(
          -0.45 + 2.6 * Math.sin(a),
          -6 + ((i % 4) - 1.5) * 0.74 + 0.18 * Math.sin(a),
          -7 + Math.cos(a) - i * 0.17,
        );
        m.quaternion.setFromUnitVectors(forward, this.tmpDir.normalize());
        m.scale.setScalar(1.42);
      });
    } else if (boat && exp) {
      const rod = exp.rod;
      this.line.update(t, rod, height, dt, this.boat, calm, pulling);
      cam.position.set(5.02 + portrait * 6.8, 2.72 + portrait * 3.35, 7.64 + portrait * 1.8);
      this.tmpLook.set(
        3.4 - portrait * 0.28 + this.line.framing * (0.16 + portrait * 1.24),
        1.66 - portrait * 2.23,
        -0.42,
      );
      // A tall screen needs enough horizontal space for the stern and the cast.
      const framing =
        clamp(0.53 / cam.aspect, 1, 1.45) * (1 + this.line.framing * (0.11 + portrait * 0.09));
      if (framing > 1) cam.position.sub(this.tmpLook).multiplyScalar(framing).add(this.tmpLook);
      cam.lookAt(this.tmpLook);
      u.bob.value.copy(this.line.waterAnchor);
      u.splash.value = this.line.splash;
      const id = rod.result?.speciesId ?? rod.speciesId;
      if (id && (rod.phase === 'bite' || rod.phase === 'reeling' || rod.phase === 'landed'))
        this.line.fish(this.pool.get(id), rod, calm);
    } else {
      cam.position.set(3.95 + Math.sin(t * 0.12) * 0.36 * sway, 2.86, 10.45);
      cam.lookAt(-3.23 + portrait * 3.23, 2.09, -0.44);
    }
    this.pool.end();
    this.drifts.tick(t, dt, cam.position, this.diver, under, rain, this.level);
    if (!under) {
      this.coast.root.visible = this.level > 0;
      this.ocean.reflect(this.renderer, this.scene, cam);
      this.coast.root.visible = true;
    }
    this.look.draw(this.scene, cam);
  }
  destroy() {
    dispose(this.scene);
    dispose(this.look.scene);
    this.stoneTexture.dispose();
    this.colonies.dispose();
    this.sun.shadow.dispose();
    this.ocean.dispose();
    this.look.target.dispose();
    this.renderer.dispose();
  }
}
