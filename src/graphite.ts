import * as T from 'three'

// The lathed parts have no UVs. Use a repeating, mipmapped microtexture
// projected on three axes so the finish wraps around the curved shoulder.
function grainTexture() {
  const size = 256
  const bytes = new Uint8Array(size * size * 4)
  let seed = 23
  for (let i = 0; i < bytes.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    bytes[i] = seed >>> 24
  }
  const texture = new T.DataTexture(bytes, size, size)
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.generateMipmaps = true
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.magFilter = T.LinearFilter
  texture.needsUpdate = true
  return texture
}

const grain = grainTexture()

export function graphite(mat: T.MeshStandardMaterial) {
  mat.color.setRGB(0.036, 0.037, 0.041)
  mat.roughness = 0.47
  mat.metalness = 0.32
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.grain = { value: grain }
    shader.vertexShader =
      'varying vec3 vSurface;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvSurface = (modelMatrix * vec4(position, 1.)).xyz;',
      )
    shader.fragmentShader =
      `
      uniform sampler2D grain;
      varying vec3 vSurface;
      vec4 coating(vec3 pos, vec3 w) {
        return texture2D(grain,pos.yz)*w.x + texture2D(grain,pos.xz)*w.y
             + texture2D(grain,pos.xy)*w.z - .5;
      }
    ` +
      shader.fragmentShader
        .replace(
          '#include <normal_fragment_maps>',
          `
      #include <normal_fragment_maps>
      vec3 w = pow(abs(inverseTransformDirection(normal,viewMatrix)),vec3(4.));
      w /= dot(w,vec3(1.));
      vec4 dust = coating(vSurface*27.,w);
      vec4 fleck = coating(vSurface*6.,w);
      vec4 finish = dust + .26*fleck;
      normal = normalize(normal + mat3(viewMatrix)*finish.xyz*.23);
      roughnessFactor = clamp(roughnessFactor + finish.w*.19,.32,.64);
      diffuseColor.rgb *= 1. + finish.w*.22;
    `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      // Contact darkening at the two socket seats and the rolled lip.
      float seat = length(vec2(abs(vSurface.x)-.01403,vSurface.z));
      float cavity = (1.-smoothstep(.009,.015,seat)) * (1.-smoothstep(.001,.005,abs(vSurface.y-.0547)));
      float lip = 1.-smoothstep(.0003,.002,abs(vSurface.y-.0118));
      outgoingLight *= (1.-.52*cavity)*(1.-.29*lip)*(.52+.48*smoothstep(0.,.006,vSurface.y));
      #include <opaque_fragment>
    `,
        )
  }
}
