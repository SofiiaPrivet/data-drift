precision highp float;

uniform float time;
uniform float pm25;
uniform float pm10;
uniform float no2;
uniform float sensitivity;
uniform float uFade;
uniform vec3  uFlowA;
uniform vec3  uFlowB;

// ── MATERIAL VARIANT (Stage 3) ──────────────────────────────────────────
// 0 = original (pre-Stage-3 look, kept as reference)
// 1 = biological · 2 = geological · 3 = subsurface
// 4 = transition (biological in clean air → geological under pollution)
// 5 = hybrid (geological structure, transition colour) · 6 = hybrid-vivid (literal colour transfer)
// Set from config.js (MATERIAL_VARIANT) and switchable at runtime: it is a
// plain uniform, so switching never recompiles the shader or resets the scene.
uniform int   uMaterialVariant;
uniform vec3  uLightTint;    // scene light colour — the existing CO → light temperature mapping (main.js)
uniform vec3  uCameraLocal;  // camera position in the organism's own space (subsurface parallax)

// ── MEMBRANE DEFINITION (Stage 3C) — biological, geological, transition ──
// Each is an amount 0…1 (config.js MEMBRANE); all 0 = the Stage 3 look.
uniform float uViewerRelief;   // tonal relief follows the geometry as seen from inside
uniform float uFoldContrast;   // tonal separation: near ridges lighter, recessed folds darker
uniform float uFoldCoolDepth;  // recessed folds deeper and cooler (petrol)
uniform float uBroadStructure; // broad surface structure (existing bulge layer) as soft tone
uniform float uDiffuseRelief;  // diffuse light follows the folds more (less normal softening)
uniform float uWarmHighlight;  // soft, selective warm highlight on near ridges / thin membrane
uniform float uShadowLift;     // shadows keep detail (charcoal-petrol floor) instead of black
uniform float uMembraneBody;   // thin areas keep a faint veil, distinct from the dark atmosphere

varying float vDetail;
varying vec3  vNormal;
varying vec3  vViewDir;
varying float vThickness;
varying float vStress;
varying vec3  vWorldPos;
varying vec3  vSurfacePos;
varying float vBroad;
varying vec3  vDomain;

// ── CLOSE-UP EXPERIMENTS (Stage 4) — amounts 0…1, all faded in by proximity ──
// so the default view is unchanged. config.js CLOSEUP; all 0 = current look.
uniform float uFineDetail;      // X1: finer fold detail (shading only), continuing the fold fractal
uniform float uCloseDefinition; // X2: crisper fold normals up close + the broad bulge in the normals
uniform float uRakingLight;     // X3: a subtle grazing light for local tonal contrast up close

// ── LIGHT CURRENTS (Stage 5 · A) — set by currents.js; 0 = off ─────────────
uniform float uLightCurrents;   // amount 0…1
uniform vec3  uShaftA[9];       // segment start (world)
uniform vec3  uShaftB[9];       // segment end
uniform vec4  uShaftP[9];       // gu0, gu1 (position along the whole current), width0, width1
uniform vec4  uShaftQ[9];       // intensity, phase, window at start, window at end

// ── NOISE ─────────────────────────────────────────────────────────────
vec3 hash33(vec3 p) {
  p = vec3(
    dot(p, vec3(127.1, 311.7,  74.7)),
    dot(p, vec3(269.5, 183.3, 246.1)),
    dot(p, vec3(113.5, 271.9, 124.6))
  );
  return -1.0 + 2.0 * fract(sin(p) * 43758.5453);
}

float noise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(
      mix(dot(hash33(i + vec3(0,0,0)), f - vec3(0,0,0)),
          dot(hash33(i + vec3(1,0,0)), f - vec3(1,0,0)), u.x),
      mix(dot(hash33(i + vec3(0,1,0)), f - vec3(0,1,0)),
          dot(hash33(i + vec3(1,1,0)), f - vec3(1,1,0)), u.x),
      u.y),
    mix(
      mix(dot(hash33(i + vec3(0,0,1)), f - vec3(0,0,1)),
          dot(hash33(i + vec3(1,0,1)), f - vec3(1,0,1)), u.x),
      mix(dot(hash33(i + vec3(0,1,1)), f - vec3(0,1,1)),
          dot(hash33(i + vec3(1,1,1)), f - vec3(1,1,1)), u.x),
      u.y),
    u.z);
}

float hash11(float x) { return fract(sin(x * 12.9898 + 4.1414) * 43758.5453); }

// per-pixel dither (interleaved gradient noise) — avoids banding in dark gradients
float dither() {
  return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
}

float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }


// ═════════════════════════════════════════════════════════════════════════
// 0 · ORIGINAL — the pre-Stage-3 shading, unchanged (reference only)
// ═════════════════════════════════════════════════════════════════════════
vec4 shadeOriginal() {

  vec3  normal = normalize(vNormal);
  vec3  view   = normalize(vViewDir);

  // ── FRAGMENT-RATE NORMAL PERTURBATION ────────────────────────────────
  // Flow axes arrive pre-computed from JS — only project onto local tangent plane here
  vec3 flowA = uFlowA - vSurfacePos * dot(uFlowA, vSurfacePos);
  vec3 flowB = uFlowB - vSurfacePos * dot(uFlowB, vSurfacePos);
  float lenFA = length(flowA);
  float lenFB = length(flowB);
  flowA = lenFA > 0.001 ? flowA / lenFA : vec3(0,0,1);
  flowB = lenFB > 0.001 ? flowB / lenFB : vec3(0,1,0);
  float flowBlend = noise(vSurfacePos * 1.8 + time * 0.02) * 0.5 + 0.5;
  flowBlend = flowBlend * 0.7 + 0.15;
  vec3 fmixed = mix(flowA, flowB, flowBlend);
  float lenFM = length(fmixed);
  vec3 flow = lenFM > 0.001 ? fmixed / lenFM : flowA;

  vec3 fup  = mix(vec3(0,1,0), vec3(1,0,0), smoothstep(0.82, 0.95, abs(flow.y)));
  vec3 ftan = normalize(cross(flow, fup));

  float along  = dot(vSurfacePos, flow);
  float across = dot(vSurfacePos, ftan);
  float depth  = dot(vSurfacePos, cross(flow, ftan));

  // blend toward isotropic near poles to dissolve the convergence artefact
  float poleFade = smoothstep(0.25, 0.70, abs(vSurfacePos.y));
  vec3 aniso =
    flow             * along  * mix(1.5, 1.0, poleFade) +
    ftan             * across * mix(0.65, 1.0, poleFade) +
    cross(flow,ftan) * depth  * mix(0.85, 1.0, poleFade);

  float drift = sin(time * 0.015) * 4.5 + sin(time * 0.009) * 2.2;
  vec3  domain = aniso * 2.0 + flow * drift + 2.0;

  // break pole radial symmetry
  float poleProximity = smoothstep(0.28, 0.75, abs(vSurfacePos.y));
  vec3 domainJitter = vec3(
    noise(vSurfacePos * 3.2 + vec3(1.1, 0.0, 0.0) + time * 0.008),
    noise(vSurfacePos * 3.2 + vec3(0.0, 2.2, 0.0) + time * 0.006),
    noise(vSurfacePos * 3.2 + vec3(0.0, 0.0, 3.3) + time * 0.007)
  );
  domainJitter = domainJitter * 2.0 - 1.0;
  domain += domainJitter * poleProximity * 3.8;

  float feps = 0.007;
  float density = 0.42;

  vec3  fd1   = domain * 2.1 * density + vec3(1.618, 2.718, 1.414);
  float fbase = noise(fd1);
  float fnx1  = noise(fd1 + vec3(feps,0,0)) - fbase;
  float fny1  = noise(fd1 + vec3(0,feps,0)) - fbase;
  float fnz1  = noise(fd1 + vec3(0,0,feps)) - fbase;

  vec3 perturbation = vec3(fnx1, fny1, fnz1) * 0.85;

  perturbation *= 1.0 + vStress * 0.45;

  normal = normalize(normal + perturbation);

  // ── BASE SIGNALS ──────────────────────────────────────────────────────
  float facing    = clamp(dot(normal, view), 0.0, 1.0);
  float thickness = clamp(vThickness * 5.0, 0.0, 1.0);
  float pertMag   = clamp(length(perturbation) * 0.9, 0.0, 1.0);
  float d         = mix(clamp(vDetail * 3.5, 0.0, 1.0), pertMag, 0.40);

  // ── ZONE MASKS ────────────────────────────────────────────────────────
  float peakZone   = smoothstep(0.50, 0.74, d);
  peakZone         = pow(peakZone, 1.35);

  float valleyZone = smoothstep(0.36, 0.06, d);
  valleyZone       = pow(valleyZone, 1.4);

  float slopeZone  = clamp(1.0 - peakZone - valleyZone, 0.0, 1.0);

  // pollution state: 0 = clean Berlin air, 1 = heavy pollution
  float pollutionLevel = clamp(pm25 * 0.5 + pm10 * 0.3 + no2 * 0.2, 0.0, 1.0);
  float cleanness = 1.0 - pollutionLevel;

  // ── SPATIAL COLOUR FIELDS — two slow-moving noise fields give geography
  float cVar1 = noise(vSurfacePos * 1.8 + time * 0.004) * 0.5 + 0.5;
  float cVar2 = noise(vSurfacePos * 0.7 - time * 0.003) * 0.5 + 0.5;
  float cVar  = cVar1 * 0.6 + cVar2 * 0.4;

  // ── COLOUR PALETTE — shifts from milky/open (clean) to dark/tense (polluted)
  vec3 colPeak      = mix(vec3(0.96, 0.84, 0.72), vec3(0.72, 0.76, 0.84), pollutionLevel);

  // slope: rosy lavender ↔ mint teal, spatially mixed
  vec3 colSlopeWarm = mix(vec3(0.72, 0.52, 0.65), vec3(0.36, 0.32, 0.28), pollutionLevel);
  vec3 colSlopeCool = mix(vec3(0.42, 0.65, 0.72), vec3(0.22, 0.26, 0.40), pollutionLevel);
  vec3 colSlope     = mix(colSlopeCool, colSlopeWarm, cVar);

  // valley: near-black
  vec3 colValleyA   = vec3(0.01, 0.01, 0.02);
  vec3 colValleyB   = vec3(0.01, 0.01, 0.01);
  vec3 colValley    = mix(colValleyA, colValleyB, cVar2 * 0.7);

  vec3 colSSS_peak  = mix(vec3(0.98, 0.78, 0.60), vec3(0.80, 0.88, 0.98), pollutionLevel);
  vec3 colSSS_deep  = mix(vec3(0.80, 0.50, 0.35), vec3(0.30, 0.42, 0.48), cVar1);
  vec3 colRim       = mix(vec3(0.90, 0.80, 0.98), vec3(0.82, 0.90, 1.00), pollutionLevel);

  vec3 color = colPeak   * peakZone
             + colSlope  * slopeZone
             + colValley * valleyZone;

  // ── LIGHTING SETUP ────────────────────────────────────────────────────
  vec3  lightDir  = normalize(vec3(0.5, 0.8, 0.6));
  vec3  lightDir2 = normalize(vec3(-0.4, -0.2, -0.5));

  float NdL1 = clamp(dot(normal, lightDir),  0.0, 1.0);
  float NdL2 = clamp(dot(normal, lightDir2), 0.0, 1.0);

  float light1 = pow(NdL1, 1.1);
  float light2 = pow(NdL2, 1.5) * 0.30;

  // clean air = open ambient (dreamy); polluted = low ambient (heavy/dark)
  float ambientFloor = mix(0.08, 0.05, pollutionLevel);
  float lightZoneMask = peakZone * 1.0 + slopeZone * 0.50 + valleyZone * 0.14;
  color *= ambientFloor + (light1 * lightZoneMask + light2) * 1.20;

  // ── SPECULAR — sharp on peak crests ───────────────────────────────────
  vec3  halfV   = normalize(lightDir + view);
  float NdH     = clamp(dot(normal, halfV), 0.0, 1.0);

  float specNarrow = pow(NdH, 48.0) * peakZone;
  float specBroad  = pow(NdH, 12.0) * (peakZone * 0.5 + slopeZone * 0.3);

  color += colRim    * specNarrow * 3.60;
  color += colPeak   * specBroad  * 0.90;

  // ── PEAK GLOW — warm milky luminosity, strongest at clean air ────────
  float glowFacing = pow(facing, 0.7) * peakZone;
  float glowHalo   = pow(NdH, 5.0) * peakZone;
  float glowStr    = mix(0.46, 0.16, pollutionLevel);
  color += colSSS_peak * (glowFacing * glowStr + glowHalo * mix(0.70, 0.28, pollutionLevel));

  // ── SUBSURFACE SCATTERING — PEAKS ─────────────────────────────────────
  float sss_peak =
    pow(NdL1, 0.6) *
    (1.0 - thickness) * 0.7 +
    pow(1.0 - facing, 1.4) * 0.3;

  sss_peak *= peakZone * 1.0 + slopeZone * 0.08;
  sss_peak  = clamp(sss_peak, 0.0, 1.0);

  // clean air: milky luminous peaks; polluted: SSS fades, form darkens
  float sssMix = mix(0.78, 0.40, pollutionLevel);
  color = mix(color, colSSS_peak, sss_peak * sssMix);

  // ── SUBSURFACE SCATTERING — VALLEYS ───────────────────────────────────
  float sss_valley =
    (1.0 - NdL1) *
    valleyZone *
    (0.5 + vStress * 0.3);

  sss_valley = pow(sss_valley, 1.3);
  sss_valley = clamp(sss_valley, 0.0, 1.0);

  color += colSSS_deep * sss_valley * 0.50;

  // ── CAVITY DEPTH ─────────────────────────────────────────────────────
  float valleyDepth = pow(valleyZone, 1.4);
  color *= 1.0 - valleyDepth * 0.60;

  // ── EDGE / RIM LIGHT ──────────────────────────────────────────────────
  float rim = pow(1.0 - facing, 2.5);

  color += colRim      * rim * peakZone   * 0.38;
  color += colSSS_peak * pow(1.0 - facing, 3.5) * slopeZone * 0.22;

  // ── IRIDESCENT SHEEN — thin-film shimmer at grazing angles ──────────
  float iridAngle = pow(1.0 - facing, 3.0);
  vec3 colIridA = vec3(0.42, 0.88, 0.72);  // bright mint
  vec3 colIridB = vec3(0.72, 0.52, 0.92);  // bright lavender
  vec3 colIrid  = mix(colIridA, colIridB, cVar1);
  color += colIrid * iridAngle * (peakZone * 0.28 + slopeZone * 0.18);

  // ── INNER LIGHT — cool atmospheric glow, always present ─────────────
  vec3 colInnerLife = mix(vec3(0.85, 0.62, 0.55), vec3(0.68, 0.55, 0.88), cVar2);
  float innerLife = pow(1.0 - facing, 2.2) * 0.18;
  color += colInnerLife * innerLife;

  // ── MEMBRANE ZONES — NO2 drives tension ──────────────────────────────
  float memTension = no2;
  float memLo = mix(0.04, 0.02, memTension);
  float memHi = mix(0.18, 0.09, memTension);
  float inMembrane = (1.0 - smoothstep(memLo, memHi, d)) * smoothstep(0.0, memLo, d);
  vec3  colMembrane = mix(vec3(0.48, 0.60, 0.95), vec3(0.78, 0.90, 1.00), memTension);
  float memBlend = mix(0.55, 0.88, memTension);
  color = mix(color, colMembrane, inMembrane * memBlend);
  color += colSSS_peak * inMembrane * (1.0 - thickness) * mix(0.14, 0.38, memTension);
  color += colMembrane * inMembrane * memTension * 0.45;

  // ── FLOW SHADOW ───────────────────────────────────────────────────────
  vec3  flowDirStatic = normalize(vec3(0.3, 0.6, 1.0));
  float flowAlign     = dot(normal, flowDirStatic) * 0.5 + 0.5;
  float flowShadow    = pow(1.0 - flowAlign, 2.0) * valleyZone;
  color *= 1.0 - flowShadow * 0.18;

  // ── STRESS COLOUR ─────────────────────────────────────────────────────
  vec3 colStress = vec3(0.75, 0.52, 0.85);  // lavender-pink stress veins
  color = mix(color, colStress, vStress * peakZone * 0.20);
  color *= 1.0 - vStress * valleyZone * 0.15;

  // ── SPATIAL DEPTH — receding surfaces fade, stronger when polluted ───
  float recession = pow(1.0 - facing, 4.0);
  color *= 1.0 - recession * mix(0.14, 0.38, pollutionLevel);

  // ── FINAL GRADE ───────────────────────────────────────────────────────
  float gray = dot(color, vec3(0.333));
  color = mix(vec3(gray), color, 1.22);

  color = (color - 0.5) * 1.18 + 0.5;

  // gamma
  color = pow(max(color, 0.0), vec3(0.88, 0.86, 0.84));

  color = clamp(color, 0.0, 1.0);

  // ── ALPHA ─────────────────────────────────────────────────────────────
  float fresnel = pow(1.0 - facing, 2.0);
  float alpha   = mix(0.98, 0.65, fresnel);
  alpha        *= mix(1.0, 0.80, vStress);

  return vec4(color, alpha);
}


// ═════════════════════════════════════════════════════════════════════════
// SHARED INPUTS — Stage 3 variants
// Everything here comes from existing signals: displacement (vDetail),
// stress field (vStress), breathing (vThickness), pollutant uniforms,
// sensitivity, and the scene's light colour.
// ═════════════════════════════════════════════════════════════════════════
struct Surface {
  vec3  N;         // geometric normal, facing the viewer
  float pole;      // 0…1 near the sphere poles (fold field converges there)
  vec3  V;         // direction to the camera
  float facing;    // N·V with the geometric normal — 1 facing the viewer, lower on fold flanks
  float relief;    // 0 valley … 1 crest, normalised to the current displacement scale
  float depth;     // 0 nearest the viewer … 1 most recessed (wider window, keeps gradation)
  float toneRelief;// relief used by tonal terms: s.relief, or viewer-relative (uViewerRelief)
  float load;      // combined pollution (same weights as the original shader)
  float response;  // pollution-dependent material change: load × sensitivity × local patches
  float tension;   // NO₂ → membrane tension, reduced by adaptation
  float breath;    // baseline respiration 0…1 (independent of pollution)
  float region;    // slow, asymmetric large-scale field 0…1
  vec3  key;       // key-light colour: CO light temperature, luminance-normalised
  float NdL1;      // key light on the softened normal (unclamped, for wrap lighting)
  float NdL2;      // fill light from beyond the membrane
  float NdH;       // key-light half vector
  float NdLr;      // Stage 4 raking light (X3)
  float close;     // 0 at the default viewing distance … 1 at close range (Stage 4 fade)
};

Surface surfaceInputs() {
  Surface s;

  // Rendered BackSide: flip so the normal faces the viewer. (The original
  // variant keeps the unflipped normal it was tuned with.)
  vec3 N = normalize(vNormal);
  #ifdef FLIP_SIDED
    N = -N;
  #endif
  s.N      = N;
  s.pole   = smoothstep(0.55, 0.97, abs(vSurfacePos.y));
  // proximity: surfaces within ~0.25 of the camera are "close"; beyond ~0.75
  // (the default view is ≥ 1.0 away) the Stage 4 experiments contribute nothing
  s.close  = 1.0 - smoothstep(0.25, 0.75, length(vWorldPos - cameraPosition));
  s.V      = normalize(vViewDir);
  s.facing = clamp(dot(N, s.V), 0.0, 1.0);

  // vDetail sits in a narrow band that moves with PM2.5 (the vertex shader
  // scales displacement by mix(0.09, 0.16, pm25)); centre it on that band so
  // crests and valleys mean the same thing in clean and polluted air.
  float dispScale = mix(0.09, 0.16, pm25);
  s.relief = clamp((vDetail - (1.15 * dispScale - 0.030)) / 0.045 + 0.5, 0.0, 1.0);

  // Seen from inside, displacement pushes the surface AWAY from the viewer:
  // high vDetail = recessed crease, low = ridge nearest the viewer. The tonal
  // terms used s.relief the other way round (recesses lit, near ridges dark),
  // which contradicts the lighting; uViewerRelief re-orients them.
  s.depth      = clamp((vDetail - (1.15 * dispScale - 0.030)) / 0.085 + 0.5, 0.0, 1.0);
  s.toneRelief = mix(s.relief, 1.0 - s.depth, uViewerRelief);

  s.load = clamp(pm25 * 0.5 + pm10 * 0.3 + no2 * 0.2, 0.0, 1.0);

  // slow, asymmetric large-scale regions
  float r1 = noise(vSurfacePos * 1.25 + vec3(0.0, time * 0.004, 2.7)) * 0.5 + 0.5;
  float r2 = noise(vSurfacePos * 0.55 - vec3(time * 0.003, 0.0, 0.0) + 5.3) * 0.5 + 0.5;
  s.region = smoothstep(0.22, 0.78, r1 * 0.6 + r2 * 0.4);

  // Local, gradual response: pollution takes hold in broad regions plus the
  // existing stress hotspots (vStress normalised by its global level).
  float stressGlobal = pm25 * 0.6 + pm10 * 0.3 + no2 * 0.4;
  float hot       = smoothstep(0.32, 0.9, vStress / max(stressGlobal, 0.001));
  float patchMask = clamp(0.25 + s.region * 0.75 + hot * 0.5, 0.0, 1.25);
  s.response = clamp(s.load * sensitivity * patchMask, 0.0, 1.0);

  s.tension = no2 * sensitivity;

  // vThickness = displacement + breathing × 0.5 → recover the breathing phase
  s.breath = clamp((vThickness - vDetail) / 0.035, 0.0, 1.0);

  // CO → light temperature: partial tint, brightness kept constant
  vec3 tint = mix(vec3(1.0), uLightTint, 0.35);
  s.key = tint / max(luma(tint), 0.001);

  return s;
}

// Lighting on a relaxed normal: the folds stay legible without an embossed
// look; relaxed further around the poles, where the fold field converges into
// a starburst. softness 0 = full fold relief … 1 = flat. Each variant chooses.
// Stage 4 · surface-gradient bump (Mikkelsen) in world space. h = height along
// the normal toward the viewer, in world units; slopes are physically scaled by
// the actual screen-space footprint. Shading only — geometry is unchanged.
vec3 bumpWorld(vec3 Nw, float h) {
  vec3  sx  = dFdx(vWorldPos), sy = dFdy(vWorldPos);
  vec3  r1  = cross(sy, Nw),   r2 = cross(Nw, sx);
  float det = dot(sx, r1);
  vec3  grad = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
  vec3  n    = abs(det) * Nw - grad;
  return dot(n, n) > 1e-30 ? normalize(n) : Nw;     // degenerate pixel footprint → unchanged
}

// Stage 4 · X1: the vertex fold fractal continued two octaves finer, in the
// same flowing, anisotropic domain — so the new detail follows the existing
// folds instead of adding an unrelated texture. Octaves fade out before they
// get finer than ~2 pixels (no shimmer).
float fineHeight(Surface s) {
  vec3  d1 = vDomain * 15.0 + vec3(5.1, 2.3, 7.7);
  vec3  d2 = vDomain * 31.0 + vec3(1.9, 8.4, 3.3);
  float a1 = 1.0 - smoothstep(0.30, 0.60, length(fwidth(d1)));
  float a2 = 1.0 - smoothstep(0.30, 0.60, length(fwidth(d2)));
  float f1 = 1.0 - abs(noise(d1));
  float f2 = 1.0 - abs(noise(d2));
  float ridged = f1 * f1 * 0.65 * a1 + f2 * f2 * 0.35 * a2;
  // stronger on fold slopes than across broad, flat areas
  return ridged * (0.4 + 0.6 * smoothstep(0.05, 0.5, 1.0 - s.facing));
}

void setLight(inout Surface s, float softness) {
  // X2: up close, relax the lighting normal less, so fold shape survives
  float soft = softness * mix(1.0, 0.45, s.close * uCloseDefinition);
  vec3 Nl = normalize(mix(s.N, s.V, clamp(soft + s.pole * 0.45, 0.0, 0.92)));

  if (uFineDetail > 0.0 || uCloseDefinition > 0.0) {         // uniform branch
    mat3  toWorld = transpose(mat3(viewMatrix));
    float h = 0.0;
    // X2: the broad bulge layer moves the geometry but is missing from the
    // vertex normals; add its real slope back (outward = away from the viewer)
    h -= vBroad * 0.09 * sensitivity * uCloseDefinition * s.close;
    // X1: finer fold detail
    h -= fineHeight(s) * 0.0025 * uFineDetail * s.close;
    Nl = normalize(mat3(viewMatrix) * bumpWorld(normalize(toWorld * Nl), h));
  }

  vec3 L1 = normalize(vec3(0.5, 0.8, 0.6));      // same light directions as the original
  vec3 L2 = normalize(vec3(-0.4, -0.2, -0.5));
  s.NdL1 = dot(Nl, L1);
  s.NdL2 = dot(Nl, L2);
  s.NdH  = clamp(dot(Nl, normalize(L1 + s.V)), 0.0, 1.0);
  s.NdLr = dot(Nl, normalize(vec3(-0.85, 0.30, 0.30)));   // X3: grazing, from the left
}


// lighting-normal softness per material; uDiffuseRelief lets diffuse light
// follow the folds a little more (lower softness)
#define SOFT_BIO (0.70 - 0.18 * uDiffuseRelief)
#define SOFT_GEO (0.40 - 0.12 * uDiffuseRelief)

// ═════════════════════════════════════════════════════════════════════════
// STAGE 3C — MEMBRANE DEFINITION & TONAL DEPTH
// Applied at the end of the biological and geological shading (so also the
// transition). Palette unchanged: tints reuse existing tones — petrol from
// the cyan-grey / shadow colours, warm highlight from the peach-bronze tone.
// thin: 0…1 how thin the membrane is here (biological; 0 for geological).
// ═════════════════════════════════════════════════════════════════════════
vec4 defineSurface(vec4 c, Surface s, float thin) {
  vec3  col    = c.rgb;
  float a      = c.a;
  float near   = s.toneRelief;                     // 1 = lit ridge … 0 = crease / recess
  float recess = 1.0 - near;
  float pocket = smoothstep(0.30, 0.85, vBroad);   // broad outward pockets (recessed)

  // ── B · FOLD DEFINITION ─────────────────────────────────────────────────
  // tonal separation over the existing relief — a smooth gradient, no outlines.
  // Centred on the typical relief (≈0.45) so it redistributes tone rather than
  // darkening the whole membrane: the warm taupe level is kept.
  col *= mix(1.0, mix(0.84, 1.20, near), uFoldContrast);
  // only the deepest recesses turn slightly deeper and cooler (existing petrol hue)
  col  = mix(col, col * vec3(0.88, 0.97, 1.02) * 0.92, smoothstep(0.55, 1.0, recess) * uFoldCoolDepth);
  // broad structure: the bulge layer moves the geometry but not the normals,
  // so lighting never showed it — reveal it as soft tone instead
  col *= mix(1.0, mix(1.10, 0.86, pocket), uBroadStructure);

  // ── C · LIGHT INTERACTION ───────────────────────────────────────────────
  // soft warm highlight, selective: near ridges and thin membrane facing the
  // key light, only in some regions (existing peach-bronze tone)
  vec3  Nh  = normalize(mix(s.N, s.V, 0.5));
  float NdH = clamp(dot(Nh, normalize(normalize(vec3(0.5, 0.8, 0.6)) + s.V)), 0.0, 1.0);
  float sel = clamp(smoothstep(0.55, 0.95, near) + thin * 0.6, 0.0, 1.0) * smoothstep(0.25, 0.75, s.region);
  col += vec3(0.73, 0.60, 0.51) * s.key * pow(NdH, 8.0) * sel * 0.09 * uWarmHighlight;

  // shadow detail: the darkest tones settle on the existing charcoal-petrol
  // shadow instead of black (monotonic: tone order is preserved)
  float L = luma(col);
  col += vec3(0.10, 0.13, 0.15) * (1.0 - smoothstep(0.0, 0.16, L)) * 0.5 * uShadowLift;

  // membrane body: thin areas keep a faint veil instead of dissolving to black,
  // so the material stays readable against the dark atmosphere
  a = mix(a, max(a, 0.45), uMembraneBody);

  // ── Stage 4 · X3 raking light (close range only) ───────────────────────
  // A grazing light gives local tonal contrast across folds: slopes facing it
  // lift slightly in the existing warm bronze, slopes turned away settle darker.
  float rk      = clamp(s.NdLr, 0.0, 1.0);
  float rakeAmt = uRakingLight * s.close;
  col *= mix(1.0, 0.80 + 0.45 * rk, rakeAmt);
  col += vec3(0.73, 0.60, 0.51) * s.key * rk * rk * 0.05 * rakeAmt;

  return vec4(col, a);
}


// ═════════════════════════════════════════════════════════════════════════
// 1 · BIOLOGICAL — thin living membrane of variable thickness
// Matte and translucent. Thickness drives opacity; thick tissue is front-lit,
// thin tissue carries faint light from beyond and dissolves into the dark.
// ═════════════════════════════════════════════════════════════════════════
vec4 shadeBiological(Surface s) {
  // membrane thickness: two irregular fields + the folds
  float field = noise(vSurfacePos * 2.1 + vec3(time * 0.006, 0.0, -time * 0.004)) * 0.5 + 0.5;
  float fine  = noise(vSurfacePos * 6.5 - vec3(0.0, time * 0.007, 0.0)) * 0.5 + 0.5;
  // (relief kept light: on deep polluted folds it swings at fine scale and
  //  would read as glossy streaks rather than tissue)
  float thickness = s.relief * 0.15 + field * 0.52 + fine * 0.22 + (s.region - 0.5) * 0.30 + 0.04;

  // seen edge-on (fold flanks) the membrane reads denser — restrained Fresnel
  // (kept low: on deep polluted folds a strong term turns into wet-looking streaks)
  thickness += (1.0 - s.facing) * 0.25;

  // baseline respiration: inhaling stretches the membrane thinner
  thickness -= s.breath * 0.08;

  // NO₂ tension pulls the membrane taut: thin areas thinner, thick ones denser
  thickness = mix(thickness, smoothstep(0.30, 0.70, thickness), s.tension * 0.7);

  // accentuate the thin / thick contrast so the variation reads
  thickness = smoothstep(0.08, 0.92, thickness);

  // pollution thickens and dulls the tissue, locally
  thickness += s.response * 0.30;
  thickness  = clamp(thickness, 0.0, 1.0);

  // colour: restrained but varied — never flesh-red. Thin tissue drifts
  // between cyan-grey and blue-lilac; thick tissue between lilac-grey, milky
  // ivory and a warm peach-grey, region by region.
  vec3 thinCool  = vec3(0.40, 0.56, 0.62);  // cyan-grey
  vec3 thinLilac = vec3(0.52, 0.50, 0.68);  // blue-lilac
  vec3 lilac     = vec3(0.60, 0.55, 0.71);  // lilac-grey
  vec3 milky     = vec3(0.68, 0.66, 0.62);  // milky ivory
  vec3 peach     = vec3(0.73, 0.60, 0.51);  // peach-grey (warm, not pink)
  vec3 dullCol   = vec3(0.37, 0.38, 0.37);  // polluted: grey, opaque

  vec3 thinCol  = mix(thinCool, thinLilac, smoothstep(0.3, 0.8, fine));
  vec3 thickCol = mix(lilac, milky, smoothstep(0.15, 0.55, s.region));
  thickCol = mix(thickCol, peach, smoothstep(0.55, 0.95, s.region) * smoothstep(0.3, 0.8, field));

  vec3 tissue = mix(thinCol, thickCol, smoothstep(0.15, 0.85, thickness));
  tissue = mix(tissue, dullCol, s.response * 0.6);

  // very soft, matte light (near half-Lambert); denser tissue catches more of it.
  // uDiffuseRelief tightens the wrap so diffuse light reveals more structure.
  float wrapB = mix(1.0, 0.65, uDiffuseRelief);
  float diff = clamp((s.NdL1 + wrapB) / (1.0 + wrapB), 0.0, 1.0);
  vec3 col = tissue * s.key * (0.13 + diff * 0.52) * (0.35 + thickness * 0.75);

  // light from beyond the membrane passing through its thin areas
  float back = 0.55 + 0.45 * clamp(-s.NdL2, 0.0, 1.0);
  col += thinCol * s.key * (1.0 - thickness) * back * 0.22 * (1.0 - s.response * 0.8);

  // valleys recede, gently
  col *= mix(0.86, 1.0, smoothstep(0.0, 0.5, s.toneRelief));

  // a continuous veil that thins out to almost nothing in some regions
  float alpha = mix(0.20, 0.93, smoothstep(0.05, 0.80, thickness * 0.75 + s.region * 0.30));

  return defineSurface(vec4(col, alpha), s, 1.0 - thickness);
}


// four faint mineral hues for accent layers (geological)
vec3 mineralAccent(float k) {
  return k < 0.25 ? vec3(0.66, 0.57, 0.42)    // ochre
       : k < 0.50 ? vec3(0.57, 0.46, 0.40)    // rust-grey
       : k < 0.75 ? vec3(0.40, 0.50, 0.49)    // teal-grey
       :            vec3(0.43, 0.45, 0.53);   // slate
}

// ═════════════════════════════════════════════════════════════════════════
// 2 · GEOLOGICAL — sediment, erosion, pressure, accumulated history
// Strata of mineral tones folded by the relief, fine sediment grain,
// matte-to-satin light, cold shadows, regions thinning into the atmosphere.
// ═════════════════════════════════════════════════════════════════════════
vec4 shadeGeological(Surface s) {
  vec3 p = vSurfacePos;

  // ── STRATA — deposition layers along a tilted axis, folded by the relief.
  // NO₂ tension deforms the layers further (strata follow the folds more).
  vec3  axis = normalize(vec3(0.20, 1.0, 0.35));
  float warp = noise(p * 1.05 + vec3(11.0, 3.0, 7.0));
  float fold = s.relief * mix(1.0, 2.0, s.tension);
  float h = dot(p, axis) * 11.0 + warp * 2.4 + fold * 1.3 + time * 0.003;
  h += 0.5 * sin(h * 0.37 + 1.3) + 0.25 * sin(h * 1.13);  // irregular layer thickness (still monotonic)

  float layerId = floor(h);
  float f       = fract(h);
  float tone    = mix(hash11(layerId), hash11(layerId + 1.0), smoothstep(0.40, 1.0, f));
  // in some regions the layers are distinct, elsewhere they merge into
  // homogeneous deposit — avoids a regular striped look
  tone = mix(0.5, tone, mix(0.30, 1.0, smoothstep(0.2, 0.8, s.region)));
  float bed     = smoothstep(0.0, 0.18, f);              // soft tonal dip at each layer base, not a line

  // ── MICRO — fine sediment grain, stretched along the layers
  vec3  t1 = normalize(cross(axis, vec3(1.0, 0.0, 0.0)));
  vec3  t2 = cross(axis, t1);
  float grain = noise(vec3(h * 9.0, dot(p, t1) * 34.0, dot(p, t2) * 34.0));

  // ── PALETTE — four mineral tones per state. Clean: milky ivory, pale grey,
  // warm grey, blue-grey. Polluted: darker mineral grey, green-grey.
  // Driven by the local, adapted response — a gradual shift, never a switch.
  float r = s.response;
  vec3 c0 = mix(vec3(0.70, 0.68, 0.63), vec3(0.36, 0.37, 0.35), r);
  vec3 c1 = mix(vec3(0.58, 0.60, 0.61), vec3(0.31, 0.35, 0.32), r);
  vec3 c2 = mix(vec3(0.48, 0.46, 0.43), vec3(0.25, 0.27, 0.25), r);
  vec3 c3 = mix(vec3(0.46, 0.48, 0.51), vec3(0.23, 0.25, 0.27), r);
  vec3 shadow = mix(vec3(0.10, 0.13, 0.19), vec3(0.05, 0.07, 0.11), r);

  vec3 base = tone < 0.34 ? mix(c0, c1, tone / 0.34)
            : tone < 0.67 ? mix(c1, c2, (tone - 0.34) / 0.33)
            :               mix(c2, c3, (tone - 0.67) / 0.33);

  // ── ACCENT MINERALS — roughly one layer in three carries a faint mineral
  // hue; weaker where layers merge, dulled toward green-grey by pollution
  float blendF = smoothstep(0.40, 1.0, f);
  vec3  accent = mix(mineralAccent(hash11(layerId * 1.73 + 7.1)),
                     mineralAccent(hash11((layerId + 1.0) * 1.73 + 7.1)), blendF);
  float accW   = mix(smoothstep(0.62, 0.90, hash11(layerId * 2.31 + 1.7)),
                     smoothstep(0.62, 0.90, hash11((layerId + 1.0) * 2.31 + 1.7)), blendF);
  accW  *= mix(0.4, 1.0, smoothstep(0.2, 0.8, s.region));
  accent = mix(accent, vec3(0.30, 0.34, 0.31), r * 0.8);
  base   = mix(base, accent, accW * 0.55);

  // regional temperature: broad warm ↔ cool drift across the structure
  base *= mix(vec3(0.97, 1.0, 1.04), vec3(1.04, 1.0, 0.95), smoothstep(-0.4, 0.4, warp));

  // macro: broad regions of denser / paler deposit
  base *= mix(0.84, 1.06, s.region);
  base *= mix(0.92, 1.0, bed);
  base *= 1.0 + grain * 0.13;
  // erosion: exposed crests are paler, drier and slightly warmer (oxidised)
  float crest = smoothstep(0.65, 1.0, s.toneRelief);
  base = mix(base, c0, crest * 0.30);
  base *= mix(vec3(1.0), vec3(1.04, 1.0, 0.94), crest * (1.0 - r));

  // ── LIGHT — matte-to-satin, valleys in cold shadow
  float wrapG  = mix(0.5, 0.4, uDiffuseRelief);
  float diff   = clamp((s.NdL1 + wrapG) / (1.0 + wrapG), 0.0, 1.0);
  float cavity = smoothstep(0.0, 0.6, s.toneRelief);
  vec3  col    = base * s.key * (0.14 + diff * 0.52) * mix(0.60, 1.0, cavity);
  col = mix(col, shadow, clamp((1.0 - diff) * 0.40 + (1.0 - cavity) * 0.45, 0.0, 1.0) * 0.50);

  // satin: broad, faint sheen on exposed crests only
  col += s.key * pow(s.NdH, 10.0) * smoothstep(0.55, 0.95, s.toneRelief) * 0.035 * (1.0 - r * 0.5);

  // density: some regions and deep valleys thin out into the atmosphere;
  // pollution packs the material denser
  float density = mix(0.45, 1.0, smoothstep(0.1, 0.65, s.region)) * mix(0.75, 1.0, cavity);
  float alpha   = clamp(mix(0.42, 0.97, density) + r * 0.08, 0.0, 1.0);

  return defineSurface(vec4(col, alpha), s, 0.0);
}


// ═════════════════════════════════════════════════════════════════════════
// 3 · SUBSURFACE — translucent, optical depth, ice-like layers
// A clear skin over a dark interior; soft sheet-like layers sit below the
// surface and shift with the viewpoint (parallax). Pollution scatters light:
// the skin turns milky and the depth flattens.
// ═════════════════════════════════════════════════════════════════════════
vec4 shadeSubsurface(Surface s) {
  vec3 p  = vSurfacePos;
  vec3 Vo = normalize(uCameraLocal - p);               // view direction in object space

  // clarity: clean air is clear and deep; pollution clouds it
  float clarity = 1.0 - s.response;

  // two interior layers below the surface along the view ray → parallax;
  // they drift slowly with the existing flow field
  vec3  p1 = p - Vo * 0.08 + uFlowA * time * 0.010;
  vec3  p2 = p - Vo * 0.22 - uFlowB * time * 0.006;
  float n1 = noise(p1 * 2.6);
  float n2 = noise(p2 * 1.4 + 9.1);
  float sheet1 = pow(1.0 - abs(n1), 3.0);              // soft sheet-like layers
  float sheet2 = pow(1.0 - abs(n2), 2.0);

  vec3 deep    = vec3(0.030, 0.040, 0.050);
  vec3 iceDeep = vec3(0.17, 0.21, 0.24);
  vec3 iceMid  = vec3(0.36, 0.42, 0.45);
  vec3 skinCol = vec3(0.60, 0.64, 0.66);
  vec3 haze    = vec3(0.50, 0.51, 0.49);               // scattering in polluted air: flat, milky

  // interior: the deeper layer is absorbed first as clarity drops
  vec3 interior = deep
                + iceDeep * sheet2 * 0.90 * clarity
                + iceMid  * sheet1 * 0.65;
  interior *= s.key;

  // surface skin: clear where it faces the viewer, denser on crests and fold
  // flanks (controlled Fresnel); pollution makes it milky and opaque
  float fres = pow(1.0 - s.facing, 1.5);
  float skin = 0.10 + s.relief * 0.16 + fres * 1.1;
  skin = clamp(mix(skin, 0.90, s.response * 0.9), 0.0, 1.0);

  // scattered light is flat: as pollution rises the skin loses its modelling
  float diff  = clamp((s.NdL1 + 0.4) / 1.4, 0.0, 1.0);
  float light = mix(0.18 + diff * 0.55, 0.30 + diff * 0.22, s.response);
  vec3  surface = mix(skinCol, haze, s.response) * s.key * light;
  vec3  col = mix(interior, surface, skin);

  // restrained Fresnel edge on fold flanks, clearer when the air is clean
  col += skinCol * s.key * fres * 0.12 * clarity;

  // very subtle iridescence: a narrow, desaturated hue shift on fold flanks,
  // in patches, breathing with the membrane, gone when the air is polluted
  float film  = fres * smoothstep(0.35, 0.8, sheet1) * clarity * (0.4 + 0.6 * s.breath);
  float phase = (1.0 - s.facing) * 2.5 + n1 * 1.7 + time * 0.01;
  vec3  irid  = mix(vec3(0.55, 0.68, 0.70), vec3(0.68, 0.63, 0.74), 0.5 + 0.5 * sin(phase * 6.2832));
  col += (irid - vec3(luma(irid))) * film * 0.9;

  // restrained specular: a soft sheen, not glass
  col += s.key * pow(s.NdH, 32.0) * 0.06 * mix(0.4, 1.0, s.relief) * clarity;

  // valleys sink a little deeper
  col *= mix(0.72, 1.0, smoothstep(0.0, 0.5, s.relief));

  float alpha = clamp(mix(0.72, 0.97, skin) + sheet1 * 0.04, 0.0, 1.0);

  return vec4(col, alpha);
}


// ═════════════════════════════════════════════════════════════════════════
// 4 · TRANSITION — biological in clean air, geological under pollution
// Both materials are shaded from the same inputs and blended per pixel by the
// local, adapted pollution response (s.response), with an irregular front:
// sediment takes over the membrane patch by patch, and recedes again as the
// organism adapts. Each side keeps its own lighting softness.
// ═════════════════════════════════════════════════════════════════════════
// how far a pixel has turned from membrane (0) to sediment (1)
float transitionAmount(Surface s) {
  // irregular front so patches turn at different times — not a uniform crossfade
  float front = noise(vSurfacePos * 3.1 + vec3(4.2, -time * 0.003, 1.7)) * 0.5 + 0.5;
  return smoothstep(0.12, 0.62, s.response + (front - 0.5) * 0.30);
}

vec4 shadeTransition(Surface s) {
  Surface sb = s; setLight(sb, SOFT_BIO);
  Surface sg = s; setLight(sg, SOFT_GEO);
  return mix(shadeBiological(sb), shadeGeological(sg), transitionAmount(s));
}


// ═════════════════════════════════════════════════════════════════════════
// 5 · HYBRID — the geological STRUCTURE with the transition COLOUR
// Light and shadow (strata, relief, grain, density) come from the geological
// shading; hue and saturation come from the transition material (warm taupe /
// bronze, charcoal / petrol, membrane tones turning to sediment with pollution).
// Per pixel: transition chromaticity × geological luminance, geological opacity.
// ═════════════════════════════════════════════════════════════════════════
// vivid = false (palette-faithful): the transition's colour is carried over as
// an absolute offset from grey — exactly as much colour as it has. Its dark
// petrol / charcoal areas hold little colour, so they stay subtle; its warm
// taupe / bronze areas keep their warmth.
// vivid = true (literal): the transition's hue is scaled to the geological
// brightness — dark cool areas become brighter, bluer tones.
vec4 shadeHybrid(Surface s, bool vivid) {
  Surface sb = s; setLight(sb, SOFT_BIO);
  Surface sg = s; setLight(sg, SOFT_GEO);
  vec4 geo  = shadeGeological(sg);                                   // structure
  vec4 tran = mix(shadeBiological(sb), geo, transitionAmount(s));     // colour
  float lt  = luma(tran.rgb);
  float lg  = luma(geo.rgb);
  vec3 col;
  if (vivid) {
    // hue normalised to unit brightness; relaxes to neutral in near-black areas
    vec3 hue = mix(vec3(1.0), tran.rgb / max(lt, 0.001), smoothstep(0.008, 0.05, lt));
    col = hue * lg;
  } else {
    // measured as it appears on screen (after transparency over the dark):
    // the transition's thin veils are mostly transparent, so their colour on
    // screen is faint petrol — that is the amount carried over
    vec3  tranSeen = tran.rgb * tran.a;
    float ltSeen   = luma(tranSeen);
    float lgSeen   = lg * geo.a;
    col = max(vec3(lgSeen) + (tranSeen - vec3(ltSeen)), 0.0) / max(geo.a, 0.001);
  }
  return vec4(col, geo.a);
}


// ═════════════════════════════════════════════════════════════════════════
// STAGE 5 · A — LIGHT CURRENTS
// Soft light volumes in the air between the camera and the membrane. Each
// current is a chain of segments with a Gaussian cross-section; the light seen
// along a view ray is integrated analytically (closest approach of ray and
// axis → no ray-marching, no geometry, no hard edges from any angle).
// Same intensity / width formulas as currents.js (particles use those).
// ═════════════════════════════════════════════════════════════════════════
float currentIntensity(vec4 P, vec4 Q, float uc) {
  float gu = mix(P.x, P.y, uc);
  return Q.x * smoothstep(0.0, 0.10, gu) * (1.0 - smoothstep(0.60, 1.0, gu))
       * (0.55 + 0.45 * (0.5 + 0.5 * sin(gu * 7.0 - time * 1.2 + Q.y)));
}
float currentWidth(vec4 P, vec4 Q, float uc) {
  float gu = mix(P.x, P.y, uc);
  return mix(P.z, P.w, uc) * (1.0 + 0.22 * sin(gu * 11.0 + Q.y * 1.7 - time * 0.5));
}

// x = light scattered in the air along the ray, y = light falling on the membrane
vec2 lightCurrents(vec3 ro, vec3 rd, float L, vec3 X) {
  vec2 acc = vec2(0.0);
  for (int i = 0; i < 9; i++) {
    vec3  A = uShaftA[i];
    vec3  E = uShaftB[i] - A;
    vec4  P = uShaftP[i];
    vec4  Q = uShaftQ[i];
    float len2 = dot(E, E);

    // in the air: closest approach between the view ray and the current's axis
    vec3  w0  = ro - A;
    float b   = dot(rd, E), d = dot(rd, w0), e = dot(E, w0);
    float den = max(len2 - b * b, 1e-6);
    float u   = (e - b * d) / den;
    float s   = clamp((b * e - len2 * d) / den, 0.0, L);          // stays between camera and membrane
    float win = smoothstep(-Q.z, Q.z, u) * (1.0 - smoothstep(1.0 - Q.w, 1.0 + Q.w, u));
    float uc  = clamp(u, 0.0, 1.0);
    float w   = currentWidth(P, Q, uc);
    vec3  dv  = ro + rd * s - (A + E * u);
    float sinT = sqrt(max(1.0 - b * b / len2, 0.0));
    acc.x += win * currentIntensity(P, Q, uc) * exp(-dot(dv, dv) / (w * w)) * w * 1.7725 / max(sinT, 0.35);

    // on the membrane: light pooling around the openings and where a current passes close
    float up  = clamp(dot(X - A, E) / len2, -Q.z, 1.0 + Q.w);
    float upc = clamp(up, 0.0, 1.0);
    float wl  = currentWidth(P, Q, upc) * 1.5 + 0.10;
    vec3  dp  = X - (A + E * up);
    float winP = smoothstep(-Q.z, Q.z, up) * (1.0 - smoothstep(1.0 - Q.w, 1.0 + Q.w, up));
    acc.y += winP * currentIntensity(P, Q, upc) * exp(-dot(dp, dp) / (wl * wl));
  }
  return acc;
}


void main() {
  vec4 c;
  if (uMaterialVariant == 0) {
    c = shadeOriginal();
  } else {
    Surface s = surfaceInputs();
    if (uMaterialVariant == 1)      { setLight(s, SOFT_BIO); c = shadeBiological(s); }
    else if (uMaterialVariant == 2) { setLight(s, SOFT_GEO); c = shadeGeological(s); }
    else if (uMaterialVariant == 3) { setLight(s, 0.50); c = shadeSubsurface(s); }
    else if (uMaterialVariant == 5) { c = shadeHybrid(s, false); }
    else if (uMaterialVariant == 6) { c = shadeHybrid(s, true); }
    else                            { c = shadeTransition(s); }
  }

  vec3  color = c.rgb;
  float alpha = c.a;

  // Stage 5 · A: light currents. Existing palette only — warm bronze in the
  // core, milky toward the edges — tinted by the scene light (CO → temperature).
  if (uLightCurrents > 0.0 && uMaterialVariant != 0) {
    vec3  ro = cameraPosition;
    vec3  rd = vWorldPos - ro;
    float L  = length(rd);
    rd /= L;
    vec2  lc = lightCurrents(ro, rd, L, vWorldPos);
    vec3  tint = mix(vec3(1.0), uLightTint, 0.35);
    tint /= max(luma(tint), 0.001);
    vec3  warm  = vec3(0.73, 0.60, 0.51) * tint;
    vec3  milky = vec3(0.68, 0.66, 0.62) * tint;
    color += warm * lc.y * 0.60 * uLightCurrents;                       // light falling on the membrane
    // premultiplied over the dark background: the membrane (its alpha) plus the
    // lit air in front of it — identical compositing, just with the air added
    color = color * alpha + mix(warm, milky, 0.4) * lc.x * 2.4 * uLightCurrents;
    alpha = 1.0;
  }

  if (uMaterialVariant != 0) color = clamp(color + dither() / 255.0, 0.0, 1.0);

  gl_FragColor = vec4(color, alpha * uFade);
}
