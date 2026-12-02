import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import './IndiaCivicNetwork3D.css';

const cities = [
  { id: 'delhi', name: 'Delhi NCR', lang: 'हिन्दी', ward: 'Ward 14 South', sample: 'दक्षिण वार्ड में सड़क पर बड़ा गड्ढा है', locale: 'hi' },
  { id: 'mumbai', name: 'Mumbai · Maharashtra', lang: 'मराठी', ward: 'H-West Ward', sample: 'रस्त्यावर मोठा खड्डा पडला आहे', locale: 'mr' },
  { id: 'bengaluru', name: 'Bengaluru · Karnataka', lang: 'ಕನ್ನಡ', ward: 'Indiranagar', sample: 'ರಸ್ತೆಯಲ್ಲಿ ದೊಡ್ಡ ಗುಂಡಿ ಬಿದ್ದಿದೆ', locale: 'kn' },
  { id: 'kollam', name: 'Kollam · Kerala', lang: 'മലയാളം', ward: 'Chinnakada Ward', sample: 'റോഡിൽ വലിയ കുഴി രൂപപ്പെട്ടിട്ടുണ്ട്', locale: 'ml' },
  { id: 'guwahati', name: 'Guwahati · Assam', lang: 'অসমীয়া', ward: 'Dispur Sector', sample: 'ৰাস্তাত এটা ডাঙৰ গাঁত হৈছে', locale: 'as' },
];

const pos: [number, number][] = [[-4.4, -2.8], [-4.6, 2.2], [3.9, 2.8], [2.8, 3.3], [4.4, -2.4]];

export const IndiaCivicNetwork3D: React.FC = () => {
  const host = useRef<HTMLDivElement | null>(null);
  const pickRef = useRef<(id: string) => void>(() => {});
  const hold = useRef(0);
  const current = useRef(0);
  const [active, setActive] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = host.current;
    if (!el) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
    } catch {
      setFailed(true);
      return;
    }

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setClearColor('#FAF9F6', 0);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.setAttribute('aria-hidden', 'true');
    renderer.domElement.setAttribute('tabindex', '-1');
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
    camera.position.set(13.6, 15.4, 18.8);
    camera.lookAt(0, 0.8, 0);

    const hemi = new THREE.HemisphereLight('#FFFFFF', '#D8D6CE', 2.1);
    const sun = new THREE.DirectionalLight('#FFFFFF', 3.2);
    sun.position.set(-8, 15, 9);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -12;
    sun.shadow.camera.right = 12;
    sun.shadow.camera.top = 12;
    sun.shadow.camera.bottom = -12;
    scene.add(hemi, sun);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(200, 200),
      new THREE.ShadowMaterial({ color: '#6F7D92', opacity: 0.13 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.17;
    floor.receiveShadow = true;
    scene.add(floor);

    const map = new THREE.Group();
    scene.add(map);
    const mat = (color: string, roughness = 0.86, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
    const stone = mat('#F4F2EC');
    const white = mat('#FFFFFF');
    const cream = mat('#ECE9E1');
    const blue = mat('#1F4FE0', 0.38, 0.12);
    const green = mat('#1E9E6A', 0.5, 0.04);
    const edge = new THREE.LineBasicMaterial({ color: '#CBD5E1', transparent: true, opacity: 0.8 });

    const addBox = (x: number, y: number, z: number, w: number, h: number, d: number, material: THREE.Material, outline = true) => {
      const geo = new THREE.BoxGeometry(w, h, d);
      const mesh = new THREE.Mesh(geo, material);
      mesh.position.set(x, y + h / 2, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      map.add(mesh);
      if (outline) {
        const lines = new THREE.LineSegments(new THREE.EdgesGeometry(geo), edge);
        lines.position.copy(mesh.position);
        map.add(lines);
      }
      return mesh;
    };

    addBox(0, -0.1, 0, 13.7, 0.48, 9.8, stone, true);
    addBox(0, -0.23, 0, 13.95, 0.16, 10.05, white, false);
    const base = new THREE.Mesh(new THREE.BoxGeometry(13.35, 0.035, 9.45), mat('#E8E5DD'));
    base.position.y = 0.145;
    base.receiveShadow = true;
    map.add(base);

    const road = (pts: [number, number][], width: number, material: THREE.Material, y = 0.19) => {
      for (let i = 0; i < pts.length - 1; i++) {
        const [x1, z1] = pts[i];
        const [x2, z2] = pts[i + 1];
        const dx = x2 - x1;
        const dz = z2 - z1;
        const seg = new THREE.Mesh(new THREE.BoxGeometry(Math.hypot(dx, dz), 0.055, width), material);
        seg.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
        seg.rotation.y = -Math.atan2(dz, dx);
        seg.receiveShadow = true;
        map.add(seg);
      }
    };

    road([[-6.4, 0.1], [-3.7, -0.1], [-1, 0.05], [2.1, -0.05], [6.4, 0.1]], 0.72, blue, 0.23);
    road([[-0.5, -4.3], [0.3, -2.5], [-0.2, 0], [0.35, 2.2], [-0.2, 4.35]], 0.58, blue, 0.24);
    road([[-5.8, -3.7], [-2.6, -2.4], [0, -1.4], [3.1, -2.5], [5.8, -3.6]], 0.18, white, 0.28);
    road([[-5.8, 3.6], [-3.2, 2.3], [0.5, 3.4], [3.5, 2.1], [5.8, 3.7]], 0.18, white, 0.28);

    const blocks: [number, number, number, number, number][] = [
      [-5.4, -2.2, 0.78, 0.72, 1.3], [-4.1, -3.75, 0.72, 0.62, 0.88], [-2.5, -3.25, 0.64, 0.6, 1.05],
      [-5.3, 2.9, 0.9, 0.74, 1.2], [-3.8, 3.55, 0.62, 0.7, 0.78], [-2.35, 2.75, 0.85, 0.72, 1.05],
      [4.2, -3.7, 0.82, 0.68, 1.15], [5.5, -2.3, 0.7, 0.72, 0.86], [2.8, -3.6, 0.62, 0.62, 0.75],
      [4.3, 3.6, 0.9, 0.76, 1.22], [5.6, 2.2, 0.64, 0.7, 0.86], [2.8, 3.95, 0.62, 0.62, 0.78],
      [-1.8, -3.65, 0.62, 0.74, 0.82], [1.9, 3.7, 0.62, 0.68, 0.92],
    ];
    blocks.forEach(([x, z, w, d, h], i) => {
      const b = addBox(x, 0.2, z, w, h, d, i % 3 === 0 ? cream : white);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(w * 0.36, 0.08, d * 0.34), i % 5 === 0 ? green : stone);
      roof.position.set(x + w * 0.1, 0.2 + h + 0.04, z - d * 0.08);
      roof.castShadow = true;
      map.add(roof);
      const accent = new THREE.Mesh(new THREE.BoxGeometry(w * 0.22, 0.02, d * 0.2), blue);
      accent.position.set(x - w * 0.19, 0.2 + h + 0.01, z + d * 0.18);
      map.add(accent);
      b.userData.index = i;
    });

    const hubBase = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 1.05, 0.3, 12), white);
    hubBase.position.set(0, 0.38, 0);
    hubBase.castShadow = true;
    hubBase.receiveShadow = true;
    map.add(hubBase);
    const hubStem = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.48, 0.82, 12), stone);
    hubStem.position.set(0, 0.92, 0);
    hubStem.castShadow = true;
    map.add(hubStem);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.72, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), blue);
    dome.position.set(0, 1.3, 0);
    dome.castShadow = true;
    map.add(dome);
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), green);
    crown.position.set(0, 2.05, 0);
    map.add(crown);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.94, 0.025, 8, 48), green);
    halo.rotation.x = Math.PI / 2;
    halo.position.set(0, 0.65, 0);
    map.add(halo);

    const bridge = addBox(0.6, 1.08, -1.55, 7.5, 0.18, 0.48, stone, true);
    bridge.material = white;
    [-2.8, -0.2, 2.5, 3.9].forEach((x) => {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.05, 0.16), cream);
      p.position.set(x, 0.57, -1.55);
      p.castShadow = true;
      map.add(p);
    });
    const rail = new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.035, 0.055), blue);
    rail.position.set(0.6, 1.28, -1.82);
    map.add(rail);

    const hub = new THREE.Vector3(0, 1.03, 0);
    const marks: { id: string; hit: THREE.Mesh; ring: THREE.Mesh; stem: THREE.Mesh }[] = [];
    cities.forEach((city, i) => {
      const [x, z] = pos[i];
      const path = new THREE.CatmullRomCurve3([
        new THREE.Vector3(x, 0.72, z),
        new THREE.Vector3(x * 0.68, 1.45, z * 0.68),
        new THREE.Vector3(x * 0.34, 2.25, z * 0.34),
        hub,
      ]);
      const glow = new THREE.Mesh(new THREE.TubeGeometry(path, 40, 0.075, 8, false), new THREE.MeshBasicMaterial({ color: '#1F4FE0', transparent: true, opacity: 0.1 }));
      const arc = new THREE.Mesh(new THREE.TubeGeometry(path, 40, 0.022, 8, false), new THREE.MeshBasicMaterial({ color: '#1F4FE0', transparent: true, opacity: 0.75 }));
      map.add(glow, arc);

      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.48, 10), blue);
      stem.position.set(x, 0.53, z);
      stem.castShadow = true;
      map.add(stem);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.025, 8, 28), blue);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(x, 0.26, z);
      map.add(ring);
      const pin = new THREE.Mesh(new THREE.SphereGeometry(0.13, 18, 12), green);
      pin.position.set(x, 0.84, z);
      pin.castShadow = true;
      pin.userData.cityId = city.id;
      map.add(pin);
      const hit = new THREE.Mesh(new THREE.SphereGeometry(0.33, 12, 8), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
      hit.position.copy(pin.position);
      hit.userData.cityId = city.id;
      map.add(hit);
      marks.push({ id: city.id, hit, ring, stem });
    });

    const targets = marks.map((m) => m.hit);
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const choose = (id: string) => {
      const idx = cities.findIndex((c) => c.id === id);
      if (idx < 0) return;
      hold.current = Date.now() + 9000;
      current.current = idx;
      setActive(idx);
    };
    pickRef.current = choose;

    let down: [number, number] | null = null;
    const onDown = (e: PointerEvent) => { down = [e.clientX, e.clientY]; };
    const onUp = (e: PointerEvent) => {
      if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 7) { down = null; return; }
      const r = renderer.domElement.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const obj = ray.intersectObjects(targets, false)[0]?.object;
      if (obj?.userData.cityId) choose(obj.userData.cityId as string);
      down = null;
    };
    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointerup', onUp);

    let w = 1;
    let h = 1;
    const resize = () => {
      w = Math.max(1, el.clientWidth);
      h = Math.max(1, el.clientHeight);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(el);

    let mouseX = 0;
    let mouseY = 0;
    const onMove = (e: PointerEvent) => {
      const r = renderer.domElement.getBoundingClientRect();
      mouseX = ((e.clientX - r.left) / r.width - 0.5) * 2;
      mouseY = ((e.clientY - r.top) / r.height - 0.5) * 2;
    };
    const onLeave = () => { mouseX = 0; mouseY = 0; };
    renderer.domElement.addEventListener('pointermove', onMove);
    renderer.domElement.addEventListener('pointerleave', onLeave);

    let raf = 0;
    let last = 0;
    let angle = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (!reduced && now - last > 3500 && Date.now() > hold.current) {
        const next = (current.current + 1) % cities.length;
        current.current = next;
        setActive(next);
        last = now;
      }
      const [sx, sz] = pos[current.current];
      const goal = -Math.atan2(sx, sz);
      angle += (goal - angle) * 0.035;
      map.rotation.y = angle + (reduced ? 0 : mouseX * 0.035);
      map.rotation.x += ((reduced ? 0 : -mouseY * 0.025) - map.rotation.x) * 0.035;
      marks.forEach((m) => {
        const on = cities[current.current].id === m.id;
        m.ring.scale.setScalar(on && !reduced ? 1 + Math.sin(now * 0.003) * 0.06 : 1);
        m.stem.scale.y = on ? 1.18 : 1;
        m.stem.position.y = on ? 0.58 : 0.53;
      });
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointerup', onUp);
      renderer.domElement.removeEventListener('pointermove', onMove);
      renderer.domElement.removeEventListener('pointerleave', onLeave);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        const material = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(material)) material.forEach((x) => x.dispose());
        else material?.dispose();
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === el) el.removeChild(renderer.domElement);
      pickRef.current = () => {};
    };
  }, []);

  const city = cities[active];

  return (
    <div className="civic-network" role="group" aria-label="Interactive 3D civic ward and language routing model">
      <div className="civic-network-stage h-[420px] sm:h-[460px] w-full">
        <div ref={host} className="civic-network-canvas" />
        <div className="civic-network-core" aria-hidden="true"><span />UNIFIED CIVIC TRIAGE CORE</div>
        <div className="civic-network-hint" aria-hidden="true">MOVE TO EXPLORE <span>·</span> SELECT A CITY</div>
        {failed && (
          <div className="civic-network-fallback" role="img" aria-label="Five Indian city wards connected to one municipal command hub">
            <div className="fallback-hub">Municipal<br />Command Hub</div>
            {cities.map((c) => <span key={c.id} className={`fallback-city fallback-${c.id}`}>{c.name.split(' · ')[0]}</span>)}
          </div>
        )}
        <div className="civic-normalization-card">
          <div className="civic-card-head">
            <span className="civic-city-pill">{city.name.split(' · ')[0]} <i /> {city.ward}</span>
            <span className="civic-script" lang={city.locale}>{city.lang}</span>
          </div>
          <div className="civic-normalization-flow">
            <p lang={city.locale}>{`“${city.sample}”`}</p>
            <span className="civic-flow-arrow" aria-hidden="true">→</span>
            <strong><span>Pothole</span><span>Roads &amp; Public Works</span><b>P1</b></strong>
          </div>
          <span className="civic-sample-label">SAMPLE LOCAL REPORT · NORMALIZED FOR MUNICIPAL REVIEW</span>
        </div>
      </div>
      <div className="civic-city-selectors" role="group" aria-label="Focus a city and language">
        {cities.map((c, i) => (
          <button
            key={c.id}
            type="button"
            aria-pressed={active === i}
            aria-label={`Focus ${c.name}, ${c.lang}, ${c.ward}`}
            onClick={() => pickRef.current(c.id)}
          >
            <span>{c.name.split(' · ')[0]}</span>
            <small lang={c.locale}>{c.lang}</small>
          </button>
        ))}
      </div>
    </div>
  );
};
