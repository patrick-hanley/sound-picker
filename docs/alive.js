// Paints one picture on a full-screen canvas and lets sound move the paint.
// Positions are fractions of the picture: x from the left, y from the top.

const VERT = `attribute vec2 p; varying vec2 v; void main(){ v=vec2(p.x*.5+.5,.5-p.y*.5); gl_Position=vec4(p,0.,1.); }`;

const FRAG = `precision highp float;
varying vec2 v;
uniform sampler2D tex;
uniform vec2 img, span, org, src;
uniform float t, lvl, radius, night, speak, ring, sway, flash, flap, hop, troll, eye, jaw;

float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
vec3 paint(vec2 u){ return texture2D(tex,1.-abs(1.-abs(u))).rgb; }   // past the edge, the picture is mirrored

float lum0(vec3 c){ return dot(c,vec3(.3,.59,.11)); }

void main(){
  float ia=img.x/img.y;
  vec2 u=org+v*span, place=u;
  vec2 k=vec2(ia,1.);                       // makes distances round on the picture
  u+=(vec2(noise(vec2(t*31.,1.)),noise(vec2(7.,t*29.)))-.5)*lvl*.010*(speak+troll);

  vec2 d=(u-src)*k; float r=length(d); vec2 n=d/max(r,1e-4);
  // air pushed out from the mouth
  u-=n/k*sin(r*46.-t*24.)*lvl*.0042*exp(-r*2.2)*(speak+troll*.8);
  // the thing making the noise swells
  float b=exp(-pow(r/radius,2.)*1.4);
  u-=d/k*b*lvl*.20*speak;
  // rings on water
  u+=n/k*sin(r*70.-t*9.)*ring*(.0012+lvl*.0085)*exp(-r*1.6);
  // wind
  float w=noise(vec2(u.x*3.-t*1.6,u.y*4.));
  u.x+=(w-.5)*sway*(.004+lvl*.045)*(1.-u.y*.6);
  u.y+=(noise(vec2(u.x*5.+t*1.3,u.y*3.))-.5)*sway*lvl*.016;

  // wings beat about the middle; a crowd jumps, each a little out of step
  u.y+=sin(t*24.)*flap*lvl*.16*abs(u.x-src.x);
  u.y+=abs(sin(t*8.+floor(u.x*11.)*2.1))*hop*lvl*.05*smoothstep(.64,.56,u.x)*smoothstep(.12,.3,u.y);

  vec3 c; float cav=0., tooth=0., depth=0.;
  if(troll>.5){
    u.x+=sin(u.y*70.+t*26.)*lvl*.0035*smoothstep(.62,.25,u.y);      // the firs shiver
    vec2 m=vec2(.503,.716);
    float dx=(u.x-m.x)/.128;
    float lens=pow(max(0.,1.-dx*dx),.62);
    float hair=(noise(vec2(u.x*120.,3.))-.5)*.016+(noise(vec2(u.x*46.,9.))-.5)*.022;
    float top=m.y-jaw*lens*.018+hair*jaw*lens, bot=m.y+jaw*lens*(.108+(noise(vec2(u.x*90.,21.))-.5)*.020);
    if(u.y>top&&u.y<bot){
      cav=1.; depth=(u.y-top)/max(bot-top,1e-4);
      for(int i=0;i<3;i++){                                          // three old teeth, none of them straight
        vec3 q=i==0?vec3(-.062,.021,.040):i==1?vec3(-.004,.015,.022):vec3(.060,.018,.033);
        float up=(bot-u.y)/(q.z*jaw+1e-4), tx=abs(u.x-m.x-q.x-up*.006*q.x*20.)/q.y;
        tooth=max(tooth,smoothstep(1.,.88,pow(tx,2.6)+pow(max(up,0.),2.2)+(noise(u*260.)-.5)*.25));
      }
    }
    // the chin and cheeks are drawn down with the jaw, less and less away from the mouth
    float pull=jaw*.108*exp(-dx*dx*1.2)*smoothstep(m.y-.01,m.y+.10,u.y)*(1.-smoothstep(m.y+.12,m.y+.28,u.y));
    float lip=(u.y<=top?1.:0.)*jaw*lens*.018*(1.-smoothstep(0.,.1,top-u.y));
    u.y+=lip-pull;
    c=paint(u);
    // the eyelid is bark borrowed from his own forehead
    vec2 e=(u-vec2(.617,.513))*vec2(ia,1.); float er=length(e*vec2(1.,1.12));
    vec3 lid=mix(paint(u+vec2(.03,-.135)),paint(u+vec2(-.04,.16)),smoothstep(-.06,.07,e.y+(noise(u*60.)-.5)*.05));
    float covered=1.-smoothstep(.050,.094,er+(noise(u*80.)-.5)*.03);
    float slit=eye*.074*sqrt(max(0.,1.-pow(e.x/.082,2.)));
    float shown=smoothstep(slit,slit-.012,abs(e.y))*step(.01,eye);
    c=mix(c,lid,covered*(1.-shown));
    vec3 throat=mix(vec3(.05,.025,.06),vec3(.34,.07,.07),pow(depth,2.2)*.8+lvl*.15);
    throat*=.75+.5*noise(u*vec2(90.,30.));
    vec3 bone=paint(vec2(.5+(u.x-m.x)*.3,.075))*vec3(.93,.86,.70)*(.72+.28*depth);
    c=mix(c,mix(throat,bone,tooth),cav);
    // night falls, and the eye is the only lamp
    float el=length((u-vec2(.617,.513))*k), ml=length((u-vec2(.49,.075))*k);
    c=mix(vec3(lum0(c)),c,1.45);
    vec3 dusk=vec3(.30,.29,.52)+vec3(.50,.56,.60)*exp(-ml*ml*9.)*.9;
    vec3 nightc=pow(c,vec3(1.25))*dusk*1.25;
    nightc+=c*vec3(1.15,.78,.34)*eye*(.50+lvl*.62)*exp(-el*5.2);
    nightc+=vec3(1.,.80,.36)*eye*(.35+lvl*.5)*exp(-el*el*230.);
    c=mix(c,nightc,night);
  } else {
    c=paint(u);
    c=mix(c,pow(c,vec3(1.12))*vec3(.86,.86,.95),night);
    c*=1.+b*lvl*.35;
    c+=vec3(.75,.82,1.)*flash*pow(lvl,1.6)*(.5+.5*noise(vec2(t*3.,0.)))*.8;
    // where the picture ends, its own colours go on, dim and out of focus
    vec3 far=texture2D(tex,clamp(place,.02,.98),6.5).rgb*vec3(.30,.27,.42);
    vec2 edge=smoothstep(vec2(-.004),vec2(.004),place)*smoothstep(vec2(1.004),vec2(.996),place);
    c=mix(far,c,edge.x*edge.y);
  }
  vec2 q=v-.5; c*=1.-dot(q,q)*.55*night*troll;
  gl_FragColor=vec4(c,1.);
}`;

const LEVELS = ["lvl", "radius", "night", "speak", "ring", "sway", "flash", "flap", "hop", "troll", "eye", "jaw"];
const UNIFORMS = ["img", "span", "org", "src", "t", ...LEVELS];
const LEAST_SHOWN = .62;   // a picture is never cropped to less than this much of its width or height

export class Stage {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = this.gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "low-power" });
    this.ok = !!gl;
    this.textures = new Map();
    this.p = { focus: [.5, .5], src: [.5, .5], night: 0, eye: 0, jaw: 0 };
    if (!gl) return;
    const prog = gl.createProgram();
    for (const [type, text] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
      const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.error(gl.getShaderInfoLog(s)); this.ok = false; return; }
      gl.attachShader(prog, s);
    }
    gl.linkProgram(prog); gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.bindAttribLocation(prog, 0, "p");
    gl.vertexAttribPointer(gl.getAttribLocation(prog, "p"), 2, gl.FLOAT, false, 0, 0);
    this.u = Object.fromEntries(UNIFORMS.map((n) => [n, gl.getUniformLocation(prog, n)]));
  }

  // Show a loaded <img>. The eight most recent pictures stay on the graphics card.
  show(image, params) {
    Object.assign(this.p, { zoom: 1, radius: .2, lvl: 0, speak: 0, ring: 0, sway: 0, flash: 0, flap: 0, hop: 0, troll: 0 }, params);
    this.image = image;
    if (!this.ok) return;
    const gl = this.gl;
    let tx = this.textures.get(image.src);
    if (tx) this.textures.delete(image.src);
    else {
      tx = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tx);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
      gl.generateMipmap(gl.TEXTURE_2D);
      for (const [k, val] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]])
        gl.texParameteri(gl.TEXTURE_2D, k, val);
    }
    this.textures.set(image.src, tx);
    if (this.textures.size > 8) { const [old, dead] = this.textures.entries().next().value; gl.deleteTexture(dead); this.textures.delete(old); }
    this.tx = tx;
  }

  draw(time) {
    if (!this.ok || !this.tx) return;
    const { gl, u, p, canvas } = this;
    const dpr = Math.min(devicePixelRatio || 1, 2), w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
    if (!w || !h) return;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
    gl.bindTexture(gl.TEXTURE_2D, this.tx);
    const ia = this.image.naturalWidth / this.image.naturalHeight, ra = w / h;
    let span = ra > ia ? [1, ia / ra] : [ra / ia, 1];
    if (!p.troll) { const k = Math.max(1, LEAST_SHOWN / Math.min(...span)); span = span.map((s) => s * k); }
    span = span.map((s) => s / p.zoom);
    const org = span.map((s, i) => s >= 1 ? (1 - s) * (i ? .32 : .5) : Math.min(1 - s, Math.max(0, p.focus[i] - s / 2)));
    gl.uniform2f(u.img, this.image.naturalWidth, this.image.naturalHeight);
    gl.uniform2f(u.span, ...span); gl.uniform2f(u.org, ...org); gl.uniform2f(u.src, ...p.src); gl.uniform1f(u.t, time % 1000);
    for (const n of LEVELS) gl.uniform1f(u[n], p[n]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
