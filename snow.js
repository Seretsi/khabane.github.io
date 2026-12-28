// Background snowfall: three.js WebGPURenderer + TSL compute particles.
// Falls back to WebGL2 automatically on browsers without WebGPU.

import * as THREE from 'three/webgpu';
import { Fn, instanceIndex, instancedArray, uniform, hash, vec2, vec3, uv, length, smoothstep, float, varying } from 'three/tsl';
import { createSnowUpdate } from './snow-compute.js';

const COUNT = 400;

const canvas = document.getElementById('snowfall');
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

async function main() {
    const renderer = new THREE.WebGPURenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.setClearColor(0x000000, 0);
    await renderer.init();

    // Orthographic camera in CSS-pixel units, origin bottom-left.
    const camera = new THREE.OrthographicCamera(0, window.innerWidth, window.innerHeight, 0, -1, 1);
    const scene = new THREE.Scene();

    // --- GPU buffers ---------------------------------------------------------
    const positions  = instancedArray(COUNT, 'vec3');
    const velocities = instancedArray(COUNT, 'vec3');
    const attribs    = instancedArray(COUNT, 'vec2'); // x = diameter px, y = opacity
    const bounds     = uniform(new THREE.Vector2(window.innerWidth, window.innerHeight));

    // --- Init compute: scatter flakes across the screen (runs once) ----------
    const init = Fn(() => {
        const i = instanceIndex;
        positions.element(i).assign(vec3(
            hash(i).mul(bounds.x),
            hash(i.add(1)).mul(bounds.y),
            0
        ));
        velocities.element(i).assign(vec3(
            hash(i.add(2)).mul(0.5).sub(0.25), // drift
            hash(i.add(3)).mul(1.5).add(0.5),  // fall speed
            0
        ));
        attribs.element(i).assign(vec2(
            hash(i.add(4)).mul(3).add(1).mul(2), // diameter
            hash(i.add(5)).mul(0.6).add(0.2)     // opacity
        ));
    })().compute(COUNT);

    // --- Per-frame update: see snow-compute.js --------------------------------
    const update = createSnowUpdate({ positions, velocities, attribs, bounds, count: COUNT });

    // --- Render: one instanced sprite per particle ----------------------------
    const attr = attribs.toAttribute();
    const material = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false });
    material.positionNode = positions.toAttribute();
    material.scaleNode = attr.x;
    material.colorNode = vec3(1);
    const disc = float(1).sub(smoothstep(0.35, 0.5, length(uv().sub(0.5))));
    material.opacityNode = varying(attr.y).mul(disc);

    const snow = new THREE.Sprite(material);
    snow.count = COUNT;
    snow.frustumCulled = false;
    scene.add(snow);

    await renderer.computeAsync(init);

    window.addEventListener('resize', () => {
        const w = window.innerWidth, h = window.innerHeight;
        renderer.setSize(w, h, false);
        camera.right = w;
        camera.top = h;
        camera.updateProjectionMatrix();
        bounds.value.set(w, h);
        if (reduceMotion) renderer.render(scene, camera);
    });

    if (reduceMotion) {
        renderer.render(scene, camera);
        return;
    }

    renderer.setAnimationLoop(() => {
        renderer.compute(update);
        renderer.render(scene, camera);
    });
}

main().catch((err) => {
    // No WebGPU and no WebGL2: leave the page without the effect.
    console.warn('Snowfall disabled:', err);
});
