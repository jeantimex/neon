import { grain } from './graphite'
import * as T from 'three'

// The GLB surface defines the outside diameter. Offset the phosphor inward
// along the swept tube normals, keeping the original mesh for the glass.
const wall = 0.00082

// The lettering lies in one plane. Capture its actual shape and colors once,
// then intersect reflection rays with that plane as the viewer moves.
export function captureLetters(renderer: T.WebGLRenderer, tubes: T.Mesh[]) {
  const scene = new T.Scene()
  scene.background = new T.Color(0)
  const camera = new T.OrthographicCamera(-0.16, 0.16, 0.28, 0.12, 0.01, 0.25)
  camera.position.z = 0.1
  const target = new T.WebGLRenderTarget(512, 256, {
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  })
  for (const mesh of tubes) {
    const color = (mesh.material as T.MeshStandardMaterial).emissive
    if (color.getHex() === 0) continue
    const mat = new T.ShaderMaterial({
      uniforms: { tint: { value: color } },
      vertexShader: `attribute float _coating;
        varying float mask;
        void main(){
          mask=_coating;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader: `uniform vec3 tint;
        varying float mask;
        void main(){gl_FragColor=vec4(tint*mask,1.);}`,
    })
    const letter = new T.Mesh(mesh.geometry, mat)
    letter.applyMatrix4(mesh.matrixWorld)
    scene.add(letter)
  }
  const previous = renderer.getRenderTarget()
  renderer.setRenderTarget(target)
  renderer.render(scene, camera)
  renderer.setRenderTarget(previous)
  for (const part of scene.children)
    if (part instanceof T.Mesh) part.material.dispose()
  return target.texture
}

export function tubeLayers(
  mesh: T.Mesh,
  power: { value: number },
  letters: T.Texture,
) {
  const core = mesh.material as T.MeshStandardMaterial
  const tint = core.emissive.clone()
  core.emissive.set(0)
  core.color.setRGB(0.025, 0.026, 0.032)
  core.metalness = 0.18
  core.roughness = 0.4
  core.onBeforeCompile = (shader) => {
    shader.uniforms.uPower = power
    shader.uniforms.uTint = { value: tint }
    shader.uniforms.uWall = { value: wall }
    shader.vertexShader =
      `attribute float _coating;
      varying float coverage;
      uniform float uWall;
    ` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      transformed -= normalize(objectNormal) * uWall;
      coverage = _coating;
    `,
      )
    shader.fragmentShader =
      `varying float coverage;
      uniform float uPower;
      uniform vec3 uTint;
    ` +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      float facing = saturate(dot(normal,normalize(vViewPosition)));
      float profile = .14 + .86 * pow(facing, 1.86);
      // Pinholes in the coating fade out below pixel resolution.
      vec3 pos = (vec4(-vViewPosition,0.) * viewMatrix).xyz + cameraPosition;
      vec3 cell = pos*1450.;
      float lod = 1.-smoothstep(.35,1.15,length(fwidth(cell)));
      vec3 seed = fract(floor(cell)*vec3(.1031,.11369,.13787));
      seed += dot(seed,seed.yzx+19.19);
      float speck = fract((seed.x+seed.y)*seed.z);
      float pore = 1.-smoothstep(.08,.29,length(fract(cell)-.5));
      profile *= 1. - lod * (.045*speck + .22*pore*step(.88,speck));
      vec3 unlit = outgoingLight * .45 + vec3(.04) + uTint * .075;
      // Compress the bright phosphor before adding the separate glass glints.
      vec3 neon = min(uTint * 4.05 * profile,vec3(2.3,1.38,2.4));
      neon *= 1.-.82*lod*pore*step(.92,speck);
      neon += outgoingLight * .018;
      outgoingLight = mix(outgoingLight*.58, mix(unlit, neon, uPower), coverage);
      #include <opaque_fragment>
    `,
      )
  }

  const glass = new T.MeshStandardMaterial({
    color: 0x08090b,
    roughness: 0.19,
    metalness: 0,
    transparent: true,
    depthWrite: false,
    envMapIntensity: 0.34,
  })
  glass.onBeforeCompile = (shader) => {
    shader.uniforms.uGrain = { value: grain }
    shader.uniforms.uLetters = { value: letters }
    shader.uniforms.uPower = power
    shader.uniforms.uTint = { value: tint }
    shader.vertexShader =
      'attribute float _coating; varying float coverage;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ncoverage = _coating;',
      )
    shader.fragmentShader =
      `varying float coverage;
      uniform float uPower;
      uniform vec3 uTint;
      uniform sampler2D uLetters;
      uniform sampler2D uGrain;
      // Long studio lights reflected across the curved glass.
      float strip(vec3 ray,vec3 direction,vec3 across,float width,float lengthScale){
        vec3 n=normalize(direction);
        vec3 y=normalize(cross(n,across));
        vec3 x=cross(y,n);
        float d=dot(ray,n);
        vec2 uv=vec2(dot(ray,x),dot(ray,y))/max(.001,d);
        float aa=min(.12,fwidth(uv.x)*.55);
        float edge=(1.-smoothstep(width*.25,width+aa,abs(uv.x)))*width/(width+.48*aa);
        return edge*(1.-smoothstep(.25,1.,abs(uv.y)/lengthScale))*step(.1,d);
      }
    ` +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec3 pos=(vec4(-vViewPosition,0.)*viewMatrix).xyz+cameraPosition;
      vec3 viewDir=normalize(vViewPosition);
      vec3 worldN=inverseTransformDirection(normal,viewMatrix);
      // Smooth waviness from drawn glass and finer variations in the lacquer.
      vec2 st=vec2(pos.x+.41*pos.z,pos.y-.68*pos.z);
      vec3 ripple=texture2D(uGrain,st*.97).rgb-.5;
      vec3 textureN=texture2D(uGrain,st*6.).rgb-.5;
      vec3 distortion=ripple*.026+textureN*mix(.049,.012,coverage);
      normal=normalize(normal+mat3(viewMatrix)*distortion);
      vec3 ray=inverseTransformDirection(reflect(-viewDir,normal),viewMatrix);
      float facing=saturate(dot(normal,viewDir));
      float fresnel=.04+.96*pow(1.-facing,5.);
      float rim=1.-smoothstep(.12,.67,facing);
      float innerEdge=1.-smoothstep(.025,.12,abs(facing-.52));
      float key=strip(ray,vec3(-1.,.65,.35),vec3(1.,0.,0.),.082,.94);
      float fill=strip(ray,vec3(1.,.25,.4),vec3(1.,0.,0.),.061,.81);
      float top=strip(ray,vec3(.15,1.,-.3),vec3(0.,1.,0.),.085,1.2);
      vec3 highlights=vec3(1.,.96,.91)*key*.32+vec3(.78,.91,1.)*(fill*.22+top*.16);
      vec3 glow=coverage*uTint*uPower;
      float alpha=.036+.58*fresnel+.22*rim+.09*innerEdge;
      float black=1.-coverage;

      float travel=(.02015-pos.z)/max(.001,ray.z);
      vec2 uv=(pos.xy+ray.xy*travel-vec2(-.16,.12))/vec2(.32,.16);
      vec3 reflected=texture2D(uLetters,uv,1.).rgb;
      reflected *= smoothstep(.0,.1,ray.z)*smoothstep(0.,.004,travel)*(1.-smoothstep(.06,.18,travel));
      // Reflections brighten at grazing angles. Tiny flecks collect on top.
      vec4 flecks=texture2D(uGrain,st*8.);
      float grit=smoothstep(.71,.92,flecks.r)*smoothstep(.74,.98,flecks.g)*max(0.,worldN.y);
      vec3 reflections=min(totalSpecular,vec3(.72))*(.29+.73*black)
        +vec3(.62,.55,.46)*grit*(.47+black)
        +vec3(.7,.82,1.)*innerEdge*(.018+.035*black)
        +vec3(.64,.78,1.)*strip(ray,vec3(-.1,1.,.6),vec3(0.,0.,1.),.033,.92)*(.12+.18*black)
        +highlights*(.82+black)*(.86+1.9*fresnel)
        +reflected*black*uPower*(.49+fresnel);

      outgoingLight=vec3(.014,.02,.028)+(reflections + glow*rim*.29)/alpha;
      diffuseColor.a=alpha;
      #include <opaque_fragment>
    `,
      )
  }
  const shell = new T.Mesh(mesh.geometry, glass)
  shell.name = 'Glass wall'
  mesh.add(shell)
}
