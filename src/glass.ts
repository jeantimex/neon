import * as T from 'three'

// The GLB surface defines the outside diameter. Offset the phosphor inward
// along the swept tube normals, keeping the original mesh for the glass.
const wall = 0.00092

export function tubeLayers(mesh: T.Mesh, power: { value: number }) {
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
      float profile = .115 + .885 * pow(facing, 1.75);
      // Pinholes in the coating fade out below pixel resolution.
      vec3 pos = (vec4(-vViewPosition,0.) * viewMatrix).xyz + cameraPosition;
      vec3 cell = pos*1450.;
      float lod = 1.-smoothstep(.35,1.15,length(fwidth(cell)));
      vec3 seed = fract(floor(cell)*vec3(.1031,.11369,.13787));
      seed += dot(seed,seed.yzx+19.19);
      float speck = fract((seed.x+seed.y)*seed.z);
      float pore = 1.-smoothstep(.08,.29,length(fract(cell)-.5));
      profile *= 1. - lod * (.045*speck + .54*pore*step(.88,speck));
      vec3 unlit = outgoingLight * .45 + vec3(.04) + uTint * .075;
      vec3 neon = uTint * 3.85 * profile + outgoingLight * .045;
      outgoingLight = mix(outgoingLight, mix(unlit, neon, uPower), coverage);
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
      vec3 viewDir=normalize(vViewPosition);
      vec3 ray=inverseTransformDirection(reflect(-viewDir,normal),viewMatrix);
      float facing=saturate(dot(normal,viewDir));
      float fresnel=.04+.96*pow(1.-facing,5.);
      float rim=1.-smoothstep(.12,.67,facing);
      float key=strip(ray,vec3(-1.,.65,.35),vec3(1.,0.,0.),.082,.94);
      float fill=strip(ray,vec3(1.,.25,.4),vec3(1.,0.,0.),.061,.81);
      float top=strip(ray,vec3(.15,1.,-.3),vec3(0.,1.,0.),.085,1.2);
      vec3 highlights=vec3(1.,.96,.91)*key*.32+vec3(.78,.91,1.)*(fill*.22+top*.16);
      vec3 glow=coverage*uTint*uPower;
      float alpha=.045+.56*fresnel+.20*rim;
      vec3 reflections=min(totalSpecular,vec3(.6))*.35+highlights;
      outgoingLight=vec3(.014,.02,.028)+(reflections + glow*rim*.23)/alpha;
      diffuseColor.a=alpha;
      #include <opaque_fragment>
    `,
      )
  }
  const shell = new T.Mesh(mesh.geometry, glass)
  shell.name = 'Glass wall'
  mesh.add(shell)
}
