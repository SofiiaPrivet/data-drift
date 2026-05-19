# Process Log

## [18.05.2026]

**HUD overlay + live data fix + camera controls**

Fixed live data fetch failing on datadrift.art — added `VITE_API_KEY` to Vercel environment variables and redeployed. Repositioned camera to face all three particle cluster centers, placed along the plane normal of the cluster triangle.

Built HTML/CSS HUD overlay: live PM₂.₅, PM₁₀, NO₂, CO bars with actual μg/m³ values, sensitivity indicator with state label (Sensitized / Adapting / Normalized), and dynamic reaction text describing organism behaviour. Added `?` toggle button to show/hide HUD, nav hint at bottom center that fades on first interaction. Implemented arrow key camera rotation via spherical coordinate manipulation. Enabled particle system (was previously hidden).

**Working:** Live data displaying correctly in HUD on both localhost and datadrift.art. Arrow keys rotate camera smoothly alongside mouse drag. HUD panel opens and closes cleanly. Reaction text updates dynamically based on dominant pollutant and sensitivity state. Particles visible and clustering as expected.  
**Next:** Continue refining visual and UI system.

---

## [23.04.2026]

**Shader rebuild + pollution-driven lighting**

Rewrote vertex shader geometry: wider fold spacing, elongated anisotropy, removed basin displacement system that caused a visible seam. Added nano detail layer; removed hard smoothstep cutoffs from macro/mid layers. Fixed inverted pole jitter bug — starburst artifact significantly reduced.

Rebuilt lighting as pollution-driven: clean air = open/milky; heavy pollution = dark/tense. Added peak glow, recession vignette, iridescent edge sheen. Switched color palette to Jupiter atmosphere reference with spatially varying warm/cool geography.

**Working:** Fold structure covers full sphere without displacement boundary. Color palette is spatially variable — warm/cool slopes, teal/umber valleys, iridescence at edges. Ambient brightness responds to real pollution data.  
**Blocker:** One slow-moving wave line still visible — caused by macro→mid amplitude coupling at noise zero crossings.  
**Next:** Resolve remaining wave artifact, re-enable particles, calibrate adaptation system for Berlin's clean air levels.

---

## [21.04.2026]

**Live data integration**

Reorganized project into modular folder structure. Connected real OpenWeatherMap API via .env. Confirmed live PM2.5, PM10, NO₂, CO data from Berlin fetching correctly in the browser.

**Working:** Modular structure clean and functioning. Real Berlin air quality data fetching correctly.  
**Next:** Continue working on visual response to data.
