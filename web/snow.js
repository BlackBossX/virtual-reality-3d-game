import * as THREE from 'three';

// One repeating noise tile keeps patch edges aligned across adjacent meshes.
function snowMask() {
  const pixels = new Uint8Array(64 * 64);
  let seed = 471;
  for (let i = 0; i < pixels.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    pixels[i] = seed >>> 24;
  }
  const mask = new THREE.DataTexture(pixels, 64, 64, THREE.RedFormat);
  mask.wrapS = mask.wrapT = THREE.RepeatWrapping;
  mask.magFilter = THREE.LinearFilter;
  mask.minFilter = THREE.LinearMipmapLinearFilter;
  mask.generateMipmaps = true;
  mask.needsUpdate = true;
  return mask;
}

export function coverCampus(root) {
  const mask = snowMask();
  const materials = new Set();
  root.traverse(object => {
    if (object.isMesh) materials.add(object.material);
  });
  for (const material of materials) {
    let coverage;
    if (/^Lawn/.test(material.name)) coverage = .89;
    else if (/^Asphalt/.test(material.name)) coverage = .28;
    else if (/^Concrete pavers|concrete treads/.test(material.name)) coverage = .59;
    else if (/roof|canopy|^Foliage|green planting/i.test(material.name)) coverage = .82;
    else continue;

    const ground = /^Lawn|^Asphalt|^Concrete pavers/.test(material.name);
    material.customProgramCacheKey = () => ground ? 'ground-snow' : 'campus-snow';
    material.onBeforeCompile = shader => {
      shader.uniforms.snowCoverage = {value: coverage};
      shader.uniforms.snowMask = {value: mask};
      const varyings = 'varying float snowFacing; varying vec2 snowPosition;\n';
      shader.vertexShader = varyings + shader.vertexShader.replace(
        '#include <defaultnormal_vertex>',
        `#include <defaultnormal_vertex>
         snowPosition = (modelMatrix * vec4(position, 1.0)).xz;
         snowFacing = ${ground ? '1.0' : 'smoothstep(0.15, 0.75, transformDirectionByInverseViewMatrix(transformedNormal, viewMatrix).y)'};`
      );
      shader.fragmentShader = varyings + 'uniform float snowCoverage; uniform sampler2D snowMask;\n' +
        shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
          float drift = texture2D(snowMask, snowPosition / 256.0).r * 0.65
                      + texture2D(snowMask, snowPosition / 74.0).r * 0.25
                      + texture2D(snowMask, snowPosition / 18.0).r * 0.10;
          float patchCover = smoothstep(0.55, 0.64, drift);
          float grain = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
          vec3 snow = vec3(0.73, 0.83, 0.94) * (0.78 + 0.42 * grain);
          diffuseColor.rgb = mix(diffuseColor.rgb, snow, patchCover * snowFacing * snowCoverage);`);
    };
  }
}

export function createSnowfall(scene, pixelRatio, count = 1400) {
  const seeds = new Float32Array(count * 3);
  for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
  const material = new THREE.ShaderMaterial({
    uniforms: {
      center: {value: new THREE.Vector3()},
      seconds: {value: 0},
      pixelRatio: {value: pixelRatio},
    },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      uniform vec3 center;
      uniform float seconds;
      uniform float pixelRatio;
      varying float opacity;
      void main() {
        vec3 span = vec3(36.0, 15.0, 36.0);
        vec3 p = position * span;
        p.y -= seconds * (0.7 + position.x * 0.8);
        p.x += 0.45 * sin(seconds * 0.8 + position.z * 30.0);
        p.z += seconds * 0.19;
        // Wrap in world space so walking and turning never drag the flakes along.
        vec3 offset = mod(p - center + vec3(18.0, 4.0, 18.0), span) - vec3(18.0, 4.0, 18.0);
        float distanceToPlayer = length(offset);
        opacity = smoothstep(0.7, 2.2, distanceToPlayer) * (1.0 - smoothstep(12.0, 18.0, distanceToPlayer));
        gl_Position = projectionMatrix * viewMatrix * vec4(center + offset, 1.0);
        gl_PointSize = pixelRatio * clamp((16.0 + position.y * 16.0) / max(distanceToPlayer, 1.0), 1.5, 5.0);
      }`,
    fragmentShader: `
      varying float opacity;
      void main() {
        float radius = length(gl_PointCoord - 0.5);
        gl_FragColor = vec4(1.0, 1.0, 1.0, opacity * (1.0 - smoothstep(0.26, 0.5, radius)));
      }`,
  });
  const flakes = new THREE.Points(geometry, material);
  flakes.frustumCulled = false;
  scene.add(flakes);
  return (player, dt, reducedMotion) => {
    flakes.visible = !reducedMotion;
    material.uniforms.center.value.copy(player);
    material.uniforms.seconds.value += dt;
  };
}
