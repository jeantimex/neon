import * as T from 'three'
import { grain } from './graphite'

// Bright panels are reflected in the lamp, while the visible backdrop stays soft.
export function studio(renderer: T.WebGLRenderer, scene: T.Scene) {
  const room = new T.Scene()
  room.background = new T.Color(0.115, 0.111, 0.108)
  const plane = new T.PlaneGeometry(1, 1)
  function panel(
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    r: number,
    g: number,
    b: number,
  ) {
    const card = new T.Mesh(
      plane,
      new T.MeshBasicMaterial({ color: new T.Color(r, g, b) }),
    )
    card.position.set(x, y, z)
    card.scale.set(width, height, 1)
    card.lookAt(0, 0, 0)
    room.add(card)
  }
  // Window, mullions, cool fill and a warm strip behind the desk.
  panel(-3, 1.18, 0.72, 1.45, 2.85, 10.4, 9.2, 8.3)
  panel(-3, 1.5, -0.51, 0.52, 2.82, 6, 5.6, 4.93)
  panel(3, 0.94, 0.15, 1.35, 2.25, 4.6, 7.1, 8.55)
  panel(0.5, 2.9, -1.3, 3.9, 0.54, 2.3, 2.6, 3.1)
  panel(-0.6, 0.97, -3, 3.2, 0.46, 6.5, 4.9, 3.55)
  panel(0.48, 1.9, 3, 2.4, 0.72, 1.14, 1.15, 1.25)
  panel(0.75, -1.1, 3, 4, 1.6, 0.025, 0.024, 0.027)
  const pmrem = new T.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(room, 0.012).texture
  room.children.forEach((c) => ((c as T.Mesh).material as T.Material).dispose())
  plane.dispose()
  pmrem.dispose()
  const backdrop = new T.Mesh(
    new T.SphereGeometry(4, 32, 16),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 direction;
      void main(){direction=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);}`,
      fragmentShader: `varying vec3 direction;
      void main(){
        vec3 d=normalize(direction);
        float left=exp(-3.*pow(abs(d.x+.61),2.));
        vec3 base=mix(vec3(.011,.013,.018),vec3(.054,.047,.042),left);
        gl_FragColor=vec4(base*exp(-3.8*abs(d.y+.07))+.005,1.);
      }`,
    }),
  )
  backdrop.frustumCulled = false
  backdrop.renderOrder = -3
  scene.add(backdrop)
}

export function desktop(scene: T.Scene, power: { value: number }) {
  const floor = new T.Mesh(
    new T.PlaneGeometry(6, 6),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uPower: power, grain: { value: grain } },
      vertexShader: `varying vec2 p;
      void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 p; uniform float uPower; uniform sampler2D grain;
      float spot(vec2 d){return exp(-dot(d,d));}
      void main(){
        float r=length(p);
        vec2 q=vec2(p.x,-p.y);
        vec3 V=normalize(cameraPosition-vec3(q.x,0.,q.y));
        float fine=texture2D(grain,q*14.).r-.5;
        float coarse=texture2D(grain,q*2.9).a-.5;
        float wear=texture2D(grain,q*vec2(2.,33.)).g-.5;
        float tooth=fine+.38*coarse+.23*wear;
        float contact=smoothstep(.051,.060,r)*.64+smoothstep(.05,.094,r)*.36;
        float ao=1.-.44*spot((q-vec2(.018,-.009))/vec2(.091,.063));
        vec3 c=vec3(.042,.039,.038)*(.56+.44*spot(q/.41));
        vec2 R=-V.xz;
        c+=vec3(.072,.061,.049)*spot((R-vec2(-.60,-.70))/vec2(.39,.46));
        c+=vec3(.018,.024,.032)*spot((R-vec2(.66,-.66))/.34);
        // A rough tabletop stretches reflected light towards the viewer.
        vec2 along=V.xz/max(.01,length(V.xz));
        vec2 across=vec2(along.y,-along.x);
        vec2 footprint=vec2(.057,.19);
        vec2 blue=q+vec2(.102,.0)-along*.12;
        vec2 red=q-vec2(.11,.0)-along*.12;
        c+=uPower*(vec3(.004,.022,.054)*spot(vec2(dot(blue,across),dot(blue,along))/footprint)
          +vec3(.025,.006,.003)*spot(vec2(dot(red,across),dot(red,along))/footprint));
        // Fine, sparse dust catches light on the desk.
        vec4 mote=texture2D(grain,q*9.);
        c+=vec3(.18,.15,.115)*smoothstep(.72,.98,mote.r)*smoothstep(.71,.96,mote.g);
        c*=ao*(.065+.935*contact)*(1.+tooth*.42);
        gl_FragColor=vec4(c,1.-smoothstep(.18,.88,r));
      }`,
    }),
  )
  floor.rotation.x = -Math.PI / 2
  floor.renderOrder = -1
  scene.add(floor)
  const shadow = new T.Mesh(
    floor.geometry,
    new T.ShadowMaterial({ opacity: 0.52, depthWrite: false }),
  )
  shadow.rotation.copy(floor.rotation)
  shadow.receiveShadow = true
  shadow.material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec2 ground;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nground=position.xy;',
      )
    shader.fragmentShader =
      'varying vec2 ground;\n' +
      shader.fragmentShader.replace(
        '#include <tonemapping_fragment>',
        'gl_FragColor.a*=1.-smoothstep(.058,.175,length(ground));',
      )
  }
  scene.add(shadow)
}
