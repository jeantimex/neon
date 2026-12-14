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

export const grain = grainTexture()

export function graphite(
  mat: T.MeshStandardMaterial,
  letters: T.Texture,
  power: { value: number },
) {
  mat.color.setRGB(0.032, 0.033, 0.036)
  mat.roughness = 0.367
  mat.metalness = 0.42
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.letterMap = { value: letters }
    shader.uniforms.neonPower = power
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
      uniform sampler2D letterMap;
      uniform float neonPower;
      varying vec3 vSurface;
      // Integrate one broad specular lobe per letter. The map supplies its
      // average color and coverage, while the reflection follows the camera.
      vec3 reflection(vec3 ray, vec2 center) {
        vec3 d = normalize(vec3(center,.02015)-vSurface);
        float alignment = max(0.,dot(ray,d));
        vec2 uv = (center-vec2(-.16,.12))/vec2(.32,.16);
        return textureLod(letterMap,uv,6.).rgb*pow(alignment,18.);
      }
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
      vec3 N = inverseTransformDirection(normal,viewMatrix);
      vec3 w = pow(abs(N),vec3(4.));
      w /= dot(w,vec3(1.));
      vec4 dust = coating(vSurface*33.,w);
      vec4 fleck = coating(vSurface*8.5,w);
      vec4 finish = dust + .27*fleck;
      // Shallow molded ridge around the flat socket platform.
      float radius = length(vSurface.xz);
      float ridge = (radius-.0217)/.0011;
      float band = exp(-ridge*ridge)*smoothstep(.051,.054,vSurface.y);
      vec3 bevel = vec3(vSurface.x,0.,vSurface.z)*ridge*band*18.;
      normal = normalize(normal + mat3(viewMatrix)*(finish.xyz*.245+bevel));
      roughnessFactor = clamp(roughnessFactor + finish.w*.13,.32,.64);
      diffuseColor.rgb *= 1. + finish.w*.28;
    `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      // The matte enamel only resolves a diffuse, low-frequency image of the letters.
      vec3 R = reflect(normalize(vSurface-cameraPosition),N);
      vec3 reflected = reflection(R,vec2(-.104,.203))
        +reflection(R,vec2(-.048,.199))+reflection(R,vec2(.0,.201))
        +reflection(R,vec2(.049,.191))+reflection(R,vec2(.085,.221))
        +reflection(R,vec2(.119,.211));
      outgoingLight += reflected*neonPower*.035;
      // Contact darkening at the two socket seats and the rolled lip.
      float seat = length(vec2(abs(vSurface.x)-.01403,vSurface.z));
      float cavity = (1.-smoothstep(.0099,.0145,seat)) * (1.-smoothstep(.001,.005,abs(vSurface.y-.0547)));
      float lip = 1.-smoothstep(.0003,.002,abs(vSurface.y-.0118));
      outgoingLight *= (1.-.69*cavity)*(1.-.29*lip)*(1.-.2*band)*(.37+.63*smoothstep(0.,.007,vSurface.y));
      #include <opaque_fragment>
    `,
        )
  }
}
