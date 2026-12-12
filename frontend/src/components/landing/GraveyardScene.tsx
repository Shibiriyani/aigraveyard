"use client";

/**
 * The landing page's 3D hero: the fictional sample portfolio as a graveyard of arch headstones.
 * Bets that pay back within five years stand upright under a column of indigo light whose height is
 * proportional to their 5-year NPV; bets that never pay back lean, sink and crack, tinted coral.
 * Each stone is inscribed with its initiative's name and verdict. Data: SAMPLE (the engine's results).
 * Decorative for assistive tech: the survival curve below gives the same information as text.
 */
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { money } from "@/lib/format";
import { SAMPLE } from "./SurvivalCurve";

type Palette = { dark: boolean; page: string; stone: string; ink: string; indigo: string; coral: string; grid: string; moon: string };

function readPalette(): Palette {
  const css = getComputedStyle(document.documentElement);
  const v = (n: string) => css.getPropertyValue(n).trim() || "#000000";
  const dark = document.documentElement.dataset.theme !== "light";
  return {
    dark, page: v("--page"), indigo: v("--series-1"), coral: v("--coral"), grid: v("--rule-strong"),
    stone: dark ? "#4a5068" : "#d3d6de", ink: dark ? "#0d1124" : "#3a4258", moon: dark ? "#b9c4ff" : "#ffffff",
  };
}

/* ---------- procedural textures (drawn once on a canvas) ---------- */

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, color = true) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// Speckled stone, used as a colour map (multiplied with the stone colour) and as a roughness map.
function stoneTexture(seed: number) {
  let s = seed * 9301 + 49297;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  return canvasTexture(256, 256, (g) => {
    g.fillStyle = "#d9d9d9"; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) {
      const v = 150 + Math.floor(rnd() * 105);
      g.fillStyle = `rgba(${v},${v},${v},${0.25 + rnd() * 0.5})`;
      const r = rnd() * 2.2;
      g.beginPath(); g.arc(rnd() * 256, rnd() * 256, r, 0, Math.PI * 2); g.fill();
    }
    for (let i = 0; i < 7; i++) { // faint weathering streaks
      g.strokeStyle = `rgba(120,120,120,${0.08 + rnd() * 0.1})`; g.lineWidth = 1 + rnd() * 3;
      g.beginPath(); const x = rnd() * 256; g.moveTo(x, 0); g.bezierCurveTo(x + rnd() * 30 - 15, 90, x + rnd() * 30 - 15, 170, x + rnd() * 40 - 20, 256); g.stroke();
    }
  });
}

const gradientTexture = () => canvasTexture(4, 256, (g) => {
  const gr = g.createLinearGradient(0, 256, 0, 0);
  gr.addColorStop(0, "rgba(255,255,255,0.95)"); gr.addColorStop(0.35, "rgba(255,255,255,0.45)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
}, false);

const radialTexture = () => canvasTexture(128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.35, "rgba(255,255,255,0.45)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
}, false);

// The stone's face: a carved arch mark, the initiative's name and its verdict, and a crack if it never pays back.
function inscription(name: string, verdict: string, pays: boolean, pal: Palette) {
  return canvasTexture(512, 640, (g) => {
    const carve = (draw: () => void) => { // engraved: a light lower edge under a dark cut
      g.save(); g.translate(0, 4); g.fillStyle = g.strokeStyle = pal.dark ? "rgba(255,255,255,0.28)" : "rgba(255,255,255,0.85)"; draw(); g.restore();
      g.save(); g.fillStyle = g.strokeStyle = pal.ink; draw(); g.restore();
    };
    g.lineCap = "round";
    carve(() => { // arch mark
      g.lineWidth = 9; g.beginPath(); g.moveTo(216, 170); g.lineTo(216, 120); g.arc(256, 120, 40, Math.PI, 0); g.lineTo(296, 170); g.stroke();
      g.beginPath(); g.moveTo(216, 138); g.lineTo(296, 138); g.stroke();
    });
    const words = name.split(" ");
    const lines: string[] = []; let line = "";
    g.font = "700 64px 'Figtree Variable', system-ui, sans-serif";
    for (const w of words) { const t = line ? `${line} ${w}` : w; if (g.measureText(t).width > 420 && line) { lines.push(line); line = w; } else line = t; }
    lines.push(line);
    g.textAlign = "center";
    carve(() => lines.forEach((l, i) => g.fillText(l, 256, 268 + i * 72)));
    const y = 268 + lines.length * 72 + 30;
    carve(() => { g.fillRect(206, y - 22, 100, 4); });
    g.font = "600 50px 'Figtree Variable', system-ui, sans-serif";
    carve(() => g.fillText(verdict, 256, y + 40));
    if (!pays) { // a crack running down the face
      g.strokeStyle = pal.ink; g.lineWidth = 6; g.beginPath();
      g.moveTo(330, 40); g.lineTo(300, 150); g.lineTo(338, 230); g.lineTo(296, 360); g.lineTo(326, 470); g.lineTo(300, 640); g.stroke();
    }
  });
}

/* ---------- scene pieces ---------- */

function archShape() {
  const s = new THREE.Shape();
  s.moveTo(-0.5, 0); s.lineTo(0.5, 0); s.lineTo(0.5, 0.8);
  s.absarc(0, 0.8, 0.5, 0, Math.PI, false);
  s.lineTo(-0.5, 0);
  return s;
}

const SLOTS: [number, number][] = [[-1.6, 0.6], [0.4, 0.2], [2.4, 0.7], [4.4, -0.6], [1.4, -2.2], [-3.4, -1.6], [3.6, -3.4], [-1.0, -3.6]];
const MAX_NPV = Math.max(...SAMPLE.map((s) => s.npv));

type Shared = { arch: THREE.ExtrudeGeometry; face: THREE.ShapeGeometry; grad: THREE.Texture; radial: THREE.Texture };

function Stone({ i, shared, pal, hovered, setHovered, reduced }: {
  i: number; shared: Shared; pal: Palette; hovered: number | null; setHovered: (i: number | null) => void; reduced: boolean;
}) {
  const s = SAMPLE[i];
  const pays = s.payback != null && s.payback <= 5;
  const [sx, z] = SLOTS[i];
  const x = sx * 0.76;
  const isHover = hovered === i;
  const body = useRef<THREE.Group>(null);
  const beam = useRef<THREE.Group>(null);
  const grow = useRef(reduced ? 1 : 0);
  const beamH = pays && s.npv > 0 ? 0.4 + (s.npv / MAX_NPV) * 1.85 : 0;

  const tex = useMemo(() => stoneTexture(i + 1), [i]);
  const face = useMemo(() => inscription(s.name, s.verdict, pays, pal), [s.name, s.verdict, pays, pal]);
  useEffect(() => () => { tex.dispose(); face.dispose(); }, [tex, face]);

  // Additive light only works on a dark background; on the light theme the glow is painted in indigo instead.
  const glow = pal.dark ? THREE.AdditiveBlending : THREE.NormalBlending;
  const tint = pays ? pal.stone : new THREE.Color(pal.stone).lerp(new THREE.Color(pal.coral), 0.32).getStyle();

  useFrame((_, dt) => {
    grow.current = reduced ? 1 : Math.min(1, grow.current + dt / 2.2);
    if (beam.current) {
      const k = 1 - Math.pow(1 - Math.max(0, Math.min(1, grow.current * 1.5 - 0.35 - i * 0.06)), 3);
      beam.current.scale.y = Math.max(0.0001, k);
    }
    if (body.current) { // hovered stones lift a little
      const target = isHover ? 0.08 : 0;
      body.current.position.y += (target - body.current.position.y) * Math.min(1, dt * 10);
    }
  });

  const lean: [number, number, number] = pays ? [0, (i % 2 ? -1 : 1) * 0.08, 0] : [-0.14, (i % 2 ? 1 : -1) * 0.18, (i % 2 ? 1 : -1) * 0.2];

  return (
    <group position={[x, pays ? 0 : -0.24, z]}>
      {/* ground light: indigo for survivors, a faint coral stain for the rest */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0.2]}>
        <planeGeometry args={[pays ? 2.6 : 1.8, pays ? 2.6 : 1.8]} />
        <meshBasicMaterial map={shared.radial} color={pays ? pal.indigo : pal.coral} transparent opacity={(pays ? (isHover ? 0.55 : 0.32) : 0.16) * (pal.dark ? 1 : 0.6)}
          blending={glow} depthWrite={false} toneMapped={false} />
      </mesh>
      <group rotation={lean}>
        <group ref={body}>
          {/* plinth */}
          <mesh position={[0, 0.07, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.32, 0.14, 0.56]} />
            <meshStandardMaterial color={tint} map={tex} roughness={0.95} />
          </mesh>
          <group position={[0, 0.14, 0]}>
            <mesh geometry={shared.arch} castShadow receiveShadow
              onPointerOver={(e) => { e.stopPropagation(); setHovered(i); document.body.style.cursor = "pointer"; }}
              onPointerOut={() => { setHovered(null); document.body.style.cursor = ""; }}
              onClick={(e) => { e.stopPropagation(); setHovered(i); }}>
              <meshStandardMaterial color={tint} map={tex} roughnessMap={tex} roughness={0.9} metalness={0.02}
                emissive={pays ? pal.indigo : pal.coral} emissiveIntensity={isHover ? 0.22 : 0.03} />
            </mesh>
            <mesh geometry={shared.face} position={[0, 0, 0.179]}>
              <meshStandardMaterial map={face} transparent roughness={1} depthWrite={false} polygonOffset polygonOffsetFactor={-2}
                emissive={pays ? pal.indigo : pal.coral} emissiveMap={face} emissiveIntensity={isHover ? 0.35 : 0} />
            </mesh>
          </group>
        </group>
      </group>
      {beamH > 0 && (
        <group ref={beam} position={[0, 1.6, 0]}>
          {/* soft column of light */}
          <mesh position={[0, beamH / 2, 0]}>
            <cylinderGeometry args={[0.16, 0.3, beamH, 32, 1, true]} />
            <meshBasicMaterial map={shared.grad} color={pal.indigo} transparent opacity={(isHover ? 0.85 : 0.45) * (pal.dark ? 1 : 0.7)} side={THREE.DoubleSide}
              blending={glow} depthWrite={false} toneMapped={false} />
          </mesh>
          {/* bright core */}
          <mesh position={[0, beamH / 2, 0]}>
            <cylinderGeometry args={[0.022, 0.04, beamH, 12, 1, true]} />
            <meshBasicMaterial map={shared.grad} color={pal.dark ? pal.moon : pal.indigo} transparent opacity={0.9} blending={glow} depthWrite={false} toneMapped={false} />
          </mesh>
          {/* glow at the top */}
          <sprite position={[0, beamH, 0]} scale={isHover ? [1.3, 1.3, 1] : [0.95, 0.95, 1]}>
            <spriteMaterial map={shared.radial} color={pal.indigo} transparent opacity={pal.dark ? 0.85 : 0.45} blending={glow} depthWrite={false} toneMapped={false} />
          </sprite>
          <pointLight position={[0, 0.2, 0.6]} color={pal.indigo} intensity={isHover ? 4 : 1.4} distance={3} decay={1.6} />
        </group>
      )}
    </group>
  );
}

function Motes({ color, radial, reduced, count, additive }: { color: string; radial: THREE.Texture; reduced: boolean; count: number; additive: boolean }) {
  const ref = useRef<THREE.Points>(null);
  const positions = useMemo(() => {
    const a = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) { a[i * 3] = (Math.random() - 0.5) * 18; a[i * 3 + 1] = Math.random() * 5.5; a[i * 3 + 2] = -Math.random() * 8 + 2; }
    return a;
  }, [count]);
  useFrame((_, dt) => {
    if (reduced || !ref.current) return;
    const p = ref.current.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < count; i++) {
      let y = p.getY(i) + dt * (0.1 + (i % 7) * 0.025);
      if (y > 5.5) y = 0;
      p.setY(i, y);
      p.setX(i, p.getX(i) + Math.sin(y * 1.7 + i) * dt * 0.06);
    }
    p.needsUpdate = true;
  });
  return (
    <points ref={ref}>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[positions, 3]} /></bufferGeometry>
      <pointsMaterial map={radial} color={color} size={0.12} transparent opacity={0.9} sizeAttenuation depthWrite={false}
        blending={additive ? THREE.AdditiveBlending : THREE.NormalBlending} toneMapped={false} />
    </points>
  );
}

// Low mist drifting across the ground.
function Mist({ radial, color, reduced }: { radial: THREE.Texture; color: string; reduced: boolean }) {
  const ref = useRef<THREE.Group>(null);
  const puffs = useMemo(() => Array.from({ length: 9 }, (_, i) => ({ x: (i - 4) * 2.6 + Math.sin(i * 7) * 0.8, z: -1 - (i % 3) * 1.8, s: 4 + (i % 4) * 1.2, v: 0.05 + (i % 3) * 0.025 })), []);
  useFrame((_, dt) => {
    if (reduced || !ref.current) return;
    ref.current.children.forEach((c, i) => { c.position.x += puffs[i].v * dt; if (c.position.x > 12) c.position.x = -12; });
  });
  return (
    <group ref={ref}>
      {puffs.map((p, i) => (
        <sprite key={i} position={[p.x, 0.35, p.z]} scale={[p.s, p.s * 0.32, 1]}>
          <spriteMaterial map={radial} color={color} transparent opacity={0.11} depthWrite={false} toneMapped={false} />
        </sprite>
      ))}
    </group>
  );
}

// Camera: glides down into the graveyard on load, then follows the pointer with a slow sway.
function Rig({ reduced, baseZ }: { reduced: boolean; baseZ: number }) {
  const { camera, pointer } = useThree();
  const target = useMemo(() => new THREE.Vector3(0.6, 1.1, -1.4), []);
  const start = useRef<number | null>(null);
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (start.current == null) start.current = t;
    const k = reduced ? 1 : Math.min(1, (t - start.current) / 2.6);
    const e = 1 - Math.pow(1 - k, 3);
    const introZ = baseZ + (1 - e) * 6, introY = 2.6 + (1 - e) * 3.2;
    const sway = reduced ? 0 : Math.sin(t * 0.12) * 0.6;
    camera.position.x += (pointer.x * 1.0 * e + sway * e - camera.position.x) * 0.05;
    camera.position.y += (introY + pointer.y * 0.45 * e - camera.position.y) * 0.08;
    camera.position.z += (introZ - camera.position.z) * 0.08;
    camera.lookAt(target);
  });
  return null;
}

function Scene({ pal, hovered, setHovered, offsetX, reduced, wide }: {
  pal: Palette; hovered: number | null; setHovered: (i: number | null) => void; offsetX: number; reduced: boolean; wide: boolean;
}) {
  const shared = useMemo<Shared>(() => {
    const shape = archShape();
    const arch = new THREE.ExtrudeGeometry(shape, { depth: 0.26, bevelEnabled: true, bevelThickness: 0.045, bevelSize: 0.045, bevelSegments: 4, curveSegments: 40 });
    arch.translate(0, 0, -0.13);
    const face = new THREE.ShapeGeometry(shape, 40);
    // map the face texture across the arch's bounds (x -0.5..0.5, y 0..1.3)
    const uv = face.attributes.uv as THREE.BufferAttribute, pos = face.attributes.position as THREE.BufferAttribute;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, pos.getX(k) + 0.5, pos.getY(k) / 1.3);
    face.scale(0.9, 0.9, 1); face.translate(0, 0.06, 0);
    return { arch, face, grad: gradientTexture(), radial: radialTexture() };
  }, []);
  useEffect(() => () => { shared.arch.dispose(); shared.face.dispose(); shared.grad.dispose(); shared.radial.dispose(); }, [shared]);

  return (
    <>
      <color attach="background" args={[pal.page]} />
      <fog attach="fog" args={[pal.page, 8, 21]} />
      <hemisphereLight args={[pal.moon, pal.page, pal.dark ? 0.45 : 0.9]} />
      <directionalLight position={[-5, 7, 6]} intensity={pal.dark ? 1.3 : 1.8} castShadow
        shadow-mapSize={[1024, 1024]} shadow-camera-left={-10} shadow-camera-right={10} shadow-camera-top={8} shadow-camera-bottom={-6} shadow-bias={-0.0005} />
      {/* moonlight from behind: rims the stones' silhouettes */}
      <directionalLight position={[3, 5, -9]} intensity={pal.dark ? 1.6 : 0.8} color={pal.moon} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.001, -2]} onPointerOver={() => setHovered(null)}>
        <planeGeometry args={[70, 70]} />
        <meshBasicMaterial color={pal.page} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.001, -2]} receiveShadow>
        <planeGeometry args={[70, 70]} />
        <shadowMaterial opacity={pal.dark ? 0.45 : 0.18} />
      </mesh>
      <gridHelper args={[44, 44, pal.grid, pal.grid]} position={[0, 0.002, -2]} />
      <group position={[offsetX, 0, 0]}>
        {SAMPLE.map((_, i) => <Stone key={i} i={i} shared={shared} pal={pal} hovered={hovered} setHovered={setHovered} reduced={reduced} />)}
      </group>
      <Mist radial={shared.radial} color={pal.dark ? pal.moon : "#ffffff"} reduced={reduced} />
      <Motes color={pal.indigo} radial={shared.radial} reduced={reduced} count={wide ? 220 : 110} additive={pal.dark} />
      <Rig reduced={reduced} baseZ={wide ? 12 : 9.5} />
    </>
  );
}

function webglAvailable() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch { return false; }
}

export default function GraveyardScene({ className }: { className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [ok, setOk] = useState(false);
  const [pal, setPal] = useState<Palette | null>(null);
  const [visible, setVisible] = useState(true);
  const [hovered, setHovered] = useState<number | null>(null);
  const [reduced, setReduced] = useState(false);
  const [wide, setWide] = useState(true);

  useEffect(() => {
    setOk(webglAvailable());
    setReduced(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    // Inscriptions are drawn with the page's font, so wait for it before the first draw.
    document.fonts.ready.then(() => setPal(readPalette()));
    const mo = new MutationObserver(() => setPal(readPalette()));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const mq = window.matchMedia("(min-width: 1024px)");
    const onMq = () => setWide(mq.matches);
    onMq(); mq.addEventListener("change", onMq);
    return () => { mo.disconnect(); mq.removeEventListener("change", onMq); document.body.style.cursor = ""; };
  }, []);

  // Pause rendering while the hero is scrolled out of view.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.02 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const s = hovered != null ? SAMPLE[hovered] : null;

  return (
    <div ref={box} className={className} aria-hidden>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[1] h-32 bg-gradient-to-b from-transparent to-page" />
      {ok && pal && (
        <Canvas shadows="soft" dpr={[1, 2]} camera={{ position: [0, 5.8, (wide ? 12 : 9.5) + 6], fov: wide ? 36 : 46 }}
          frameloop={visible ? (reduced ? "demand" : "always") : "never"}
          gl={{ antialias: true, powerPreference: "high-performance", toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: pal.dark ? 1.15 : 1.0 }}
          onPointerMissed={() => setHovered(null)} style={{ touchAction: "pan-y" }}>
          <Scene pal={pal} hovered={hovered} setHovered={setHovered} offsetX={wide ? 4.5 : 0} reduced={reduced} wide={wide} />
        </Canvas>
      )}
      {s && (
        <div className="pointer-events-none absolute right-4 bottom-4 z-[2] flex max-w-[18rem] flex-col gap-0.5 rounded-[12px] border border-rule bg-panel/90 px-3.5 py-2.5 text-[13px] backdrop-blur sm:right-8 sm:bottom-8">
          <span className="font-medium">{s.name}</span>
          <span className="text-ink-2">{s.verdict} · NPV {money(s.npv, { compact: true })}</span>
        </div>
      )}
    </div>
  );
}
