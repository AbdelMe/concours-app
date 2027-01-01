// Maquette 3D de l'accueil : un panneau de zellige où chaque étoile est un concours ouvert.
// Hauteur = nombre de postes ; couleur = type d'administration ; devant = date limite la plus proche.
// WebGL2 sans bibliothèque. On ne dessine que quand quelque chose bouge, pour ménager les téléphones.

const AZIMUT = -0.66, HAUTEUR_VUE = 0.6, OUVERTURE = 0.5; // position de départ de la caméra, en radians
const BAS = 0.09;    // hauteur d'une étoile vide
const SOCLE = 0.85;  // épaisseur du socle
const FRISE = 1 / 3;  // côté des petits carreaux du bord
const CADRE = 0.72;  // largeur du bord, frise comprise

// Couleurs du support et lumière, de jour et de nuit. Les étoiles prennent les couleurs de style.css.
const EMAUX = { etat: '--azur', etablissement: '--emeraude', collectivite: '--safran' };
const THEMES = {
  jour: {
    blanc: '#f6f5ef', platre: '#f1f1ee', frise: '#1c39b8', brillantF: 0.8, ombre: '#07124a',
    soleil: [0.86, 0.8, 0.7], ciel: [0.44, 0.48, 0.58], sol: [0.13, 0.18, 0.44], reflet: [5.2, 5.4, 5.8],
  },
  nuit: {
    blanc: '#2c3a7a', platre: '#222e66', frise: '#16236b', brillantF: 0.35, ombre: '#01030f',
    soleil: [0.72, 0.74, 0.86], ciel: [0.3, 0.34, 0.5], sol: [0.06, 0.08, 0.24], reflet: [3.2, 3.8, 5.4],
  },
};

const lin = (hex) => [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
const melange = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const borne = (v, a, b) => Math.min(b, Math.max(a, v));
const alea = (i) => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
const nuance = (c, i, force = 0.34) => c.map((v) => v * (1 - force / 2 + force * alea(i + 300))); // chaque carreau a sa teinte, comme le vrai zellige
const hauteur = (postes) => 0.25 + 0.84 * Math.log10(Math.max(1, postes || 1));

// --- Petites matrices (colonnes d'abord, comme WebGL) ---
const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let l = 0; l < 4; l++) o[c * 4 + l] = a[l] * b[c * 4] + a[4 + l] * b[c * 4 + 1] + a[8 + l] * b[c * 4 + 2] + a[12 + l] * b[c * 4 + 3]; return o; };
const pdt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unite = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); };
const croix3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function vue(oeil, vers) { // « vers » : direction unitaire de la cible vers l'œil
  const d = unite(croix3([0, 1, 0], vers)), h = croix3(vers, d);
  return { d, h, m: new Float32Array([d[0], h[0], vers[0], 0, d[1], h[1], vers[1], 0, d[2], h[2], vers[2], 0, -pdt(d, oeil), -pdt(h, oeil), -pdt(vers, oeil), 1]) };
}

// --- Formes ---
const R = 0.5, r = R * Math.cos(Math.PI / 4) / Math.cos(Math.PI / 8);
const ETOILE = Array.from({ length: 16 }, (_, i) => { const a = (i * Math.PI) / 8, l = i % 2 ? r : R; return [l * Math.cos(a), l * Math.sin(a)]; });
// La croix remplit exactement le vide entre quatre étoiles.
const CROIX = [0, 1, 2, 3].flatMap((q) => [[0, -1], [0.2929, -0.7071], [0.2929, -0.2929], [0.7071, -0.2929]].map(([x, y]) => { const c = [1, 0, -1, 0][q], s = [0, 1, 0, -1][q]; return [(x * c - y * s) * R, (x * s + y * c) * R]; }));

// Extrude un contour (sens direct) avec un bord arrondi. Sommet : x, z, niveau, dy, normale, dessus.
function extruder(contour, { joint = 0, biseau = 0.03, bas = 0 } = {}) {
  const n = contour.length, out = [];
  const normales = contour.map(([x, z], i) => { const [x2, z2] = contour[(i + 1) % n], l = Math.hypot(x2 - x, z2 - z); return [(z2 - z) / l, -(x2 - x) / l]; });
  const rentrer = (d) => contour.map(([x, z], i) => { const a = normales[(i + n - 1) % n], b = normales[i], k = d / (1 + a[0] * b[0] + a[1] * b[1]); return [x - (a[0] + b[0]) * k, z - (a[1] + b[1]) * k]; });
  const ext = rentrer(joint), int = rentrer(joint + biseau);
  const c = contour.reduce((s, p) => [s[0] + p[0] / n, s[1] + p[1] / n], [0, 0]);
  const s = ([x, z], niveau, dy, [nx, ny, nz], dessus = 0) => out.push(x, z, niveau, dy, nx, ny, nz, dessus);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, [nx, nz] = normales[i];
    const haut = unite([nx * 0.3, 1, nz * 0.3]), bord = unite([nx, 0.4, nz]), cote = [nx, 0, nz];
    for (const p of [c, int[j], int[i]]) s(p, 1, 0, [0, 1, 0], 1);
    for (const k of [0, 1, 2, 0, 2, 3]) { const q = [int[i], int[j], ext[j], ext[i]][k]; s(q, 1, k < 2 ? 0 : -biseau, k < 2 ? haut : bord); }
    for (const k of [0, 1, 2, 0, 2, 3]) { const q = [ext[i], ext[j], ext[j], ext[i]][k]; s(q, k < 2 ? 1 : 0, k < 2 ? -biseau : bas, cote); }
  }
  return new Float32Array(out);
}

// --- Programmes ---
const TETE = `#version 300 es
precision highp float;precision highp sampler2DShadow;
`;
const SOMMET = `${TETE}
layout(location=0) in vec4 aP;layout(location=1) in vec4 aN;
layout(location=2) in vec4 iA;layout(location=3) in vec4 iB;layout(location=4) in vec3 iC;
uniform mat4 uVP;
out vec3 vP;out vec3 vN;flat out vec3 vC;flat out vec3 vI;out float vDessus;
void main(){
  vec3 p=vec3(aP.x+iA.x,aP.z*iA.z+aP.w,aP.y+iA.y);
  p.y+=aP.z*dot(aP.xy,iB.xy);
  vN=aN.xyz;vN.xz-=iB.xy*aN.y;
  vP=p;vC=iC;vI=vec3(iB.zw,iA.w);vDessus=aN.w;
  gl_Position=uVP*vec4(p,1.);
}`;
const OMBRE = `
uniform mat4 uLum;uniform sampler2DShadow uOmbres;uniform float uPas;
float lumiere(vec3 p,float large){
  vec3 q=(uLum*vec4(p,1.)).xyz*.5+.5;float s=0.;
  for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++)s+=texture(uOmbres,vec3(q.xy+vec2(i,j)*uPas*large,q.z-.0012));
  return s/25.;
}`;
const EMAIL = `${TETE}
in vec3 vP;in vec3 vN;flat in vec3 vC;flat in vec3 vI;in float vDessus;
uniform vec3 uOeil,uL,uSoleil,uCiel,uSol,uReflet,uFenetre;
uniform sampler2D uHauteurs;uniform vec2 uGrille,uCoupe;
out vec4 sortie;
${OMBRE}
// Assombrit les creux au pied des étoiles voisines.
float creux(vec3 p,vec3 n){
  vec2 g=p.xz+uGrille*.5;ivec2 c=ivec2(floor(g));float o=0.;
  for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
    ivec2 k=c+ivec2(i,j);
    if(any(lessThan(k,ivec2(0)))||any(greaterThanEqual(k,ivec2(uGrille))))continue;
    float h=texelFetch(uHauteurs,k,0).r-p.y;
    if(h<=.01)continue;
    vec2 v=vec2(k)+.5-g;float d=max(length(v)-.4,0.);
    float face=mix(max(dot(normalize(v+1e-5),n.xz),0.),1.,max(n.y,0.));
    o+=face*h/(h+.45+d*1.4)/(1.+6.*d*d);
  }
  return exp(-o*1.15);
}
// Ton neutre : garde la teinte des émaux même en pleine lumière.
vec3 ton(vec3 c){
  float x=min(c.r,min(c.g,c.b)),f=x<.08?x-6.25*x*x:.04;c-=f;
  float p=max(c.r,max(c.g,c.b));if(p<.76)return c;
  float n=1.-.0576/(p+.24-.76);c*=n/p;
  return mix(c,vec3(n),1.-1./(.15*(p-n)+1.));
}
void main(){
  if(any(greaterThan(abs(vP.xz),uCoupe)))discard;
  vec3 N=normalize(vN),V=normalize(uOeil-vP);
  float brillant=vI.x,grain=vI.y;
  // L'émail fait main n'est jamais plat : de petites vagues font bouger les reflets.
  if(vDessus>.5)N=normalize(N+brillant*.022*vec3(sin(vP.x*6.+grain*40.)+sin(vP.z*9.+grain*17.),0.,cos(vP.z*7.+grain*31.)+sin(vP.x*10.+grain*5.)));
  float o=creux(vP,N),s=lumiere(vP+N*.035,1.),nl=max(dot(N,uL),0.)*s;
  vec3 c=vC*(mix(uSol,uCiel,N.y*.5+.5)*o+uSoleil*nl);
  vec3 r=reflect(-V,N);
  float F=.045+.955*pow(1.-max(dot(N,V),0.),5.);
  // Une longue fenêtre lumineuse se reflète en bande sur l'émail.
  float q=dot(r,uFenetre),fen=smoothstep(.085,.03,abs(q))+.4*smoothstep(.018,.006,abs(q-.13));fen*=smoothstep(-.05,.25,r.y);
  vec3 env=mix(uSol,uCiel,smoothstep(-.15,.5,r.y))+uReflet*fen;
  c+=brillant*F*env*mix(.3,1.,o);
  c+=brillant*uSoleil*s*pow(max(dot(r,uL),0.),260.)*3.;
  c=mix(c,c*1.25+.1,vI.z);
  sortie=vec4(pow(max(ton(c),0.),vec3(1./2.2)),1.);
}`;
const SOL_S = `${TETE}
layout(location=0) in vec2 aP;uniform mat4 uVP;uniform float uY;out vec3 vP;
void main(){vP=vec3(aP.x,uY,aP.y);gl_Position=uVP*vec4(vP,1.);}`;
const SOL_F = `${TETE}
in vec3 vP;uniform vec2 uDemi;uniform vec3 uTeinte;out vec4 sortie;
${OMBRE}
void main(){
  float d=length(max(abs(vP.xz)-uDemi,0.));
  float a=(1.-lumiere(vP,3.5))*.5*exp(-d*.07)+.42*exp(-d*.9);
  a*=1.-smoothstep(9.,20.,d);
  sortie=vec4(uTeinte*a,a);
}`;
const VIDE_F = `${TETE}void main(){}`;

export function creerMaquette(canvas, zone, { surCible = () => {}, surChoix = () => {}, calme = false } = {}) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true });
  if (!gl) return null;

  let liste = [], notes = [], cases = [], progs = null; // cases[i] = concours posé sur l'étoile i, ou null
  let cols = 15, rangs = 14, G = null;
  let theme = 'jour', lum = { ...THEMES.jour }; // lumière en cours, mélangée pendant le passage jour/nuit
  let vivant = true, visible = true, image = 0, avant = 0, temps = 0, ombreSale = true;
  let W = 1, H = 1, cam = null, survol = -1, vedette = -1;
  const but = { az: 0, el: 0 }, pose = { az: AZIMUT - (calme ? 0 : 0.5), el: HAUTEUR_VUE + (calme ? 0 : 0.1) };
  let tourne = 0, elan = 0, defile = 0;
  let finesse = 1, lentes = 0; // définition de l'image, baissée sur un appareil lent

  // Tableaux animés, un élément par étoile
  let h, hv, hb, depart, teinte, teinteB, eclat, eclatB, instE;

  // --- Ressources WebGL (recréées si le navigateur perd le contexte) ---
  function programme(vs, fs) {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    const u = {};
    for (let i = 0; i < (gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0); i++) { const { name } = gl.getActiveUniform(p, i); u[name] = gl.getUniformLocation(p, name); }
    return { p, u };
  }
  function forme(sommets, instances, dynamique = false) {
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const attr = (donnees, usage, pas, parties, div) => {
      const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, donnees, usage);
      let o = 0; for (const [l, t] of parties) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, t, gl.FLOAT, false, pas * 4, o * 4); gl.vertexAttribDivisor(l, div); o += t; }
      return b;
    };
    const fixe = attr(sommets, gl.STATIC_DRAW, 8, [[0, 4], [1, 4]], 0);
    const tampon = attr(instances, dynamique ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW, 11, [[2, 4], [3, 4], [4, 3]], 1);
    gl.bindVertexArray(null);
    return { vao, tampon, tampons: [fixe, tampon], n: sommets.length / 8, k: instances.length / 11 };
  }

  // Sol et carte d'ombres
  function fixes() {
    const G = {};
    G.solVao = gl.createVertexArray(); gl.bindVertexArray(G.solVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-40, -40, 40, -40, -40, 40, 40, 40]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
    G.taille = Math.min(innerWidth, innerHeight) < 600 ? 1024 : 2048;
    G.carte = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, G.carte);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, G.taille, G.taille);
    for (const [k, v] of [[gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    G.fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, G.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, G.carte, 0); gl.drawBuffers([gl.NONE]); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return G;
  }

  function construire() {
    if (G) { for (const f of [G.etoiles, G.croix, G.socle, G.frise]) { gl.deleteVertexArray(f.vao); f.tampons.forEach((b) => gl.deleteBuffer(b)); } gl.deleteTexture(G.hauteurs); }
    progs ||= { email: programme(SOMMET, EMAIL), profond: programme(SOMMET, VIDE_F), sol: programme(SOL_S, SOL_F), ...fixes() };
    const t = THEMES[theme], a = cols / 2, b = rangs / 2, e = CADRE;
    const inst = (x, z, ht, i, brillant, coul, penche = 0.05) => [x, z, ht, 0, (alea(i) - 0.5) * penche, (alea(i + 999) - 0.5) * penche, brillant, alea(i + 77), ...coul];
    const blanc = lin(t.blanc), croix = [];
    for (let j = 0; j <= rangs; j++) for (let i = 0; i <= cols; i++) croix.push(...inst(i - a, j - b, BAS, j * 100 + i, 1, nuance(blanc, j * 100 + i, 0.12)));
    instE = new Float32Array(cols * rangs * 11);
    for (let j = 0; j < rangs; j++) for (let i = 0; i < cols; i++) instE.set(inst(i + 0.5 - a, j + 0.5 - b, BAS, j * 131 + i + 5000, 1, blanc), (j * cols + i) * 11);

    const coin = 0.5, A = a + e, B = b + e, socle = [];
    for (const [sx, sz, d] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let k = 0; k <= 6; k++) { const g = ((d + k / 6) * Math.PI) / 2; socle.push([sx * (A - coin) + coin * Math.cos(g), sz * (B - coin) + coin * Math.sin(g)]); }
    const frise = [], p = FRISE, teinteF = lin(t.frise);
    for (const s of [-1, 1]) {
      for (let i = -1; i <= cols / p; i++) frise.push(...inst(-a + (i + 0.5) * p, s * (b + p / 2), 0.13, i * 7 + s * 400, t.brillantF, nuance(teinteF, i * 7 + s * 400, 0.5), 0.1));
      for (let j = 0; j < rangs / p; j++) frise.push(...inst(s * (a + p / 2), -b + (j + 0.5) * p, 0.13, j * 11 + s * 900, t.brillantF, nuance(teinteF, j * 11 + s * 900, 0.5), 0.1));
    }
    G = {
      ...progs,
      etoiles: forme(extruder(ETOILE, { joint: 0.014, biseau: 0.04 }), instE, true),
      croix: forme(extruder(CROIX, { joint: 0.014, biseau: 0.03 }), new Float32Array(croix)),
      socle: forme(extruder(socle, { biseau: 0.07, bas: -SOCLE }), new Float32Array(inst(0, 0, 0, 1, 0.25, lin(t.platre), 0))),
      frise: forme(extruder([[-p / 2, -p / 2], [p / 2, -p / 2], [p / 2, p / 2], [-p / 2, p / 2]], { joint: 0.012, biseau: 0.03 }), new Float32Array(frise)),
    };
    G.hauteurs = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, G.hauteurs);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R32F, cols, rangs);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    ombreSale = true;
  }

  // --- Données ---
  // Les étoiles sont remplies de l'avant vers l'arrière, dans l'ordre des dates limites.
  function poser() {
    const n = cols * rangs, dx = Math.sin(AZIMUT), dz = Math.cos(AZIMUT);
    const ordre = Array.from({ length: n }, (_, i) => i).sort((p, q) => {
      const v = (i) => ((i % cols) - cols / 2) * dx + (Math.floor(i / cols) - rangs / 2) * dz;
      return v(q) - v(p);
    });
    cases = new Array(n).fill(null);
    liste.forEach((c, k) => { if (k < n) cases[ordre[k]] = k; });
    h = new Float32Array(n).fill(BAS); hv = new Float32Array(n); hb = new Float32Array(n).fill(BAS); depart = new Float32Array(n);
    teinte = new Float32Array(n * 3); teinteB = new Float32Array(n * 3); eclat = new Float32Array(n); eclatB = new Float32Array(n);
    const blanc = lin(THEMES[theme].blanc);
    for (let i = 0; i < n; i++) teinte.set(blanc, i * 3);
    ordre.forEach((i, k) => { depart[i] = calme ? 0 : 0.25 + (k / n) * 0.95; });
  }

  function viser() {
    if (!h) return;
    const blanc = lin(THEMES[theme].blanc), style = getComputedStyle(document.documentElement), x = document.createElement('canvas').getContext('2d');
    // Le contexte 2D traduit toute couleur CSS en #rrggbb.
    const emaux = Object.fromEntries(Object.entries(EMAUX).map(([type, nom]) => { x.fillStyle = style.getPropertyValue(nom).trim(); return [type, lin(x.fillStyle)]; }));
    let max = -1; vedette = -1;
    for (let i = 0; i < cases.length; i++) {
      const c = cases[i] === null ? null : liste[cases[i]], note = c ? notes[cases[i]] ?? 2 : 0;
      const coul = c ? emaux[c.type] || emaux.etat : blanc;
      hb[i] = note === 2 ? hauteur(c.postes) : note === 1 ? 0.17 : BAS;
      teinteB.set(note === 2 ? nuance(coul, i) : note === 1 ? melange(blanc, coul, 0.3) : nuance(blanc, i, 0.12), i * 3);
      if (note === 2 && !c.reserve && (c.postes || 0) > max) { max = c.postes || 0; vedette = i; }
    }
    if (calme) { h.set(hb); teinte.set(teinteB); ombreSale = true; }
    demander();
  }

  // --- Caméra ---
  function cadrer() {
    const bc = canvas.getBoundingClientRect(), bz = zone.getBoundingClientRect();
    W = Math.max(1, bc.width); H = Math.max(1, bc.height);
    const dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(2.4e6 / (W * H))) * finesse;
    const w = Math.round(W * dpr), ht = Math.round(H * dpr);
    if (canvas.width !== w || canvas.height !== ht) { canvas.width = w; canvas.height = ht; }
    const z = { x: bz.left - bc.left + bz.width / 2, y: bz.top - bc.top + bz.height / 2, w: bz.width, h: bz.height };
    const f = z.h / (2 * Math.tan(OUVERTURE / 2)), rayon = Math.hypot(cols / 2 + CADRE, rangs / 2 + CADRE);
    // Recule la caméra jusqu'à ce que le panneau tienne dans la zone, quel que soit l'angle.
    const v = direction(0, HAUTEUR_VUE), { d, h: up } = vue([0, 0, 0], v);
    let D = 40, cx = 0, cy = 0;
    for (let k = 0; k < 7; k++) {
      let x1 = 1e9, x2 = -1e9, y1 = 1e9, y2 = -1e9;
      for (let i = 0; i < 24; i++) for (const y of [-SOCLE, 0.9]) {
        const p = [Math.cos(i * Math.PI / 12) * rayon * 0.97, y, Math.sin(i * Math.PI / 12) * rayon * 0.97], q = f / (D - pdt(p, v));
        x1 = Math.min(x1, pdt(p, d) * q); x2 = Math.max(x2, pdt(p, d) * q); y1 = Math.min(y1, pdt(p, up) * q); y2 = Math.max(y2, pdt(p, up) * q);
      }
      D *= Math.max((x2 - x1) / z.w, (y2 - y1) / z.h); cx = (x1 + x2) / 2; cy = (y1 + y2) / 2;
    }
    cam = { f, D, ox: z.x - W / 2 - cx, oy: H / 2 - z.y - cy };
    demander();
  }
  const direction = (az, el) => [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
  function calculer() {
    const v = direction(pose.az, pose.el), oeil = v.map((x) => x * cam.D), V = vue(oeil, v), pres = cam.D - 22, loin = cam.D + 60;
    const P = new Float32Array([2 * cam.f / W, 0, 0, 0, 0, 2 * cam.f / H, 0, 0, -2 * cam.ox / W, -2 * cam.oy / H, -(loin + pres) / (loin - pres), -1, 0, 0, (-2 * loin * pres) / (loin - pres), 0]);
    return { v, oeil, V, VP: mul(P, V.m) };
  }
  let C = null;
  const ecran = (i) => {
    const x = (i % cols) + 0.5 - cols / 2, z = Math.floor(i / cols) + 0.5 - rangs / 2, y = h[i], m = C.VP, w = m[3] * x + m[7] * y + m[11] * z + m[15];
    return { x: ((m[0] * x + m[4] * y + m[8] * z + m[12]) / w * 0.5 + 0.5) * W, y: (0.5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w * 0.5) * H };
  };
  // Étoile sous le pointeur : rayon contre le cylindre de chaque étoile levée.
  function toucher(px, py) {
    if (!C || !h) return -1;
    const sx = (px - W / 2 - cam.ox) / cam.f, sy = (H / 2 - py - cam.oy) / cam.f;
    const u = unite([0, 1, 2].map((k) => -C.v[k] + C.V.d[k] * sx + C.V.h[k] * sy)), o = C.oeil;
    let mieux = -1, tm = 1e9;
    for (let i = 0; i < cases.length; i++) {
      if (cases[i] === null || (notes[cases[i]] ?? 2) === 0) continue;
      const cx = (i % cols) + 0.5 - cols / 2 - o[0], cz = Math.floor(i / cols) + 0.5 - rangs / 2 - o[2];
      const a = u[0] ** 2 + u[2] ** 2, b = cx * u[0] + cz * u[2], q = b * b - a * (cx * cx + cz * cz - 0.2);
      if (q < 0) continue;
      const t1 = (b - Math.sqrt(q)) / a, t2 = (b + Math.sqrt(q)) / a, y1 = o[1] + u[1] * t1, y2 = o[1] + u[1] * t2;
      const t = y1 <= h[i] && y1 >= 0 ? t1 : y1 > h[i] && y2 <= h[i] ? (h[i] - o[1]) / u[1] : 1e9;
      if (t < tm) { tm = t; mieux = i; }
    }
    return mieux;
  }

  // --- Dessin ---
  function dessiner() {
    C = calculer();
    const g = gl, L = unite(tourneY([-0.62, 0.78, 0.36], pose.az)), rayon = Math.hypot(cols, rangs) / 2 + 2.6;
    for (let i = 0; i < h.length; i++) { const o = i * 11; instE[o + 2] = h[i]; instE[o + 3] = eclat[i]; instE[o + 8] = teinte[i * 3]; instE[o + 9] = teinte[i * 3 + 1]; instE[o + 10] = teinte[i * 3 + 2]; }
    g.bindBuffer(g.ARRAY_BUFFER, G.etoiles.tampon); g.bufferSubData(g.ARRAY_BUFFER, 0, instE);
    g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, G.hauteurs); g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, cols, rangs, g.RED, g.FLOAT, h);
    const o = L.map((x) => x * 50), lumV = vue(o, L).m;
    const lumM = mul(new Float32Array([1 / rayon, 0, 0, 0, 0, 1 / rayon, 0, 0, 0, 0, -1 / (rayon + 4), 0, 0, 0, -50 / (rayon + 4), 1]), lumV);
    const tout = (coupe) => { for (const f of [G.etoiles, ...(coupe ? [G.croix, G.frise] : []), G.socle]) { if (coupe) g.uniform2f(coupe, ...(f === G.croix ? [cols / 2 + 0.02, rangs / 2 + 0.02] : [99, 99])); g.bindVertexArray(f.vao); g.drawArraysInstanced(g.TRIANGLES, 0, f.n, f.k); } };
    g.enable(g.DEPTH_TEST); g.disable(g.BLEND);
    if (ombreSale) {
      g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, null);
      g.bindFramebuffer(g.FRAMEBUFFER, G.fbo); g.viewport(0, 0, G.taille, G.taille); g.clear(g.DEPTH_BUFFER_BIT);
      g.useProgram(G.profond.p); g.uniformMatrix4fv(G.profond.u.uVP, false, lumM); tout();
      g.bindFramebuffer(g.FRAMEBUFFER, null); ombreSale = false;
    }
    g.viewport(0, 0, canvas.width, canvas.height); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
    g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, G.carte);
    const commun = ({ p, u }) => { g.useProgram(p); g.uniformMatrix4fv(u.uVP, false, C.VP); g.uniformMatrix4fv(u.uLum, false, lumM); g.uniform1i(u.uOmbres, 0); g.uniform1f(u.uPas, 0.8 / G.taille); return u; };
    let u = commun(G.sol);
    g.uniform1f(u.uY, -SOCLE); g.uniform2f(u.uDemi, cols / 2 + CADRE, rangs / 2 + CADRE); g.uniform3fv(u.uTeinte, lum.ombreRvb);
    g.depthMask(false); g.bindVertexArray(G.solVao); g.drawArrays(g.TRIANGLE_STRIP, 0, 4); g.depthMask(true);
    u = commun(G.email);
    g.uniform3fv(u.uOeil, C.oeil); g.uniform3fv(u.uL, L); g.uniform3fv(u.uSoleil, lum.soleil); g.uniform3fv(u.uCiel, lum.ciel); g.uniform3fv(u.uSol, lum.sol); g.uniform3fv(u.uReflet, lum.reflet);
    g.uniform3fv(u.uFenetre, unite(tourneY([0.86, 0.42, 0.3], pose.az))); g.uniform1i(u.uHauteurs, 1); g.uniform2f(u.uGrille, cols, rangs);
    tout(u.uCoupe); g.bindVertexArray(null);
  }
  const tourneY = ([x, y, z], a) => [x * Math.cos(a) + z * Math.sin(a), y, -x * Math.sin(a) + z * Math.cos(a)];

  // --- Mouvement ---
  function avancer(dt) {
    let bouge = false;
    temps += dt;
    for (let i = 0; i < h.length; i++) {
      if (temps < depart[i]) { bouge = true; continue; }
      const cible = hb[i] + eclatB[i] * 0.16;
      hv[i] += ((cible - h[i]) * 110 - hv[i] * 15) * dt; h[i] += hv[i] * dt;
      if (Math.abs(cible - h[i]) > 0.001 || Math.abs(hv[i]) > 0.005) { bouge = true; ombreSale = true; } else { h[i] = cible; hv[i] = 0; }
      const k = 1 - Math.exp(-dt * 8);
      eclat[i] += (eclatB[i] - eclat[i]) * k;
      for (let j = i * 3; j < i * 3 + 3; j++) { const e = teinteB[j] - teinte[j]; if (Math.abs(e) > 0.002) { teinte[j] += e * k; bouge = true; } else teinte[j] = teinteB[j]; }
    }
    if (!glisse) { tourne += elan * dt; elan *= Math.exp(-dt * 3.2); }
    const az = AZIMUT + tourne + but.az + defile * 0.55, el = borne(HAUTEUR_VUE + but.el + defile * 0.5, 0.35, 1.35), k = calme ? 1 : 1 - Math.exp(-dt * 5);
    const ea = az - pose.az, ee = el - pose.el;
    if (Math.abs(ea) > 0.0004 || Math.abs(ee) > 0.0004 || Math.abs(elan) > 0.002) { pose.az += ea * k; pose.el += ee * k; bouge = true; ombreSale = true; }
    const t = lumiereDe(theme), kl = calme ? 1 : 1 - Math.exp(-dt * 6);
    for (const c of ['soleil', 'ciel', 'sol', 'reflet', 'ombreRvb']) { if (lum[c].some((v, i) => Math.abs(v - t[c][i]) > 0.004)) { lum[c] = melange(lum[c], t[c], kl); bouge = true; } }
    return bouge;
  }
  const lumiereDe = (n) => ({ ...THEMES[n], ombreRvb: [1, 3, 5].map((i) => parseInt(THEMES[n].ombre.slice(i, i + 2), 16) / 255) });
  lum = lumiereDe(theme);

  function trame(t) {
    image = 0;
    if (!vivant || !visible || !G || !h || !cam || gl.isContextLost()) { avant = 0; return; }
    const dt = avant ? Math.min((t - avant) / 1000, 0.034) : 0.016;
    const bouge = avancer(dt);
    // Moins de 25 images par seconde pendant un moment : mieux vaut une image moins fine qu'un mouvement saccadé.
    // (30 par seconde, c'est souvent le mode économie d'énergie : on ne touche à rien.)
    lentes = avant && t - avant > 40 ? lentes + 1 : Math.max(0, lentes - 0.5);
    if (lentes > 8 && finesse > 0.6) { finesse *= 0.75; lentes = 0; cadrer(); }
    dessiner();
    const i = survol >= 0 ? survol : vedette;
    surCible(i >= 0 && temps > 0.9 * (calme ? 0 : 1) ? { concours: liste[cases[i]], survol: survol >= 0, ...ecran(i) } : null);
    avant = bouge ? t : 0;
    if (bouge) demander();
  }
  function demander() { if (!image && vivant && visible) image = requestAnimationFrame(trame); }

  // --- Souris, doigt, défilement ---
  let glisse = null;
  const pos = (e) => { const b = canvas.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  function survoler(i) {
    if (i === survol) return;
    if (survol >= 0) eclatB[survol] = 0;
    survol = i; if (i >= 0) eclatB[i] = 1;
    canvas.style.cursor = i >= 0 ? 'pointer' : 'grab';
    demander();
  }
  const ecoute = (cible, nom, fn, opt) => cible.addEventListener(nom, fn, opt);
  ecoute(canvas, 'pointerdown', (e) => { if (e.button) return; glisse = { x: e.clientX, t: performance.now(), d: 0 }; elan = 0; });
  ecoute(window, 'pointermove', (e) => {
    if (glisse) {
      const dx = e.clientX - glisse.x, t = performance.now();
      glisse.d += Math.abs(dx); tourne -= dx * 0.006; elan = borne((-dx * 0.006) / Math.max(0.008, (t - glisse.t) / 1000), -4, 4); glisse.x = e.clientX; glisse.t = t;
      if (glisse.d > 6) { survoler(-1); canvas.style.cursor = 'grabbing'; }
      demander();
    } else if (e.pointerType === 'mouse' && visible) {
      const [x, y] = pos(e);
      if (!calme) { but.az = (x / W - 0.5) * -0.16; but.el = (y / H - 0.5) * 0.09; demander(); }
      survoler(e.target === canvas ? toucher(x, y) : -1);
    }
  }, { passive: true });
  ecoute(window, 'pointerup', (e) => {
    if (!glisse) return;
    const clic = glisse.d <= 6 && e.target === canvas; glisse = null; canvas.style.cursor = 'grab'; if (calme) elan = 0;
    if (!clic) return demander();
    const i = toucher(...pos(e));
    if (e.pointerType !== 'mouse') survoler(i);
    if (i >= 0) surChoix(liste[cases[i]], e.pointerType !== 'mouse');
  });
  ecoute(window, 'pointercancel', () => { glisse = null; elan = 0; });
  ecoute(canvas, 'pointerleave', (e) => { if (!glisse && e.pointerType === 'mouse') survoler(-1); }); // un doigt « quitte » toujours l'écran en se levant
  if (!calme) ecoute(window, 'scroll', () => { const p = borne(scrollY / Math.max(1, H), 0, 1); if (p !== defile) { defile = p; demander(); } }, { passive: true });

  const ro = new ResizeObserver(() => { cadrer(); dessinerMaintenant(); }); ro.observe(canvas); ro.observe(zone);
  const dessinerMaintenant = () => { if (G && h && cam && visible && !gl.isContextLost()) { cancelAnimationFrame(image); image = 0; trame(performance.now()); } };
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; avant = 0; if (visible) demander(); }).observe(canvas);
  ecoute(canvas, 'webglcontextlost', (e) => e.preventDefault());
  ecoute(canvas, 'webglcontextrestored', () => { G = progs = null; construire(); demander(); });
  canvas.style.cursor = 'grab';

  return {
    donnees(nouvelle) {
      liste = [...nouvelle].sort((a, b) => a.limite.localeCompare(b.limite)); notes = [];
      const n = Math.max(64, liste.length); cols = Math.ceil(Math.sqrt(n)); rangs = Math.ceil(n / cols);
      temps = 0; survol = -1; construire(); poser(); cadrer(); viser();
    },
    // noter(c) : 2 = correspond, 1 = à vérifier, 0 = non
    filtrer(noter) { notes = liste.map(noter); survoler(-1); viser(); },
    nuit(oui) { theme = oui ? 'nuit' : 'jour'; if (h) { const garde = { h: h.slice(), teinte: teinte.slice() }; construire(); h.set(garde.h); teinte.set(garde.teinte); viser(); } },
  };
}
