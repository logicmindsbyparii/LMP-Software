import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Color, Object3D } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { reducedMotion } from '../lib/motion';

const N = 32;
const LOW = new Color('#04609b');
const MID = new Color('#1f93d6');
const HIGH = new Color('#ffffff');

/** Terrain of blocks that swells slowly and lifts under the pointer. */
function Field({ still, onSlow }) {
  const slow = useRef(0);
  const mesh = useRef(null);
  const { viewport, invalidate } = useThree();
  const dummy = useMemo(() => new Object3D(), []);
  const tint = useMemo(() => new Color(), []);
  const geometry = useMemo(() => new RoundedBoxGeometry(0.93, 12, 0.93, 2, 0.05), []);
  const heat = useRef(new Float32Array(N * N));
  const aim = useRef({ x: 99, z: 99 });
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => { if (still) invalidate(); }, [still, invalidate, viewport.width]);

  useFrame(({ clock }, dt) => {
    const m = mesh.current;
    if (!m) return;
    // Below about 22 frames a second for a moment: hold the picture still and free the machine.
    if (!still) {
      slow.current = dt > 0.045 ? slow.current + 1 : Math.max(0, slow.current - 1);
      if (slow.current > 14) onSlow();
    }
    const t = still ? 6 : clock.elapsedTime;
    let i = 0;
    for (let x = 0; x < N; x++) {
      for (let z = 0; z < N; z++, i++) {
        const px = x - N / 2;
        const pz = z - N / 2;
        const swell = Math.sin(px * 0.34 + t * 0.42) * Math.cos(pz * 0.29 - t * 0.33) + 0.55 * Math.sin((px - pz) * 0.21 + t * 0.27);
        const near = Math.exp(-((px - aim.current.x) ** 2 + (pz - aim.current.z) ** 2) / 7);
        heat.current[i] += (near - heat.current[i]) * 0.07;
        // Screen-right and screen-down rise; screen-left stays low so text has a calm ground.
        const side = Math.max(0, Math.min(1, ((px - pz) / 26 + 0.34) * 1.9));
        const h = (0.5 + 0.5 * swell) * 3.9 * side + heat.current[i] * 1.7;
        dummy.position.set(px, h - 6, pz);
        dummy.updateMatrix();
        m.setMatrixAt(i, dummy.matrix);
        const k = Math.max(0, Math.min(1, h / 3.7));
        if (k < 0.55) tint.lerpColors(LOW, MID, k / 0.55);
        else tint.lerpColors(MID, HIGH, (k - 0.55) / 0.45);
        m.setColorAt(i, tint);
      }
    }
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });

  return (
    <>
      <instancedMesh ref={mesh} args={[geometry, undefined, N * N]} castShadow receiveShadow frustumCulled={false}>
        <meshStandardMaterial roughness={0.42} metalness={0.05} />
      </instancedMesh>
      <mesh rotation-x={-Math.PI / 2} visible={false} onPointerMove={(e) => { aim.current = { x: e.point.x, z: e.point.z }; }} onPointerOut={() => { aim.current = { x: 99, z: 99 }; }}>
        <planeGeometry args={[80, 80]} />
      </mesh>
    </>
  );
}

function Rig() {
  const { camera, size } = useThree();
  useEffect(() => {
    camera.zoom = Math.max(46, Math.min(86, Math.max(size.width / 19, size.height / 12)));
    camera.lookAt(0, 0.6, 0);
    camera.updateProjectionMatrix();
  }, [camera, size]);
  return null;
}

export default function BlockField({ eventSource }) {
  const [awake, setAwake] = useState(!document.hidden);
  const [still, setStill] = useState(() => reducedMotion());
  useEffect(() => {
    const on = () => setAwake(!document.hidden);
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);
  return (
    <Canvas
      flat
      orthographic
      shadows="percentage"
      dpr={[1, 1.5]}
      frameloop={!awake ? 'never' : still ? 'demand' : 'always'}
      camera={{ position: [20, 17, 20], near: 0.1, far: 90, zoom: 60 }}
      eventSource={eventSource}
      eventPrefix="client"
      gl={{ antialias: true, powerPreference: 'low-power' }}
      aria-hidden
    >
      <color attach="background" args={['#04609b']} />
      <hemisphereLight args={['#dff2ff', '#4aa9e0', 1.9]} />
      <directionalLight position={[-9, 16, 7]} intensity={2.5} castShadow shadow-mapSize={[1024, 1024]} shadow-camera-left={-20} shadow-camera-right={20} shadow-camera-top={20} shadow-camera-bottom={-20} shadow-bias={-0.0006} />
      <Rig />
      <Field still={still} onSlow={() => setStill(true)} />
    </Canvas>
  );
}
