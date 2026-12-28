// Background snowfall: three.js WebGPURenderer + TSL compute particles.
// Falls back to WebGL2 automatically on browsers without WebGPU.

import * as THREE from 'three/webgpu';
import { instancedArray, uniform, vec3, uv, length, smoothstep, float, varying } from 'three/tsl';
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

    const pos = positions.value.array, vel = velocities.value.array, att = attribs.value.array;
    for (let i = 0; i < COUNT; i++) {
        pos[i * 3]     = Math.random() * window.innerWidth;
        pos[i * 3 + 1] = Math.random() * window.innerHeight;
        vel[i * 3]     = Math.random() * 0.5 - 0.25;      // drift
        vel[i * 3 + 1] = Math.random() * 1.5 + 0.5;       // fall speed
        att[i * 2]     = (Math.random() * 3 + 1) * 2;     // diameter
        att[i * 2 + 1] = Math.random() * 0.6 + 0.2;       // opacity
    }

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
