import * as THREE from 'three';
import { ItemKind, TEAMMATE_COLORS } from '../shared/types';

export interface MonsterRig {
  group: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  spineGroup: THREE.Group;
  eyeMat: THREE.MeshStandardMaterial;
  bodyMat: THREE.MeshStandardMaterial;
  eyeLight: THREE.PointLight;
}

// Composite 12+ part terrifying biomechanical horror creature ("Subject 09")
// Grounded bottom-center pivot so feet sit flush on y = 0.
export function buildMonsterModel(shadowTex: THREE.CanvasTexture): MonsterRig {
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x201d21,
    roughness: 0.72,
    metalness: 0.15,
  });
  const boneMat = new THREE.MeshStandardMaterial({
    color: 0x726d65,
    roughness: 0.42,
    metalness: 0.12,
  });
  const clawMat = new THREE.MeshStandardMaterial({
    color: 0x161214,
    roughness: 0.25,
    metalness: 0.72,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0xff3b2f,
    emissive: 0xff2b1f,
    emissiveIntensity: 3.2,
    roughness: 0.15,
  });

  // Contact shadow disc
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.95, 20),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.6, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;
  group.add(shadow);

  // Pelvis
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.24, 0.34), bodyMat);
  pelvis.position.set(0, 1.12, 0);
  pelvis.castShadow = true;
  group.add(pelvis);

  // Hunched torso / ribcage
  const spineGroup = new THREE.Group();
  spineGroup.position.set(0, 1.24, 0);
  spineGroup.rotation.x = 0.32;
  group.add(spineGroup);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.21, 0.92, 8), bodyMat);
  torso.position.set(0, 0.44, 0);
  torso.scale.set(1.18, 1.0, 0.78);
  torso.castShadow = true;
  spineGroup.add(torso);

  // Rib ridges & dorsal spine spikes
  for (let i = 0; i < 4; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.24 + i * 0.025, 0.026, 6, 12, Math.PI * 1.1), boneMat);
    rib.position.set(0, 0.2 + i * 0.18, -0.02);
    rib.rotation.x = Math.PI / 2;
    rib.rotation.z = Math.PI * 0.45;
    spineGroup.add(rib);

    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.28 + i * 0.03, 5), boneMat);
    spike.position.set(0, 0.22 + i * 0.19, 0.24);
    spike.rotation.x = Math.PI * 0.58;
    spineGroup.add(spike);
  }

  // Shoulders
  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.16, 0.34), bodyMat);
  collar.position.set(0, 0.88, 0.02);
  collar.castShadow = true;
  spineGroup.add(collar);

  // Elongated skull head with mandible and glowing recessed eyes
  const head = new THREE.Group();
  head.position.set(0, 1.08, -0.14);
  spineGroup.add(head);

  const skull = new THREE.Mesh(new THREE.DodecahedronGeometry(0.23, 0), bodyMat);
  skull.scale.set(0.82, 1.18, 1.05);
  skull.castShadow = true;
  head.add(skull);

  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.24), boneMat);
  jaw.position.set(0, -0.19, -0.1);
  head.add(jaw);

  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), eyeMat);
  eyeL.position.set(-0.085, 0.04, -0.2);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.085;
  head.add(eyeL, eyeR);

  // Subtle crimson eye glow light so Subject 09 reads terrifyingly down dark corridors
  const eyeLight = new THREE.PointLight(0xff2c22, 1.6, 5.5, 2);
  eyeLight.position.set(0, 0.05, -0.35);
  head.add(eyeLight);

  // Long clawed arms
  const makeArm = (side: -1 | 1): THREE.Group => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.48, 0.82, 0.0);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.052, 0.68, 6), bodyMat);
    upper.position.set(0, -0.32, 0);
    upper.castShadow = true;
    arm.add(upper);

    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.072, 6, 6), boneMat);
    elbow.position.set(0, -0.66, 0);
    arm.add(elbow);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.036, 0.78, 6), bodyMat);
    forearm.position.set(0, -1.02, -0.1);
    forearm.rotation.x = 0.28;
    forearm.castShadow = true;
    arm.add(forearm);

    for (let c = -1; c <= 1; c++) {
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.28, 4), clawMat);
      claw.position.set(c * 0.035, -1.44, -0.24);
      claw.rotation.x = Math.PI * 0.78;
      arm.add(claw);
    }
    return arm;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  spineGroup.add(leftArm, rightArm);

  // Digitigrade legs
  const makeLeg = (side: -1 | 1): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.19, 1.08, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.065, 0.58, 6), bodyMat);
    thigh.position.set(0, -0.28, -0.05);
    thigh.rotation.x = -0.2;
    thigh.castShadow = true;
    leg.add(thigh);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.042, 0.58, 6), bodyMat);
    shin.position.set(0, -0.78, 0.04);
    shin.rotation.x = 0.22;
    shin.castShadow = true;
    leg.add(shin);

    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.28), clawMat);
    foot.position.set(0, -1.04, -0.08);
    leg.add(foot);
    return leg;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  group.add(leftLeg, rightLeg);

  return {
    group,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    spineGroup,
    eyeMat,
    bodyMat,
    eyeLight,
  };
}

export interface TeammateRig {
  group: THREE.Group;
  body: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  flashlightCone: THREE.Mesh;
  flashlightSpot: THREE.SpotLight;
  flashlightTarget: THREE.Object3D;
}

// Composite 9-part hazmat researcher avatar for real online teammates
export function buildTeammateModel(
  colorIndex: number,
  shadowTex: THREE.CanvasTexture,
): TeammateRig {
  const accentHex = TEAMMATE_COLORS[colorIndex % TEAMMATE_COLORS.length].hex;
  const group = new THREE.Group();

  const suitMat = new THREE.MeshStandardMaterial({
    color: 0x3b444d,
    roughness: 0.78,
    metalness: 0.08,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    roughness: 0.42,
    metalness: 0.22,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x16242a,
    emissive: accentHex,
    emissiveIntensity: 0.45,
    roughness: 0.14,
    metalness: 0.75,
  });

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.55, 16),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.5, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;
  group.add(shadow);

  const body = new THREE.Group();
  group.add(body);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.62, 0.28), suitMat);
  torso.position.set(0, 1.08, 0);
  torso.castShadow = true;
  body.add(torso);

  const vestStripe = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.12, 0.3), trimMat);
  vestStripe.position.set(0, 1.22, 0);
  body.add(vestStripe);

  const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.18), trimMat);
  backpack.position.set(0, 1.12, 0.22);
  body.add(backpack);

  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), suitMat);
  helmet.position.set(0, 1.58, 0);
  helmet.castShadow = true;
  body.add(helmet);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.12), visorMat);
  visor.position.set(0, 1.58, -0.16);
  body.add(visor);

  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.74, 0.18), suitMat);
  leftLeg.position.set(-0.12, 0.38, 0);
  leftLeg.castShadow = true;
  const rightLeg = leftLeg.clone();
  rightLeg.position.x = 0.12;
  group.add(leftLeg, rightLeg);

  // Flashlight arm & volumetric cone
  const torch = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.03, 0.24, 8),
    new THREE.MeshStandardMaterial({ color: 0x22262a, roughness: 0.3, metalness: 0.85 }),
  );
  torch.rotation.x = Math.PI / 2;
  torch.position.set(0.26, 1.22, -0.26);
  body.add(torch);

  const coneGeo = new THREE.ConeGeometry(0.95, 5.2, 12, 1, true);
  coneGeo.rotateX(Math.PI / 2);
  coneGeo.translate(0, 0, -2.6);
  const flashlightCone = new THREE.Mesh(
    coneGeo,
    new THREE.MeshBasicMaterial({
      color: 0xfff3cf,
      transparent: true,
      opacity: 0.07,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  flashlightCone.position.set(0.26, 1.22, -0.34);
  body.add(flashlightCone);

  const flashlightSpot = new THREE.SpotLight(0xfff0cc, 0, 11, Math.PI / 6, 0.6, 2);
  flashlightSpot.position.set(0.26, 1.22, -0.32);
  const flashlightTarget = new THREE.Object3D();
  flashlightTarget.position.set(0.26, 1.15, -6);
  body.add(flashlightSpot, flashlightTarget);
  flashlightSpot.target = flashlightTarget;

  return { group, body, leftLeg, rightLeg, flashlightCone, flashlightSpot, flashlightTarget };
}

// Composite collectible item models with clear readable silhouettes
export function buildItemModel(kind: ItemKind): THREE.Group {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0x2e353b, roughness: 0.28, metalness: 0.85 });

  switch (kind) {
    case 'flashlight': {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.34, 10), metal);
      barrel.rotation.z = Math.PI / 2;
      barrel.position.y = 0.08;
      const head = new THREE.Mesh(
        new THREE.CylinderGeometry(0.085, 0.055, 0.1, 10),
        new THREE.MeshStandardMaterial({ color: 0xd69e48, roughness: 0.3, metalness: 0.65 }),
      );
      head.rotation.z = Math.PI / 2;
      head.position.set(0.2, 0.08, 0);
      const lens = new THREE.Mesh(
        new THREE.CircleGeometry(0.075, 10),
        new THREE.MeshBasicMaterial({ color: 0xfff3c4 }),
      );
      lens.rotation.y = Math.PI / 2;
      lens.position.set(0.252, 0.08, 0);
      g.add(barrel, head, lens);
      break;
    }
    case 'microphone': {
      // Handheld field radio microphone / acoustic transceiver
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.24, 0.09),
        new THREE.MeshStandardMaterial({ color: 0x262c32, roughness: 0.45, metalness: 0.65 }),
      );
      body.position.y = 0.14;
      const grille = new THREE.Mesh(
        new THREE.CylinderGeometry(0.058, 0.05, 0.11, 10),
        new THREE.MeshStandardMaterial({ color: 0x6c7680, roughness: 0.35, metalness: 0.85 }),
      );
      grille.position.set(0, 0.3, 0);
      const antenna = new THREE.Mesh(
        new THREE.CylinderGeometry(0.01, 0.014, 0.28, 6),
        metal,
      );
      antenna.position.set(0.055, 0.38, -0.02);
      const led = new THREE.Mesh(
        new THREE.SphereGeometry(0.022, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xff9b38 }),
      );
      led.position.set(-0.04, 0.21, 0.05);
      const clip = new THREE.Mesh(
        new THREE.BoxGeometry(0.05, 0.12, 0.03),
        new THREE.MeshStandardMaterial({ color: 0xd69e48, roughness: 0.35, metalness: 0.5 }),
      );
      clip.position.set(0, 0.12, -0.055);
      g.add(body, grille, antenna, led, clip);
      break;
    }
    case 'access_card': {
      const card = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.025, 0.18),
        new THREE.MeshStandardMaterial({
          color: 0x4da3a6,
          emissive: 0x2b7578,
          emissiveIntensity: 1.4,
          roughness: 0.25,
          metalness: 0.4,
        }),
      );
      card.position.y = 0.06;
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(0.285, 0.028, 0.04),
        new THREE.MeshStandardMaterial({ color: 0x0f1419, roughness: 0.5 }),
      );
      stripe.position.set(0, 0.062, -0.04);
      g.add(card, stripe);
      break;
    }
    case 'generator_key': {
      const bow = new THREE.Mesh(
        new THREE.TorusGeometry(0.08, 0.024, 6, 12),
        new THREE.MeshStandardMaterial({
          color: 0xe6a83a,
          emissive: 0xc2801a,
          emissiveIntensity: 1.2,
          roughness: 0.25,
          metalness: 0.85,
        }),
      );
      bow.position.set(-0.08, 0.09, 0);
      bow.rotation.x = Math.PI / 2;
      const shaft = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.026, 0.036),
        bow.material as THREE.Material,
      );
      shaft.position.set(0.06, 0.09, 0);
      const teeth = new THREE.Mesh(
        new THREE.BoxGeometry(0.05, 0.026, 0.07),
        bow.material as THREE.Material,
      );
      teeth.position.set(0.14, 0.09, 0.04);
      g.add(bow, shaft, teeth);
      break;
    }
    case 'exit_key_1':
    case 'exit_key_2':
    case 'exit_key_3': {
      const palette =
        kind === 'exit_key_1'
          ? { color: 0xf0b13a, emissive: 0xb87616 }
          : kind === 'exit_key_2'
            ? { color: 0x3eb3d4, emissive: 0x1b6d8a }
            : { color: 0xe04848, emissive: 0x991e1e };
      const keyMat = new THREE.MeshStandardMaterial({
        color: palette.color,
        emissive: palette.emissive,
        emissiveIntensity: 1.85,
        roughness: 0.22,
        metalness: 0.88,
      });
      const bow = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.028, 8, 16), keyMat);
      bow.position.set(-0.1, 0.14, 0);
      bow.rotation.x = Math.PI / 2;
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.05, 8), keyMat);
      collar.rotation.z = Math.PI / 2;
      collar.position.set(0.015, 0.14, 0);
      const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.03, 0.042), keyMat);
      shaft.position.set(0.13, 0.14, 0);
      const tooth1 = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.03, 0.085), keyMat);
      tooth1.position.set(0.18, 0.14, 0.05);
      const tooth2 = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.03, 0.1), keyMat);
      tooth2.position.set(0.25, 0.14, 0.058);
      // Floating luminous core crystal inside key bow so it stands out unmistakably in dark rooms
      const gem = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.045, 0),
        new THREE.MeshBasicMaterial({ color: palette.color }),
      );
      gem.position.set(-0.1, 0.14, 0);
      g.add(bow, collar, shaft, tooth1, tooth2, gem);
      break;
    }
    case 'battery': {
      const cell = new THREE.Mesh(
        new THREE.CylinderGeometry(0.07, 0.07, 0.22, 10),
        new THREE.MeshStandardMaterial({
          color: 0x3b8f5e,
          emissive: 0x22663e,
          emissiveIntensity: 1.0,
          roughness: 0.35,
          metalness: 0.5,
        }),
      );
      cell.position.y = 0.12;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.04, 8), metal);
      cap.position.y = 0.24;
      g.add(cell, cap);
      break;
    }
    case 'exit_code': {
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(0.26, 0.025, 0.34),
        new THREE.MeshStandardMaterial({ color: 0x2f353a, roughness: 0.7 }),
      );
      board.position.y = 0.06;
      const paper = new THREE.Mesh(
        new THREE.PlaneGeometry(0.22, 0.28),
        new THREE.MeshStandardMaterial({
          color: 0xebe3cc,
          emissive: 0x856d38,
          emissiveIntensity: 0.75,
          roughness: 0.85,
        }),
      );
      paper.rotation.x = -Math.PI / 2;
      paper.position.y = 0.078;
      g.add(board, paper);
      break;
    }
    case 'medkit': {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.16, 0.24),
        new THREE.MeshStandardMaterial({
          color: 0xd9dce0,
          emissive: 0x611c1c,
          emissiveIntensity: 0.4,
          roughness: 0.45,
        }),
      );
      box.position.y = 0.1;
      const crossMat = new THREE.MeshBasicMaterial({ color: 0xc93636 });
      const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.02, 0.045), crossMat);
      const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.02, 0.14), crossMat);
      c1.position.y = 0.185;
      c2.position.y = 0.185;
      g.add(box, c1, c2);
      break;
    }
  }

  // Soft beacon halo ring underneath for clear silhouette discovery in dark rooms
  const ringColor =
    kind === 'access_card'
      ? 0x4da3a6
      : kind === 'exit_key_1'
        ? 0xf0b13a
        : kind === 'exit_key_2'
          ? 0x3eb3d4
          : kind === 'exit_key_3'
            ? 0xe04848
            : kind === 'generator_key' || kind === 'flashlight' || kind === 'microphone'
              ? 0xd69e48
              : kind === 'battery'
                ? 0x4ab578
                : kind === 'medkit'
                  ? 0xd94848
                  : 0xe6d4a3;
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.2, 0.27, 20),
    new THREE.MeshBasicMaterial({ color: ringColor, transparent: true, opacity: 0.65, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.02;
  g.add(ring);
  return g;
}

export function buildHazardBarrelProp(): THREE.Group {
  const g = new THREE.Group();
  const drumMat = new THREE.MeshStandardMaterial({ color: 0x996e26, roughness: 0.62, metalness: 0.42 });
  const rustMat = new THREE.MeshStandardMaterial({ color: 0x3a2f2a, roughness: 0.85, metalness: 0.25 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x24282c, roughness: 0.35, metalness: 0.85 });

  const drum1 = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.94, 14), drumMat);
  drum1.position.set(0, 0.47, 0);
  drum1.castShadow = true;
  drum1.receiveShadow = true;
  const band1 = new THREE.Mesh(new THREE.TorusGeometry(0.325, 0.025, 6, 14), rimMat);
  band1.rotation.x = Math.PI / 2;
  band1.position.y = 0.32;
  const band2 = band1.clone();
  band2.position.y = 0.64;

  const drum2 = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.88, 12), rustMat);
  drum2.position.set(0.68, 0.44, 0.22);
  drum2.castShadow = true;

  g.add(drum1, band1, band2, drum2);
  return g;
}

export function buildDebrisClusterProp(): THREE.Group {
  const g = new THREE.Group();
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x454a4d, roughness: 0.92, metalness: 0.05 });
  const paperMat = new THREE.MeshStandardMaterial({ color: 0xbfb79f, roughness: 0.95, side: THREE.DoubleSide });

  for (let i = 0; i < 4; i++) {
    const chunk = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.08 + (i % 3) * 0.04, 0),
      concreteMat,
    );
    chunk.position.set((i - 1.5) * 0.28, 0.045, (i % 2 === 0 ? -1 : 1) * 0.16);
    chunk.scale.set(1.2, 0.55, 0.95);
    chunk.rotation.y = i * 1.1;
    g.add(chunk);
  }
  for (let i = 0; i < 3; i++) {
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.32), paperMat);
    sheet.rotation.x = -Math.PI / 2;
    sheet.rotation.z = i * 0.85 + 0.3;
    sheet.position.set((i - 1) * 0.34, 0.015 + i * 0.002, (i === 1 ? 0.28 : -0.18));
    g.add(sheet);
  }
  return g;
}

export function buildLockerModel(): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x3a444d, roughness: 0.55, metalness: 0.65 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x1e242a, roughness: 0.35, metalness: 0.8 });

  const cabinet = new THREE.Mesh(new THREE.BoxGeometry(0.92, 2.35, 0.82), bodyMat);
  cabinet.position.y = 1.175;
  cabinet.castShadow = true;
  cabinet.receiveShadow = true;
  g.add(cabinet);

  // Recessed slatted vents facing +Z
  for (let i = 0; i < 4; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.05, 0.04), trimMat);
    slat.position.set(0, 1.82 + i * 0.09, 0.42);
    g.add(slat);
  }

  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.24, 0.08), trimMat);
  handle.position.set(0.32, 1.15, 0.43);
  g.add(handle);

  const label = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.08, 0.02),
    new THREE.MeshStandardMaterial({ color: 0x8f7a44, roughness: 0.5 }),
  );
  label.position.set(0, 1.56, 0.42);
  g.add(label);

  return g;
}

export function buildGeneratorModel(): { group: THREE.Group; rotor: THREE.Group; lampMat: THREE.MeshStandardMaterial } {
  const group = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: 0x454e52, roughness: 0.55, metalness: 0.68 });
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xb8862e, roughness: 0.42, metalness: 0.35 });
  const pipeMat = new THREE.MeshStandardMaterial({ color: 0x2a2f33, roughness: 0.32, metalness: 0.85 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.32, 1.8), pipeMat);
  base.position.y = 0.16;
  group.add(base);

  const block = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.3, 1.25), yellowMat);
  block.position.y = 0.96;
  block.castShadow = true;
  group.add(block);

  const manifold = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.9, 12), hullMat);
  manifold.rotation.z = Math.PI / 2;
  manifold.position.set(0, 1.5, 0);
  group.add(manifold);

  // Exhaust stacks up toward ceiling
  for (const sx of [-0.6, 0.6]) {
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.9, 8), pipeMat);
    stack.position.set(sx, 2.55, -0.3);
    group.add(stack);
  }

  // Spinning flywheel rotor on front side
  const rotor = new THREE.Group();
  rotor.position.set(0, 0.95, 0.68);
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.055, 8, 16), pipeMat);
  rotor.add(wheel);
  for (let i = 0; i < 3; i++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.07, 0.06), hullMat);
    spoke.rotation.z = (i * Math.PI) / 3;
    rotor.add(spoke);
  }
  group.add(rotor);

  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xc93636,
    emissive: 0xc92626,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), lampMat);
  beacon.position.set(0.95, 1.95, 0.35);
  group.add(beacon);

  return { group, rotor, lampMat };
}

export function buildSwitchModel(): { group: THREE.Group; lever: THREE.Mesh; lampMat: THREE.MeshStandardMaterial } {
  const group = new THREE.Group();
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 1.05, 0.34),
    new THREE.MeshStandardMaterial({ color: 0x3b434b, roughness: 0.48, metalness: 0.7 }),
  );
  box.position.y = 1.35;
  group.add(box);

  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.07, 1.0, 8),
    new THREE.MeshStandardMaterial({ color: 0x22272c, roughness: 0.4, metalness: 0.8 }),
  );
  pole.position.y = 0.5;
  group.add(pole);

  const lever = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.42, 0.08),
    new THREE.MeshStandardMaterial({ color: 0xd69e48, roughness: 0.35, metalness: 0.4 }),
  );
  lever.position.set(0, 1.32, 0.24);
  lever.rotation.x = 0.55;
  group.add(lever);

  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xd93838,
    emissive: 0xc42222,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), lampMat);
  lamp.position.set(0, 1.95, 0.12);
  group.add(lamp);

  return { group, lever, lampMat };
}

export function buildKeypadModel(): { group: THREE.Group; lampMat: THREE.MeshStandardMaterial } {
  const group = new THREE.Group();
  const casing = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.62, 0.2),
    new THREE.MeshStandardMaterial({ color: 0x262c33, roughness: 0.38, metalness: 0.78 }),
  );
  casing.position.y = 1.38;
  group.add(casing);

  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.32, 0.16),
    new THREE.MeshStandardMaterial({ color: 0x162426, emissive: 0x3b8c80, emissiveIntensity: 0.9 }),
  );
  screen.position.set(0, 1.54, 0.105);
  group.add(screen);

  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xd93838,
    emissive: 0xc92222,
    emissiveIntensity: 2.4,
    roughness: 0.2,
  });
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.04), lampMat);
  lamp.position.set(0, 1.72, 0.1);
  group.add(lamp);

  // Subtle button pad dots
  const btnMat = new THREE.MeshStandardMaterial({ color: 0x7a8590, roughness: 0.4, metalness: 0.5 });
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.055, 0.025), btnMat);
      b.position.set((c - 1) * 0.1, 1.34 - r * 0.085, 0.105);
      group.add(b);
    }
  }
  return { group, lampMat };
}
