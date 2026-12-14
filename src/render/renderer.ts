import * as T from "three";
import { SPECIES } from "../core/fish";
import type {
  GameState,
  PlayerStats,
  Vec3,
  Quality,
  GameEvent,
} from "../core/types";
import { distance, direction, clamp } from "../core/world";
import { vec, dispose } from "./shapes";
import { Ocean, Look } from "./ocean";
import { coast, vessel, FishingLine } from "./coast";
import { Diver, reef, Drifts } from "./dive";
import { makeFish, makeSchool, updateFishTime } from "./fish";

const forward = vec(1, 0, 0);
const fogDay = new T.Color(0x1d9fad),
  fogNight = new T.Color(0x124360),
  abyss = new T.Color(0x182557);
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
      models.push(model);
      this.root.add(model);
    }
    const model = models[index];
    model.visible = true;
    return model;
  }
  end() {
    for (const [id, models] of this.groups) {
      for (let i = this.counts.get(id) ?? 0; i < models.length; i++)
        models[i].visible = false;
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
  private renderer: T.WebGLRenderer;
  private look: Look;
  private camera = new T.PerspectiveCamera(52, 1, 0.055, 180);
  private scene = new T.Scene();
  private ocean = new Ocean();
  private fog = new T.FogExp2(0x8ed3e6, 0.012);
  private sun = new T.DirectionalLight(0xffe6b3, 2.5);
  private fill = new T.HemisphereLight(0xd4f6ff, 0xfec08e, 1.7);
  private boat = vessel();
  private dock = coast();
  private line = new FishingLine();
  private diver = new Diver();
  private reef?: T.Group;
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
  private mode = "";
  private level = 1;
  private requested: Quality = "auto";
  private frames = 0;
  private elapsed = 0;
  private size = "";
  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new T.WebGLRenderer({
      canvas,
      powerPreference: "high-performance",
    });
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.look = new Look(this.renderer);
    this.scene.fog = this.fog;
    this.sun.position.set(9, 12, 4);
    this.scene.add(
      this.ocean.sky,
      this.ocean.sea,
      this.sun,
      this.fill,
      this.dock,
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
      this.level = requested === "auto" ? 1 : tiers[requested];
      this.elapsed = this.frames = 0;
    }
    if (requested === "auto" && dt > 0) {
      this.frames++;
      this.elapsed += dt;
      if (this.elapsed > 4) {
        const fps = this.frames / this.elapsed;
        this.level = clamp(
          this.level + (fps < 43 ? -1 : fps > 58 ? 1 : 0),
          0,
          2,
        );
        this.elapsed = this.frames = 0;
      }
    }
    const size = [innerWidth, innerHeight, this.level, devicePixelRatio].join(
      "/",
    );
    if (size === this.size) return;
    this.size = size;
    const dpr = Math.min(devicePixelRatio, [0.72, 1, 1.5][this.level]);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
    this.look.resize(
      this.renderer.domElement.width,
      this.renderer.domElement.height,
    );
    this.look.uniforms.quality.value = [3, 7, 12][this.level];
  }
  event(e: GameEvent) {
    if (e.type === "damage") this.look.uniforms.damage.value = 1;
    if (e.type === "catch") this.look.uniforms.flash.value = 0.9;
    if (
      e.position &&
      ["damage", "repel", "dodge", "distract", "catch"].includes(e.type)
    )
      this.drifts.burst(e.position, 30);
    if (e.type === "shot" && e.target) {
      const a = this.diver.root.localToWorld(vec(0.33, -0.1, -0.66));
      this.ray.geometry.setFromPoints([a, vec().copy(e.target)]);
      this.net.position.copy(e.target);
      this.net.visible = e.weapon === "net";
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
      inView:
        v.z > 0 && v.z < 1 && Math.max(Math.abs(v.x), Math.abs(v.y)) < 0.96,
    };
  }
  frame(
    state: GameState,
    stats: PlayerStats,
    tank: string[] | null,
    dt: number,
  ) {
    this.adapt(state.settings.quality, dt);
    const dive = state.scene === "dive",
      boat = state.scene === "boat",
      under = dive || !!tank;
    const mode = tank ? "tank" : state.scene;
    const exp = state.expedition,
      p = exp?.player;
    const fx = this.look.uniforms,
      u = this.ocean.uniforms;
    const t = (this.t += dt),
      sway = state.settings.reducedMotion ? 0 : 1;
    const depth = dive && p ? -p.position.y : 0,
      deep = T.MathUtils.smoothstep(depth, 14, 29);
    const rain = !tank && (exp?.weather ?? state.forecast) === "rain";
    const day = tank
      ? 1
      : T.MathUtils.smoothstep(
          Math.sin((((exp?.hour ?? 10) - 6) * Math.PI) / 12),
          -0.26,
          0.21,
        );
    if (this.mode !== mode) {
      if (under && !this.reef) {
        this.reef = reef();
        this.scene.add(this.reef);
      }
      if (this.mode === "dive" || dive) fx.dive.value = 0.94;
      if (!under) {
        this.pool.clear();
        this.scene.add(this.pool.root);
      }
      this.shot = 0;
      this.mode = mode;
      this.camera.fov = dive ? 66 : boat ? 52 : 46;
      this.camera.updateProjectionMatrix();
    }
    this.dock.visible = this.ocean.sky.visible = this.boat.visible = !under;
    this.line.root.visible = boat;
    this.diver.root.visible = dive;
    this.school.object.visible = dive && this.level !== 0;
    if (this.reef) this.reef.visible = under;
    u.time.value = fx.time.value = t;
    u.day.value = day;
    u.rain.value = Number(rain);
    u.under.value = fx.under.value = Number(under);
    fx.light.value =
      (0.28 + day * 0.72) * (1 - 0.84 * deep) * (rain ? 0.68 : 1);
    fx.damage.value = Math.max(0, fx.damage.value - dt * 1.9);
    fx.flash.value = Math.max(0, fx.flash.value - dt * 3);
    fx.dive.value = Math.max(0, fx.dive.value - dt * 1.65);
    this.shot -= dt;
    if (this.shot <= 0) {
      this.net.visible = this.ray.visible = false;
    } else this.net.scale.setScalar((0.34 - this.shot) * 4);
    this.fog.color.copy(fogNight).lerp(fogDay, day).lerp(abyss, deep);
    if (!under)
      this.fog.color
        .set(0xffedd2)
        .lerp(new T.Color(0x567394), rain ? 0.7 : 1 - day);
    this.fog.density = under ? 0.051 + 0.012 * deep : rain ? 0.024 : 0.013;
    this.scene.background = this.fog.color;
    u.waterFog.value.copy(this.fog.color);
    this.fill.color.set(under ? 0xb7f7ff : 0xfff6f0);
    this.fill.groundColor.set(under ? 0x468caf : 0x9ababd);
    this.fill.intensity = under
      ? 1.55 + fx.light.value * 0.82
      : 0.74 + day * 1.11;
    this.sun.intensity = under
      ? 1.1 + fx.light.value * 1.7
      : 0.25 + day * (rain ? 1 : 2.33);
    this.boat.position.y = Math.sin(t * 1.6) * 0.073 * sway;
    this.boat.rotation.set(
      Math.cos(t * 1.7) * 0.024 * sway,
      0,
      Math.sin(t * 1.6) * 0.018 * sway,
    );
    const cam = this.camera;
    this.pool.begin();
    updateFishTime(t);
    if (dive && p && exp) {
      this.diver.update(p, dt, stats.lamp);
      const dir = vec().copy(direction(p.yaw, p.pitch));
      cam.position.copy(p.position).addScaledVector(dir, -3.05);
      cam.position.add(vec(0.57, 0.57, 0).applyAxisAngle(vec(0, 1, 0), p.yaw));
      cam.position.y = clamp(cam.position.y, -44.6, -0.38);
      cam.lookAt(vec().copy(p.position).addScaledVector(dir, 5.2));
      this.school.object.position.set(-4, deep > 0.5 ? -32 : -4.5, -12);
      this.school.update(t, dt);
      for (const f of [...exp.fish, ...exp.predators]) {
        const d = distance(f.position, p.position);
        if (d > [19, 26, 32][this.level]) continue;
        const id =
          "speciesId" in f
            ? f.speciesId
            : f.kind === "territorial"
              ? "shark"
              : "eel";
        const model = this.pool.get(id);
        const size = SPECIES[id]?.size[1];
        model.position.copy(f.position);
        model.scale.setScalar(
          size
            ? Math.min(2.55, 0.5 + size * 0.008)
            : id === "shark"
              ? 3.42
              : 2.81,
        );
        model.rotation.set(
          0,
          f.yaw + Math.PI / 2,
          clamp(f.velocity.y * 0.22, -0.62, 0.62),
          "YXZ",
        );
        if (d > 12 && this.level < 2)
          model.children.forEach((child, i) => (child.visible = i < 2));
        else model.children.forEach((child) => (child.visible = true));
      }
      if (exp.distraction) this.drifts.burst(exp.distraction.position, 2);
    } else if (tank) {
      cam.position.set(2, -6, -1);
      cam.lookAt(2, -6, -8);
      tank.forEach((id, i) => {
        const m = this.pool.get(id),
          a = t * 0.42 + i * 2.4;
        const moving = vec(
          2.6 * Math.cos(a),
          0.19 * Math.cos(a),
          -0.95 * Math.sin(a),
        );
        m.position.set(
          -0.45 + 2.6 * Math.sin(a),
          -6 + ((i % 4) - 1.5) * 0.74 + 0.18 * Math.sin(a),
          -7 + Math.cos(a) - i * 0.17,
        );
        m.quaternion.setFromUnitVectors(forward, moving.normalize());
        m.scale.setScalar(1.42);
      });
    } else if (boat && exp) {
      cam.position.set(4.8, 2.88, 7.14);
      cam.lookAt(3.4, 1.15, -0.42);
      this.line.update(t, exp.rod);
      if (exp.rod.phase === "landed" && exp.rod.result) {
        const prize = this.pool.get(exp.rod.result.speciesId);
        prize.position.copy(this.line.bob.position);
        prize.position.y -= 0.44;
        prize.rotation.set(
          0,
          0.15 * Math.cos(t * 5),
          1.3 + 0.23 * Math.sin(6 * t),
        );
        prize.scale.setScalar(1.13);
      }
    } else {
      cam.position.set(3.95 + Math.sin(t * 0.12) * 0.36 * sway, 3.02, 9.8);
      cam.lookAt(2.97, 1.65, -0.44);
    }
    this.pool.end();
    this.drifts.tick(t, dt, cam.position, this.diver, under, rain, this.level);
    this.look.draw(this.scene, cam);
  }
  destroy() {
    dispose(this.scene);
    dispose(this.look.scene);
    this.look.target.dispose();
    this.renderer.dispose();
  }
}
