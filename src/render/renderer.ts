import { tide } from './strata';
import * as T from 'three';
import { terrain, blocksSight } from '../core/terrain';
import { SPECIES } from '../core/fish';
import type { GameState, PlayerStats, Vec3, Quality, GameEvent } from '../core/types';
import { distance, direction, clamp } from '../core/world';
import { vec, dispose } from './shapes';
import { Buoyancy, waterLevel } from './waves';
import { Ocean, Look } from './ocean';
import { vessel, FishingLine } from './boat';
import coralUrl from './coral.png';
import { reefMap } from './reef-material';
import { Diver, reef, Drifts } from './dive';
import { makeFish, makeSchool, updateFishTime } from './fish';

const forward = vec(1, 0, 0);
const fogDay = new T.Color(0x025f80),
  fogNight = new T.Color(0x0b345a),
  abyss = new T.Color(0x101745),
  kelp = new T.Color(0x065145),
  vents = new T.Color(0x441e21),
  trench = new T.Color(0x070e2a);
const tiers = { low: 0, medium: 1, high: 2 };
class FishPool {
  root = new T.Group();
  private groups = new Map<string, T.Object3D[]>();
  private counts = new Map<string, number>();
  begin() {
    this.counts.clear();
  }
  get(id: string) {
    let models = this.groups.get(id);
    if (!models) {
      models = [];
      this.groups.set(id, models);
    }
    const index = this.counts.get(id) ?? 0;
    this.counts.set(id, index + 1);
    if (!models[index]) {
      const model = models[0]?.clone() ?? makeFish(id);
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
      for (let i = this.counts.get(id) ?? 0; i < models.length; i++) models[i].visible = false;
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
  private school = makeSchool();
  private pool = new FishPool();
  private ray = new T.Line(
    new T.BufferGeometry().setFromPoints([vec(), vec()]),
    new T.LineBasicMaterial({ color: 0xaffff0 }),
  );
  private net = new T.Mesh(
    new T.IcosahedronGeometry(1, 1),
    new T.MeshBasicMaterial({
      color: 0x8affed,
      wireframe: true,
      transparent: true,
      opacity: 0.6,
    }),
  );
  private shot = 0;
  private t = 0;
  private mode = '';
  private mobile = matchMedia('(pointer:coarse)').matches || navigator.maxTouchPoints > 0;
  private level = this.mobile ? 0 : 1;
  private requested: Quality = 'auto';
  private frames = 0;
  private elapsed = 0;
  private size = '';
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
      this.school.object,
      this.pool.root,
      this.net,
      this.ray,
    );
    this.ray.frustumCulled = false;
    this.ray.visible = this.net.visible = false;
  }
  private adapt(requested: Quality, dt: number) {
    if (this.requested !== requested) {
      this.requested = requested;
      this.level = requested === 'auto' ? (this.mobile ? 0 : 1) : tiers[requested];
      this.elapsed = this.frames = 0;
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
    if (e.type === 'catch') this.look.uniforms.flash.value = 0.9;
    if (e.position && ['damage', 'repel', 'dodge', 'distract', 'catch'].includes(e.type))
      this.drifts.burst(e.position, 30);
    if (e.type === 'shot' && e.target) {
      const a = this.diver.root.localToWorld(vec(0.33, -0.1, -0.66));
      this.ray.geometry.setFromPoints([a, vec().copy(e.target)]);
      this.net.position.copy(e.target);
      this.net.visible = e.weapon === 'net';
      this.ray.visible = true;
      this.shot = 0.32;
      this.drifts.burst(e.target, 20);
    }
  }
  screen(p: Vec3) {
    const v = vec().copy(p).project(this.camera);
    return {
      x: (v.x + 1) * 50,
      y: (1 - v.y) * 50,
      inView: v.z > 0 && v.z < 1 && Math.max(Math.abs(v.x), Math.abs(v.y)) < 0.96,
    };
  }
  frame(state: GameState, stats: PlayerStats, tank: string[] | null, dt: number) {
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
      sway = state.settings.reducedMotion ? 0 : 1;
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
      this.shot = 0;
      this.mode = mode;
    }
    this.ocean.sky.visible = this.boat.visible = !under;
    this.line.root.visible = boat;
    this.diver.root.visible = dive;
    this.school.object.visible = dive && depth < 44 && this.level !== 0;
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
    this.shot -= dt;
    if (this.shot <= 0) {
      this.net.visible = this.ray.visible = false;
    } else this.net.scale.setScalar((0.34 - this.shot) * 4);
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
    if (!under) this.fog.color.set(0x88bdd4).lerp(new T.Color(0x567394), rain ? 0.7 : 1 - day);
    this.fog.density = under ? 0.038 + 0.016 * deep : rain ? 0.024 : 0.013;
    this.scene.background = this.fog.color;
    u.waterFog.value.copy(this.fog.color);
    this.fill.color.set(under ? 0xb7f7ff : 0xfff6f0);
    this.fill.groundColor.set(under ? 0x468caf : 0x9ababd);
    this.scene.environmentIntensity = under ? 0.135 : 0.18 + 0.47 * day;
    this.renderer.shadowMap.needsUpdate = true;
    this.sun.target.position.set(0, 1, 0);
    if (under) this.sun.target.position.copy(dive && p ? p.position : vec(0, -7, -4));
    this.sun.position.copy(this.sun.target.position).add(under ? vec(7, 20, -5) : vec(15, 11, 6));
    this.sun.color.set(under ? 0xfff5da : 0x92bfff);
    if (under)
      this.sun.color
        .lerp(kelp, deep * 0.55)
        .lerp(new T.Color(0xb6ffd6), forest)
        .lerp(new T.Color(0xff8956), thermal)
        .lerp(new T.Color(0x659bff), midnight);
    if (!under)
      this.sun.color
        .lerp(new T.Color(0xffedc6), day)
        .lerp(new T.Color(0xff9760), u.dusk.value * 0.85);
    this.fill.intensity = under ? 0.58 + forest * 0.68 + fx.light.value * 0.46 : 0.21 + day * 0.53;
    this.sun.intensity = under
      ? 0.63 + fx.light.value * 4.05 + forest * 0.83
      : 0.36 + day * (rain ? 1.21 : 3.48);
    u.projection.value.set(boat ? 0.527 : 0.596, boat ? 0.091 : 0.027);
    const height = (x: number, z: number) => waterLevel(x, z, t, u.rain.value);
    this.buoyancy.update(dt, height);
    const { roll, pitch, y } = this.buoyancy;
    this.boat.position.y = y;
    this.boat.rotation.set(roll * sway, 0, pitch * sway);
    u.hullY.value = y;
    u.splash.value = 0;
    const cam = this.camera;
    this.pool.begin();
    updateFishTime(t);
    if (dive && p && exp) {
      this.diver.update(p, dt, stats.lamp);
      const dir = vec().copy(direction(p.yaw, p.pitch));
      cam.position.copy(p.position).addScaledVector(dir, -4.15);
      cam.position.add(vec(1.27 - 0.64 * portrait, 0.8, 0).applyAxisAngle(vec(0, 1, 0), p.yaw));
      cam.position.y = clamp(cam.position.y, -100.6, -0.38);
      cam.lookAt(
        vec()
          .copy(p.position)
          .addScaledVector(dir, 5.2)
          .add(vec(0, -0.29, 0)),
      );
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
      this.school.object.position.set(-4, deep > 0.5 ? -32 : -4.5, -12);
      if (this.school.object.visible) this.school.update(t, dt);
      for (const f of [...exp.fish, ...exp.predators]) {
        const d = distance(f.position, p.position);
        if (d > [19, 26, 32][this.level]) continue;
        this.bounds.center.copy(f.position);
        if (!this.view.intersectsSphere(this.bounds)) continue;
        const id =
          'speciesId' in f
            ? f.speciesId
            : f.kind === 'territorial'
              ? 'shark'
              : f.kind === 'stalker'
                ? 'barracuda-ghost'
                : 'eel';
        const model = this.pool.get(id);
        const size = SPECIES[id]?.size[1];
        model.position.copy(f.position);
        model.scale.setScalar(
          size ? Math.min(2.88, 0.66 + size * 0.009) : id === 'shark' ? 3.42 : 2.81,
        );
        model.rotation.set(0, f.yaw + Math.PI / 2, clamp(f.velocity.y * 0.22, -0.62, 0.62), 'YXZ');
        if (d > 12 && this.level < 2) model.children.forEach((child, i) => (child.visible = i < 2));
        else model.children.forEach((child) => (child.visible = true));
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
        const moving = vec(2.6 * Math.cos(a), 0.19 * Math.cos(a), -0.95 * Math.sin(a));
        m.position.set(
          -0.45 + 2.6 * Math.sin(a),
          -6 + ((i % 4) - 1.5) * 0.74 + 0.18 * Math.sin(a),
          -7 + Math.cos(a) - i * 0.17,
        );
        m.quaternion.setFromUnitVectors(forward, moving.normalize());
        m.scale.setScalar(1.42);
      });
    } else if (boat && exp) {
      cam.position.set(5.02 + portrait * 6.8, 2.72 + portrait * 3.35, 7.64 + portrait * 1.8);
      const focus = vec(3.4 - portrait * 0.28, 1.66 - portrait * 2.23, -0.42);
      // A tall screen needs enough horizontal space for the stern and the cast.
      const framing = clamp(0.53 / cam.aspect, 1, 1.45);
      if (framing > 1) cam.position.sub(focus).multiplyScalar(framing).add(focus);
      cam.lookAt(focus);
      this.line.update(t, exp.rod, height, dt, this.boat);
      u.bob.value.copy(this.line.bob.position);
      u.splash.value = ['waiting', 'bite', 'reeling'].includes(exp.rod.phase) ? 1 : 0;
      if (exp.rod.phase === 'landed' && exp.rod.result) {
        const prize = this.pool.get(exp.rod.result.speciesId);
        prize.position.copy(this.line.bob.position);
        prize.position.y -= 0.44;
        prize.rotation.set(0, 0.15 * Math.cos(t * 5), 1.3 + 0.23 * Math.sin(6 * t));
        prize.scale.setScalar(1.13);
      }
    } else {
      cam.position.set(3.95 + Math.sin(t * 0.12) * 0.36 * sway, 2.86, 10.45);
      cam.lookAt(-3.23 + portrait * 3.23, 2.09, -0.44);
    }
    this.pool.end();
    this.drifts.tick(t, dt, cam.position, this.diver, under, rain, this.level);
    if (!under) this.ocean.reflect(this.renderer, this.scene, cam);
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
