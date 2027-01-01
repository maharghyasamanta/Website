/**
 * Backdrop-matched PMREM environment maps for photo-real Holo Skins so every
 * metallic rim, glass raindrop, condensation bead, slice pulp, and ceramic cup
 * reflects the same world lighting as its sky/window backdrop.
 */
import * as THREE from 'three';

export type SkinBackdropEnvKind = 'beverageStudio' | 'nagpur' | 'roast' | 'cafe' | 'orchard' | 'dum' | 'bamboo' | 'dynasty' | 'glacial' | 'emerald' | 'momoPlate' | 'darjeelingStudio' | 'spirit';

export interface BackdropEnvHandle {
  texture: THREE.Texture;
  dispose: () => void;
}

export function createBackdropPMREM(
  renderer: THREE.WebGLRenderer,
  kind: SkinBackdropEnvKind
): BackdropEnvHandle {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  const addPanel = (
    w: number,
    h: number,
    pos: [number, number, number],
    lookAt: [number, number, number],
    colorHex: number,
    intensity: number
  ) => {
    const geo = new THREE.PlaneGeometry(w, h);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(colorHex).multiplyScalar(intensity),
      side: THREE.DoubleSide,
    });
    geos.push(geo);
    mats.push(mat);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(pos[0], pos[1], pos[2]);
    m.lookAt(lookAt[0], lookAt[1], lookAt[2]);
    envScene.add(m);
  };

  const addOrb = (
    radius: number,
    pos: [number, number, number],
    colorHex: number,
    intensity: number
  ) => {
    const geo = new THREE.SphereGeometry(radius, 12, 10);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(colorHex).multiplyScalar(intensity),
    });
    geos.push(geo);
    mats.push(mat);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(pos[0], pos[1], pos[2]);
    envScene.add(m);
  };

  if (kind === 'nagpur') {
    envScene.background = new THREE.Color('#271c15');
    // Golden-hour sky dome + warm cream horizon behind the orchard crate
    addPanel(20, 9, [0, 3.5, -9], [0, 1, 0], 0xf59e0b, 1.35);
    addPanel(20, 6, [0, 7.5, 0], [0, 0, 0], 0x3b4a3c, 0.7);
    addOrb(2.4, [0, 2.6, -7.2], 0xffe4a8, 2.8);
    // Warm left/right golden orchard rim bounce + damp wooden crate floor
    addPanel(6, 10, [-7.5, 1.5, -2.5], [0, 1, 0], 0xffb347, 1.85);
    addPanel(6, 10, [7.5, 1.5, -2.5], [0, 1, 0], 0xffb347, 1.85);
    addPanel(10, 8, [0, 1.8, 8], [0, 1, 0], 0xfff0d4, 0.65);
    addPanel(18, 18, [0, -4.5, 0], [0, 0, 0], 0x3d2614, 0.55);
  } else if (kind === 'roast') {
    envScene.background = new THREE.Color('#140904');
    // Deep espresso chamber + paired amber rim softboxes + dark mahogany counter bounce
    addPanel(18, 10, [0, 2.5, -8], [0, 0, 0], 0x261209, 0.75);
    addPanel(5.5, 11, [-6.8, 1.2, -1.8], [0, 0.5, 0], 0xf59e0b, 2.2);
    addPanel(5.5, 11, [6.8, 1.0, -1.8], [0, 0.5, 0], 0xffb84d, 2.0);
    addPanel(9, 6, [0, 6.8, 2.2], [0, 0, 0], 0xffe6c4, 0.85);
    addPanel(8, 7, [0, 0.6, 7.5], [0, 0, 0], 0x8b4c24, 0.5);
    addPanel(16, 16, [0, -4.2, 0], [0, 0, 0], 0x1b0b04, 0.45);
  } else if (kind === 'orchard') {
    // 'orchard' — 5200K upper-left morning sun + cool zenith sky + citrus foliage + timber bounce
    envScene.background = new THREE.Color('#2d4222');
    addPanel(22, 10, [0, 3.6, -9], [0, 0.8, 0], 0xf7d288, 1.32);
    addPanel(20, 6, [0, 7.8, 0], [0, 0, 0], 0xd4e5f7, 0.88);
    // Upper-left 5200K key sun lobe matching ORCHARD_PHYSICS.sunDir (-0.62, 0.58, 0.52)
    addOrb(2.2, [-5.6, 5.2, 4.7], 0xfff0d8, 2.85);
    addPanel(7, 9, [-6.8, 2.6, 3.5], [0, 0.4, 0], 0xffe4b8, 1.48);
    // Citrus foliage shadow fill + subtle warm mandarin bounce + weathered bark/oak table floor
    addPanel(7, 9, [6.8, 1.8, 1.5], [0, 0.4, 0], 0x4f7a2a, 1.16);
    addPanel(5, 7, [5.4, 0.5, 4.0], [0, 0.2, 0], 0xe8872a, 0.98);
    addPanel(16, 16, [0, -4.4, 0], [0, 0, 0], 0x6f5e48, 0.62);
  } else if (kind === 'dum') {
    // 'dum' — Dark, moody restaurant commercial studio for biryani copper handi & rice:
    // near-black room, two crisp ~3200K rectangular softbox strips left & right, dim cool rim behind, warm table bounce.
    envScene.background = new THREE.Color('#060403');
    // Very dim warm rear shadow wall so metal never goes completely dead while staying deep & dramatic
    addPanel(20, 10, [0, 2.2, -9.5], [0, 0, 0], 0x1a120d, 0.32);
    // Crisp tall ~3200K left & right rectangular softbox strips that wrap cleanly around curved copper
    addPanel(1.9, 9.2, [-5.6, 1.8, 3.2], [0, 0.2, 0], 0xffd2a1, 4.2);
    addPanel(1.4, 8.6, [5.8, 1.6, 2.6], [0, 0.2, 0], 0xffc890, 3.1);
    // Thin vertical front-left specular kicker for rim bevel definition
    addPanel(0.75, 5.2, [-2.4, 4.8, 5.2], [0, 0.0, 0], 0xffe4c4, 1.8);
    // Dim cool rim light strip behind for crisp edge separation on copper & steam
    addPanel(4.8, 2.8, [1.8, 3.6, -7.2], [0, 0.2, 0], 0x8fb4e0, 1.15);
    // Subtle warm wood/copper table under-bounce
    addPanel(14, 14, [0, -4.2, 0], [0, 0, 0], 0x5c2e14, 0.38);
  } else if (kind === 'bamboo') {
    // 'bamboo' — Dark moody warm-brown textured slate tabletop, soft top-left studio light matching product photo
    envScene.background = new THREE.Color('#1d1512');
    addPanel(20, 10, [0, 2.4, -9.2], [0, 0, 0], 0x2d221d, 0.48);
    // Soft directional top-left warm-neutral studio softbox key
    addPanel(5.2, 7.8, [-5.6, 4.8, 3.8], [0, 0.2, 0], 0xffe8cc, 2.75);
    // Muted warm fill right so shadow side of bamboo & momos retains gentle curve
    addPanel(4.5, 6.2, [6.2, 2.2, 2.8], [0, 0.2, 0], 0x7c6452, 0.92);
    // Overhead cool-neutral strip for moist steamed-dough sheen & glossy red chili dip specular
    addPanel(4.0, 4.0, [-1.4, 7.2, 2.2], [0, 0, 0], 0xe6ecf5, 1.15);
    // Subtle dark slate table bounce beneath steamer
    addPanel(14, 14, [0, -4.2, 0], [0, 0, 0], 0x3b2e28, 0.48);
  } else if (kind === 'dynasty') {
    // 'dynasty' — Lantern-lit Chinese night market resolving into a cool Kyoto winter stone garden:
    // ~2700K vermilion-amber lantern reflections left/rear, cool ink-wash blue-grey sky mist,
    // antique gold rim strip, dark lacquer/cedar under-bounce.
    envScene.background = new THREE.Color('#0c121c');
    // Cool ink-wash blue-grey winter sky dome & mist horizon
    addPanel(22, 10, [0, 3.2, -9.6], [0, 0.4, 0], 0x253549, 1.05);
    addPanel(18, 5, [0, 7.8, 0], [0, 0, 0], 0x1b2738, 0.85);
    // Hanging red palace lantern reflection orbs (read crisply across glossy clearcoat lacquer!)
    addOrb(0.95, [-4.2, 3.0, -4.2], 0xe63b24, 3.1);
    addOrb(1.05, [-1.8, 3.4, -4.8], 0xff9d4a, 2.8);
    addOrb(0.95, [1.9, 3.3, -4.6], 0xe63b24, 2.9);
    addOrb(0.85, [4.0, 2.9, -4.0], 0xffb35c, 2.6);
    // Warm ~2700K lantern key softbox upper-left
    addPanel(4.6, 6.2, [-5.8, 4.4, 3.6], [0, 0.2, 0], 0xffbe72, 2.85);
    // Antique gold thin backlight rim strip
    addPanel(5.2, 1.8, [2.6, 3.2, -7.2], [0, 0.2, 0], 0xe8c068, 2.1);
    // Cool misty winter fill right so black lacquer edges stay readable
    addPanel(5.0, 6.4, [6.4, 2.2, 2.6], [0, 0.2, 0], 0x627c9c, 0.96);
    // Deep lacquer-black & dark cedar table bounce beneath
    addPanel(16, 16, [0, -4.2, 0], [0, 0, 0], 0x261410, 0.46);
  } else if (kind === 'glacial') {
    // 'glacial' — Cold overcast sky / walk-in freezer:
    // glacier blue-white overhead key strip matching GLACIAL_LIGHTING.keyDir (-0.58, 0.62, 0.53),
    // cool steel-blue fill right, crisp backlight rim, single warm amber crack-leak orb accent,
    // dark frost-dusted basalt slate under-bounce.
    envScene.background = new THREE.Color('#0b1624');
    // Broad overcast cold-sky backdrop dome
    addPanel(22, 10, [0, 3.0, -9.2], [0, 0.2, 0], 0x204569, 1.05);
    addPanel(20, 6, [0, 8.0, 0], [0, 0, 0], 0xaed4f0, 0.95);
    // Cold blue-white key softbox upper-left front
    addPanel(5.2, 8.6, [-5.8, 5.2, 4.6], [0, 0.2, 0], 0xdceeff, 3.15);
    addOrb(1.6, [-4.8, 5.8, 4.0], 0xf5fafe, 2.5);
    // Cool right-side fill keeping key-to-fill ~3:1
    addPanel(5.5, 7.2, [6.4, 2.0, 2.8], [0, 0.2, 0], 0x3b678f, 1.05);
    // Crisp glacier rim backlight strip behind
    addPanel(6.0, 2.2, [2.2, 3.4, -7.2], [0, 0.2, 0], 0xa6d6fa, 1.95);
    // Single warm amber practical light orb peeking as accent (cola/crack warmth)
    addOrb(0.82, [-3.2, 0.4, 3.0], 0xf5a65b, 1.65);
    // Dark cold slate tabletop bounce beneath
    addPanel(16, 16, [0, -4.2, 0], [0, 0, 0], 0x162230, 0.45);
  } else if (kind === 'emerald') {
    // 'emerald' — Cold dim throne room: dark gunmetal obsidian cavern, muted steel skylight slit,
    // dominant emerald arcane crack-light panels wrapping rear flanks, dark basalt floor bounce.
    envScene.background = new THREE.Color('#070b0e');
    // Moody obsidian rear wall & low vaulted ceiling
    addPanel(22, 10, [0, 3.0, -9.2], [0, 0.2, 0], 0x10181f, 0.65);
    addPanel(18, 5, [0, 8.2, 0], [0, 0, 0], 0x263544, 0.52);
    // Muted cool steel skylight key slit upper-right
    addPanel(3.4, 7.6, [5.6, 5.2, 3.8], [0, 0.2, 0], 0x7a96b3, 1.35);
    // Dominant emerald arcane practical lobes echoing the glowing cracked iron plating
    addOrb(1.15, [-3.4, 0.4, -2.6], 0x10b981, 3.1);
    addOrb(1.05, [3.2, 0.2, -3.0], 0x10b981, 2.75);
    addPanel(6.2, 3.4, [0, -0.8, -5.8], [0, 0.2, 0], 0x34d399, 1.85);
    // Subtle dark emerald-tinted front bounce so brushed gunmetal edges stay legible
    addPanel(7.5, 4.0, [-3.6, 0.6, 5.6], [0, 0.2, 0], 0x1d4d3e, 0.72);
    // Cracked dark basalt/obsidian slab bounce beneath
    addPanel(16, 16, [0, -4.2, 0], [0, 0, 0], 0x0d1418, 0.42);
  } else if (kind === 'momoPlate') {
    // 'momoPlate' — Soft diffused editorial food-photography box (no harsh white streak highlights)
    envScene.background = new THREE.Color('#131110');
    // Matte charcoal backdrop wall
    addPanel(22, 12, [0, 3.0, -9.5], [0, 0, 0], 0x201d1c, 0.42);
    // One large soft warm overhead-left key softbox
    addPanel(7.6, 8.8, [-5.4, 6.2, 3.8], [0, 0.15, 0], 0xffe8cc, 2.15);
    // Dim neutral side fill so shadow side slate & terracotta preserve texture
    addPanel(6.5, 6.5, [6.6, 2.8, 2.2], [0, -0.1, 0], 0x9b9fa6, 0.62);
    // Soft warm amber rim behind-right catching dough sheen & chopped herbs
    addPanel(6.2, 2.6, [3.2, 3.2, -6.8], [0, -0.25, 0], 0xe89b5e, 1.02);
    // Dark weathered stone tabletop bounce below
    addPanel(18, 18, [0, -4.4, 0], [0, 0, 0], 0x1a1c20, 0.36);
  } else if (kind === 'darjeelingStudio') {
    // 'darjeelingStudio' — Soft moody editorial studio matching walnut board + dark painted plank tabletop
    envScene.background = new THREE.Color('#0e0d0c');
    addPanel(22, 12, [0, 3.2, -9.5], [0, 0, 0], 0x191614, 0.36);
    // Upper-left warm softbox key (wraps gently across seared/steamed momo pleats & lettuce)
    addPanel(8.2, 8.8, [-5.6, 6.4, 3.8], [0, 0.1, 0], 0xffe9cf, 2.05);
    // Dim cool-neutral right fill so dark walnut grain & wrapper shadows keep depth
    addPanel(6.4, 6.4, [6.4, 2.8, 2.2], [0, -0.1, 0], 0x929aa4, 0.56);
    // Subtle warm rim behind-right highlighting steamed condensation beads & chilli dip gloss
    addPanel(6.4, 2.8, [2.8, 3.6, -6.8], [0, -0.2, 0], 0xf0aa72, 0.94);
    // Dark painted plank tabletop bounce below
    addPanel(18, 18, [0, -4.4, 0], [0, 0, 0], 0x181412, 0.34);
  } else if (kind === 'spirit') {
    // 'spirit' — Moody warm cocktail bar studio: crisp softbox strips for crystal glass & ice reflections,
    // warm amber rear bar glow through spirit liquid, cool subtle rim strip for bevel definition.
    envScene.background = new THREE.Color('#0c0704');
    // Dark mahogany back bar wall
    addPanel(22, 12, [0, 2.8, -9.5], [0, 0, 0], 0x1d1109, 0.55);
    // Large soft warm overhead-left key softbox for glass facets & bottle shoulder sheen
    addPanel(3.4, 9.2, [-5.8, 3.4, 3.4], [0, 0.2, 0], 0xffe8c6, 3.4);
    // Thin vertical front-left specular kicker strip for razor-crisp tumbler rim & vertical flute glints
    addPanel(0.8, 7.2, [-2.8, 1.6, 5.4], [0, 0.1, 0], 0xfff5e4, 2.4);
    // Warm amber back-bar orb right behind liquid axis so amber spirits glow & clear spirits shimmer
    addOrb(2.2, [0.4, 0.2, -6.2], 0xffae4d, 2.85);
    // Crisp cool-silver right rim strip so crystal silhouettes & ice cube bevels pop cleanly
    addPanel(2.0, 8.2, [5.6, 2.6, -2.4], [0, 0.2, 0], 0xd4e6ff, 2.35);
    // Soft overhead fill
    addPanel(6.5, 4.5, [0, 7.8, 1.4], [0, 0, 0], 0xffe6cc, 1.1);
    // Oiled walnut counter bounce underneath
    addPanel(16, 16, [0, -4.2, 0], [0, 0, 0], 0x2c1a0e, 0.52);
  } else if (kind === 'beverageStudio') {
    // 'beverageStudio' — Editorial studio softbox rig for brushed aluminum cans, glass bottles & plated items:
    // dark neutral room, long crisp warm-white left softbox strip, cool azure right kicker rim, warm tabletop bounce.
    envScene.background = new THREE.Color('#0c1118');
    addPanel(22, 11, [0, 2.8, -9.5], [0, 0.2, 0], 0x182330, 0.48);
    // Tall softbox strip left-front for crisp vertical can/glass highlights
    addPanel(2.6, 9.6, [-5.6, 2.2, 3.6], [0, 0.2, 0], 0xfff0dc, 3.35);
    addPanel(1.0, 8.2, [-2.4, 2.8, 5.4], [0, 0.1, 0], 0xffffff, 2.05);
    // Cool rim strip right-rear so silhouettes and metallic lips gleam cleanly
    addPanel(2.8, 9.2, [5.8, 2.4, -2.2], [0, 0.2, 0], 0xb8e6ff, 2.55);
    addPanel(7.5, 4.5, [0, 7.8, 1.8], [0, 0, 0], 0xf0f6ff, 1.35);
    // Subtle warm tabletop bounce below
    addPanel(16, 16, [0, -4.4, 0], [0, 0, 0], 0x2a1c12, 0.54);
  } else {
    // 'cafe' — Starry sea-facing night window: deep indigo sky, silver moon upper-right, warm lamp left, cool teal & rose neon accents
    envScene.background = new THREE.Color('#040814');
    addPanel(20, 10, [0, 2.8, -8.5], [0, 0, 0], 0x0a1c36, 0.95);
    addPanel(20, 5, [0, -1.2, -8.5], [0, 0, 0], 0x051526, 0.85);
    // Silver-blue moon lobe upper-right matching the sea-facing window horizon
    addOrb(1.8, [3.2, 3.0, -6.8], 0xcfe4ff, 2.45);
    addOrb(1.5, [-2.4, 2.4, -6.2], 0xf472b6, 0.95);
    // Warm amber table lamp lobe on left, cool teal ocean moonlight & subtle rose neon lobes on right
    addPanel(6.5, 9.5, [-6.5, 1.2, 2.4], [0, 0.4, 0], 0xffb35c, 2.05);
    addPanel(6.5, 9.5, [6.5, 1.4, -1.2], [0, 0.4, 0], 0x45d7e8, 1.95);
    addPanel(5.5, 7.5, [4.8, 2.4, -3.8], [0, 0.5, 0], 0x9ab8f5, 1.35);
    addPanel(16, 16, [0, -4.0, 0], [0, 0, 0], 0x201510, 0.55);
  }

  const target = pmrem.fromScene(envScene, 0.045);
  pmrem.dispose();
  for (const g of geos) g.dispose();
  for (const m of mats) m.dispose();

  return {
    texture: target.texture,
    dispose: () => {
      target.dispose();
    },
  };
}
