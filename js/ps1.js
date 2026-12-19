/* ------------------------------------------------------------------
   PS1-конвейер: вершинный «снап» в экранную сетку, аффинное наложение
   текстур, вершинный свет, линейный туман, 15-битный цвет с дизерингом.
------------------------------------------------------------------- */
(function () {
  const C = (window.Catacombs = window.Catacombs || {});

  const RES = new THREE.Vector2(480, 270);

  // Общие юниформы: один объект на все материалы, чтобы не бегать по списку.
  const shared = {
    uSnapRes: { value: RES.clone() },
    uFogColor: { value: new THREE.Color(0x04050a) },
    uFogNear: { value: 5.0 },
    uFogFar: { value: 27.0 },
    uAmbient: { value: new THREE.Color(0x0e1219) },
    uLightPos: { value: new THREE.Vector3(0, 2, 0) },
    uLightDir: { value: new THREE.Vector3(0, 0, -1) },
    uLightColor: { value: new THREE.Color(0xffd7a0) },
    uLightRange: { value: 21.0 },
    uLightCos: { value: Math.cos(THREE.MathUtils.degToRad(38)) },
    uLightPenumbra: { value: Math.cos(THREE.MathUtils.degToRad(20)) },
    uLightIntensity: { value: 0.0 },
    uEyePos: { value: new THREE.Vector3() },
    uEyeLightColor: { value: new THREE.Color(0x3a4a62) },
    uEyeLightRange: { value: 4.2 },
    uEyeLightIntensity: { value: 0.8 },
  };

  const VERT = /* glsl */ `
    uniform vec2 uSnapRes;
    attribute vec3 color;
    attribute vec3 aGlow;

    varying vec2 vUv;
    varying float vW;
    varying vec3 vColor;
    varying vec3 vGlow;
    varying vec3 vWorldPos;
    varying vec3 vNormal;
    varying float vFogDepth;

    void main() {
      vec4 world = modelMatrix * vec4(position, 1.0);
      vWorldPos = world.xyz;
      vNormal = normalize(mat3(modelMatrix) * normal);

      vec4 mv = viewMatrix * world;
      vFogDepth = -mv.z;

      vec4 clip = projectionMatrix * mv;
      float w = clip.w;
      if (abs(w) < 0.00001) w = 0.00001;
      vec2 ndc = clip.xy / w;

      // снап вершин в пиксельную сетку
      vec2 px = (ndc * 0.5 + 0.5) * uSnapRes;
      px = floor(px + 0.5);
      ndc = (px / uSnapRes) * 2.0 - 1.0;
      clip.xy = ndc * w;
      gl_Position = clip;

      // аффинные текстуры: интерполируем uv*w, в фрагменте делим на w
      vW = w;
      vUv = uv * w;
      vColor = color;
      vGlow = aGlow;
    }
  `;

  const FRAG = /* glsl */ `
    uniform sampler2D uMap;
    uniform vec3 uTint;
    uniform vec3 uFogColor;
    uniform float uFogNear;
    uniform float uFogFar;
    uniform vec3 uAmbient;
    uniform vec3 uLightPos;
    uniform vec3 uLightDir;
    uniform vec3 uLightColor;
    uniform float uLightRange;
    uniform float uLightCos;
    uniform float uLightPenumbra;
    uniform float uLightIntensity;
    uniform vec3 uEyePos;
    uniform vec3 uEyeLightColor;
    uniform float uEyeLightRange;
    uniform float uEyeLightIntensity;
    uniform float uAlphaTest;
    uniform float uSelfLight;

    varying vec2 vUv;
    varying float vW;
    varying vec3 vColor;
    varying vec3 vGlow;
    varying vec3 vWorldPos;
    varying vec3 vNormal;
    varying float vFogDepth;

    void main() {
      vec2 uv = vUv / max(vW, 0.00001);
      vec4 tex = texture2D(uMap, uv);
      if (tex.a < uAlphaTest) discard;

      vec3 N = normalize(vNormal);
      if (!gl_FrontFacing) N = -N;

      // фонарь
      vec3 toLight = uLightPos - vWorldPos;
      float dist = length(toLight);
      vec3 L = toLight / max(dist, 0.0001);
      float cone = smoothstep(uLightCos, uLightPenumbra, dot(-L, uLightDir));
      float atten = clamp(1.0 - dist / uLightRange, 0.0, 1.0);
      atten *= atten;
      float diff = max(dot(N, L), 0.0) * 0.82 + 0.18;
      vec3 light = uLightColor * (cone * atten * diff * uLightIntensity);

      // слабый свет у самой камеры — чтобы не быть совсем слепым
      vec3 toEye = uEyePos - vWorldPos;
      float dEye = length(toEye);
      float aEye = clamp(1.0 - dEye / uEyeLightRange, 0.0, 1.0);
      float diffEye = max(dot(N, toEye / max(dEye, 0.0001)), 0.0) * 0.7 + 0.3;
      vec3 eyeLight = uEyeLightColor * (aEye * aEye * diffEye * uEyeLightIntensity);

      vec3 ambient = uAmbient * (0.7 + 0.3 * N.y);
      vec3 lit = (ambient + light + eyeLight) * vColor + vGlow + uSelfLight;

      vec3 col = tex.rgb * uTint * lit * 1.28;

      float fogF = smoothstep(uFogNear, uFogFar, vFogDepth);
      col = mix(col, uFogColor, fogF);

      gl_FragColor = vec4(col, 1.0);
    }
  `;

  const WHITE = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat);
  WHITE.needsUpdate = true;

  class PS1Material extends THREE.ShaderMaterial {
    constructor(opts = {}) {
      const uniforms = Object.assign({}, shared, {
        uMap: { value: opts.map || WHITE },
        uTint: { value: new THREE.Color(opts.tint === undefined ? 0xffffff : opts.tint) },
        uAlphaTest: { value: opts.alphaTest === undefined ? 0.01 : opts.alphaTest },
        uSelfLight: { value: opts.selfLight === undefined ? 0 : opts.selfLight },
      });
      super({
        uniforms,
        vertexShader: VERT,
        fragmentShader: FRAG,
        side: opts.side || THREE.FrontSide,
        transparent: !!opts.transparent,
        depthWrite: opts.depthWrite === undefined ? true : opts.depthWrite,
        polygonOffset: !!opts.polygonOffset,
        polygonOffsetFactor: opts.polygonOffsetFactor || 0,
        polygonOffsetUnits: opts.polygonOffsetUnits || 0,
      });
    }
  }

  // ---------------------------------------------------------------- POST
  const POST_VERT = /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }
  `;

  const POST_FRAG = /* glsl */ `
    precision highp float;
    uniform sampler2D tDiffuse;
    uniform vec2 uRes;
    uniform float uTime;
    uniform float uDanger;
    uniform float uNight;
    uniform float uCam;
    varying vec2 vUv;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }
    float bayer2(vec2 a) {
      a = floor(a);
      return fract(a.x / 2.0 + a.y * a.y * 0.75);
    }
    float bayer4(vec2 a) {
      return bayer2(0.5 * a) * 0.25 + bayer2(a);
    }

    void main() {
      vec2 uv = vUv;
      vec3 c;

      if (uCam > 0.5) {
        // «как из видеокамеры»: дрожание строк, хроматика, развёртка
        float line = floor(uv.y * uRes.y);
        float jit = (hash(vec2(line, floor(uTime * 24.0))) - 0.5) * 0.0012;
        vec2 cuv = uv + vec2(jit, 0.0);
        vec2 dir = cuv - 0.5;
        float cr = texture2D(tDiffuse, cuv + dir * 0.0026).r;
        float cg = texture2D(tDiffuse, cuv).g;
        float cb = texture2D(tDiffuse, cuv - dir * 0.0026).b;
        c = vec3(cr, cg, cb);
        // лёгкая видеогрязь: приглушённые цвета, холодноватые тени
        float lum = dot(c, vec3(0.299, 0.587, 0.114));
        c = mix(c, vec3(lum) * vec3(0.94, 1.0, 0.96), 0.16);
        c *= vec3(0.98, 1.0, 0.95);
      } else {
        c = texture2D(tDiffuse, uv).rgb;
      }

      if (uCam > 0.5 && uNight > 0.5) {
        float l = dot(c, vec3(0.299, 0.587, 0.114));
        l = pow(clamp(l, 0.0, 1.0), 0.72) * 2.1;
        c = vec3(l * 0.16, l * 1.0, l * 0.34);
        c += (hash(uv * uRes + fract(uTime) * 97.0) - 0.5) * 0.16;
        c *= 0.92;
      }

      if (uCam > 0.5) {
        // строчная развёртка
        c *= 0.945 + 0.055 * sin(uv.y * uRes.y * 6.28318);
        // бегущая полоса трекинга
        float band = fract(uTime * 0.06);
        float bd = abs(fract(uv.y - band + 0.5) - 0.5);
        c *= 1.0 - 0.16 * smoothstep(0.07, 0.0, bd);
        c += (hash(vec2(floor(uv.y * uRes.y), floor(uTime * 30.0))) - 0.5) * 0.025 * smoothstep(0.07, 0.0, bd);
      }

      // 15-битный цвет + упорядоченный дизеринг
      c = pow(clamp(c, 0.0, 1.0), vec3(0.82)) * 1.02;
      float d = bayer4(gl_FragCoord.xy) - 0.5;
      c = floor(c * 31.0 + d + 0.5) / 31.0;

      // зерно
      float grainAmp = uCam > 0.5 ? 0.05 : 0.035;
      float g = hash(uv * uRes + fract(uTime * 0.7) * 133.0) - 0.5;
      c += g * grainAmp;

      // виньетка
      vec2 q = (uv - 0.5) * vec2(1.18, 1.0);
      float vig = smoothstep(1.05, 0.25, length(q) * 1.45);
      c *= 0.25 + 0.75 * vig;

      // красная пульсация опасности
      c.r += uDanger * 0.11 * (0.5 + 0.5 * sin(uTime * 7.0));
      c.g *= 1.0 - uDanger * 0.05;

      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }
  `;

  class PostFX {
    constructor(renderer, width, height) {
      this.renderer = renderer;
      this.width = width;
      this.height = height;

      this.target = new THREE.WebGLRenderTarget(width, height, {
        minFilter: THREE.NearestFilter,
        magFilter: THREE.NearestFilter,
        format: THREE.RGBAFormat,
        depthBuffer: true,
        stencilBuffer: false,
      });
      this.target.texture.generateMipmaps = false;

      this.scene = new THREE.Scene();
      this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      this.material = new THREE.ShaderMaterial({
        uniforms: {
          tDiffuse: { value: this.target.texture },
          uRes: { value: new THREE.Vector2(width, height) },
          uTime: { value: 0 },
          uDanger: { value: 0 },
          uNight: { value: 0 },
          uCam: { value: 0 },
        },
        vertexShader: POST_VERT,
        fragmentShader: POST_FRAG,
        depthTest: false,
        depthWrite: false,
      });
      const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
      quad.frustumCulled = false;
      this.scene.add(quad);
    }

    render(scene, camera, time) {
      this.material.uniforms.uTime.value = time;
      const r = this.renderer;
      r.setRenderTarget(this.target);
      r.clear();
      r.render(scene, camera);
      r.setRenderTarget(null);
      r.render(this.scene, this.camera);
    }
  }

  C.PS1 = {
    RES,
    shared,
    PS1Material,
    PostFX,
    createMaterial: (opts) => new PS1Material(opts),
  };
})();
