// Snow particle update — the per-frame compute kernel.
//
// This is yours to write. It runs once per particle per frame on the GPU
// (a WGSL compute shader under WebGPU; transform feedback under the WebGL2 fallback).
//
// Buffers (one element per particle, index = instanceIndex):
//   positions  vec3  x, y in CSS pixels (origin bottom-left, +y is up), z unused (keep 0)
//   velocities vec3  x = horizontal drift (px/frame @60fps), y = fall speed (px/frame @60fps), z unused
//   attribs    vec2  x = sprite diameter (px), y = opacity — read-only here, used by the material
//
// Uniforms:
//   bounds     vec2  viewport size in CSS pixels, updated on resize
//
// Handy TSL nodes (import from 'three/tsl'): deltaTime, time, sin, cos, hash, If, float, vec3, mod
//
// The 2D-canvas version this replaces did, per frame:
//   y -= speed
//   x += drift + sin(y * 0.01) * 0.3
//   if the flake fell below the bottom edge, respawn it just above the top at a random x
//
// Tips:
//   - Scale by deltaTime * 60 so motion is frame-rate independent.
//   - Write back with position.assign(...) / position.x.assign(...), or the compound ops
//     position.y.subAssign(...), position.x.addAssign(...).
//   - hash(instanceIndex.add(time)) gives a cheap per-particle random value in [0, 1).

import { Fn, instanceIndex } from 'three/tsl';
import {deltaTime, time, sin, cos, hash, If, float, vec3, mod} from 'three/tsl';

export function createSnowUpdate({ positions, velocities, attribs, bounds, count }) {
    return Fn(() => {
        const position = positions.element(instanceIndex);
        const velocity = velocities.element(instanceIndex);
        let diameter = attribs.element(instanceIndex).x;

        let step = deltaTime.mul(60);
        position.y.subAssign(velocity.y.mul(step));
        position.x.addAssign(velocity.x.add(sin(position.y.mul(float(0.01))).mul(float(0.3))).mul(step));
        If (position.y.lessThan(diameter.negate()), () => {
            position.y.assign(bounds.y.add(diameter));
            position.x.assign(hash(instanceIndex.toFloat().add(time)).mul(bounds.x));
        }); 
    })().compute(count);
}
