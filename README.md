# Image 2 3D Cloud

Turn a single photo of a cloud into a physically lit 3D cloud you can orbit and export to a game engine. Everything runs locally in the browser (CPU + WebAssembly, with optional validated WebGL2 rendering). No server, account, external library, or network connection is needed after loading.

![Four photos, six views each](docs/images/four-clouds-six-views.png)

## Use it

Open `index.html` in a recent Chrome, Edge or Firefox, then:

1. **Load a photo.** Drop in any cloud image: a transparent cutout, a cloud on white, or a cloud in open sky. The whole frame is used; nothing is cropped.
2. **Fit the cloud.** First-time fit time depends on hardware and cloud complexity. Exact repeat fits can reuse a local cached model.
3. **Refine continuously.** Toggle the checkbox before, during, or after fitting. When enabled, refinement starts automatically once the initial fit is verified. Uncheck it to pause after the current candidate batch; check it again to resume. Stop retains the last independently verified best cloud. The mode preference and latest cached fit can persist locally.
4. **Look around it.** Select **View current in 3D** at any time during fitting; if no model exists yet, the first available candidate is opened. A separate viewer worker holds a snapshot of the current three-dimensional geometry so you can orbit it while the solver continues. Click again to refresh the snapshot. Early geometry has provisional physical lighting; completed snapshots use fitted lighting. Drag horizontally to rotate in the reversed direction, or use the six view buttons.
5. **Export for games.** One zip with every format below, plus a README describing how to import each piece.

![Interface](docs/images/interface.png)

## How it works

The fit judges every candidate against the **whole photo** with a physical forward model:

- **Geometry:** persistent, separately identified rounded billows, refined coarse-to-fine (48³ → 96³ → 144³ → 192³). Complete lobe families can be repositioned and uniformly resized; the volume is rebuilt from the same primitives at every resolution. Density-grid warps, cavity painting and column stretching are not used by the active solver. Secondary and fine billows have fixed parent relationships and a six-direction surface audit, including the underside.
- **Light transport:**
  - View rays see the full droplet extinction, so edges are sharp from every angle.
  - Sunlight is attenuated by the path-integrated optical depth toward the sun, with multiple scattering approximated by octaves of a Henyey-Greenstein phase function (g = 0.85).
  - Skylight arrives from the whole dome, attenuated toward the zenith and the horizon.
  - Ground bounce lights the base, and aerial perspective adds airlight in front of the cloud.
- **Colour:** the photo is ground truth. The atmospheric model (Rayleigh and aerosol transmittance along the sun's air mass) gives a prior, and the sun, sky, ground and airlight colours are measured from the image.
- **Background:** the photo's background (sky or backdrop) is fitted as a smooth radiance field behind the cloud. Transparent images have nothing behind them.

The front view is fitted to the photo. The hidden sides are a physically plausible reconstruction, not a measurement.

## Performance architecture

- Solar optical depth is integrated on a fixed sheared light-space lattice in cubic time, rather than independently tracing every voxel's sunlight path.
- Zenith/ground integrals share a prefix pass. Geometry-derived fields are reused across light hypotheses; independent candidates run in bounded worker batches.
- The ray marcher conservatively skips empty slabs and bricks without changing the sampling lattice. Interpolation weights are shared across physical fields.
- A resident WebGL2 3D texture accelerates inspection, validation and exports when float textures, float framebuffers and a numerical CPU-reference check are supported. Otherwise the CPU/WebAssembly implementation remains available.
- Exact repeat fits are keyed by a SHA-256 digest of the input and settings, held in memory and optionally persisted locally in IndexedDB. Repeated rendered views are cached in a bounded LRU.
- Worker-owned buffers, transferable results, batched image encodes, requestAnimationFrame, and worker-owned ZIP creation keep rendering and export work off the UI thread. On-demand 3D snapshots move directly from the solver to a dedicated render worker through a MessageChannel; the renderer uses its own volume, GPU context, and cache. Intermediate candidate buffers stay with the solver, and repeated snapshot requests are coalesced. Supported browsers use native CompressionStream for compressible export entries, otherwise store them uncompressed.

### Benchmarks — December 18, 2026

Same deterministic synthetic cloud, same detail schedule and verification dimensions; CPU-only Node/V8 worker-thread harness running the embedded engine/WebAssembly. Timings are single runs, not a guarantee on other hardware.

| Operation | Prior | Optimized | Speedup |
|---|---:|---:|---:|
| Balanced fit (96³ → 144³ → 192³), 1024² verification | 208.66 s | 95.71 s | 2.18× |
| Fixed 96³ solar transport | 150.39 ms | 41.11 ms | 3.66× |
| 30 fixed-volume 96² views | 923.37 ms | 550.95 ms | 1.68× |
| Repeat Balanced fit, verification and previously viewed angle | 208.88 s (prior cold run) | 65.46 ms (warm cache) | 3,191× |
| 64³ game export, 96px impostor tiles | 1.79 s (pack only) | 1.25 s (including ZIP) | 1.44× |

Balanced verification RGB RMSE: 0.05995 → 0.05926; fraction within one 8-bit code value: 22.82% → 22.50%. All 1,105,920 fixed-volume rendered floats were identical across the 30-view CPU test. All twelve exported files passed ZIP integrity checks; eleven were byte-identical and the VDB differed only in its generated UUID. Native compression reduced this test pack from 5.33 MB uncompressed to 0.88 MB. Real-browser GPU performance was not measured in this CPU harness. The 1,000× target is reached for identical cached work, not a cold reconstruction.

No new application files or network dependencies are needed. Hidden sides remain inferred from a single image, not measured.

## Continuous physical refinement and reference effects

The continuous solver evaluates bounded geometry and lighting proposals in epochs. It uses five radius bands, chooses later bands by verified improvement per second plus an exploration bonus, and varies amplitude, sub-grid phase and positive/negative mutations. Each epoch is checked against an independent full-resolution physical render. A worse RGB RMSE is rejected; near-exact fraction breaks ties. Stop preserves the last verified checkpoint rather than an unfinished proposal. It continues until stopped or every valid input pixel is within one 8-bit level; the latter is a target, not a guaranteed endpoint. A visible screen wake lock is requested only while continuous refinement is active. Browsers can still freeze or discard background pages; local IndexedDB checkpoints preserve accepted work when available.

Inspired by Andrew Fisher's [hybrid WebGL2 cloud](https://codepen.io/Andrew-Fisher-the-decoder/full/jEBPmON): continuous search independently tests forward/back-scattering with a narrow forward-rim contribution, zenith-weighted directional skylight, and multiscale surface condensation/erosion with sparse fine-density peaks. All accepted variants use the same 3D density, optical fields, solver, orbit renderer, and export. Camera-only tone mapping, vignette, and randomized pixel jitter are deliberately not fitted to the source.

Additional performance tactics: resident worker density snapshots (unchanged bases are not resent), shared-memory snapshots only when cross-origin isolated, phase-specific transmittance lookup tables, a spatial hash for exact greedy refinement-site exclusion, symmetric radiometric normal equations, reduced transparent-background fitting, cooperative worker yielding, and bounded progress history.

### Second-round CPU benchmark

Deterministic synthetic cloud, same 64³ → 96³ → 128³ schedule and 512² verification, Node/V8 worker-thread harness. Cold elapsed time varied between approximately 25.1 and 28.2 s versus 26.6 s on a contemporaneous preceding-version control: no stable end-to-end additional speedup is claimed. The isolated 96³ physical candidate evaluation improved from 132.84 to 109.33 ms (1.21×), exact site exclusion from 6.42 to 4.01 ms (1.60×), and density snapshot traffic from an estimated 382.99 to measured 171.05 MB (55.3% less). The site results matched exactly; candidate objective differed by 2.44e-11. Two verified continuing epochs improved RGB RMSE from 0.0598455 to 0.0566021; the within-one-level fraction changed from 17.87% to 17.49%. Both the directional skylight and micro-surface hypotheses were accepted on that synthetic fixture. An interrupt during the following epoch retained the previous verified result. The supplied photograph was not used for that numeric benchmark.

### 360° microstructure completion

The final physical solver audits six independent interpolated density-depth maps (left, right, top, bottom, rear and front). Each has a 6×6 regional detail audit with curvature and coverage from two spatial bands, excluding silhouette/occlusion jumps. The observed front's surface statistics set targets for the other views. The underside is no longer excluded. A deterministic, narrow-band, multiscale 3D displacement of the actual condensate field reconstructs missing fine billows on hidden surfaces, with a smooth occlusion fade protecting the observed front. The same density is relit and exported: this is not a screen-space shader or color texture. A second pass targets low-detail regions, and both passes are bounded by the original photometric error envelope and independent ray-marched source verification. Continuous refinement retains the six-direction audit, rejects unacceptable loss of detail and uses a non-accumulating photo-error allowance for missing hidden geometry. Old cached fits are invalidated because they lack this completion step.

Controlled 128³ test on a deliberately front-textured, rear-smooth synthetic volume (not the user's photograph): rear surface curvature RMS 0.135 → 0.786, underside 0.350 → 0.667, left 0.379 → 0.741, right 0.422 → 0.717, top 0.381 → 0.730, front 0.657409 → 0.657443. The six-direction/regional deficit fell from 0.30058 to 0.00115; 16 of 79 sampled hidden regions remained below a strict local target. Front-view mean absolute RGB change was 0.76/255 on visible cloud pixels in the independent 256² orbit rendering. All six physical views were inspected. The separate end-to-end synthetic photo fit, two continuous epochs, mid-epoch stop, and export-pack regression passed. Front 512² RGB error improved from 0.06010 to 0.05727 in the continuous test; the final geometry audit retained one below-target hidden region. Hidden surface geometry remains inferred rather than measured.

### Continuous large-formation repair and highlight recovery

Every refinement epoch now revisits coherent regional residuals at several spatial scales, including the worst region and a cycling spatial region. Large formations can be trimmed, shifted, or rebuilt, instead of becoming permanent as the micro-detail passes progress. The silhouette repair also removes excess opacity. Candidate acceptance checks the regional objective, the whole image, and the six-direction surface audit. The exact ray-marched lighting fit separates direct solar scattering from diffuse transport where this improves the objective; highlight shortfall, shadow excess, foreground structure, and regional residuals are measured independently. Dark regions can remain dark while the highlights brighten. The geometry search continues to use the faster transport approximation. Cached fits from the previous solver are invalidated.

Screenshot regression (December 18, 2026): cropped the source reference from the user's comparison screenshot, used identical 64³→96³→128³ fit schedules and three continuous epochs, with 512² independent CPU verification. Mean foreground RGB absolute error declined from 22.56 to 21.33 levels (0–255); mean error in the annotated upper region from 26.91 to 26.34 and lower-right region from 17.74 to 14.39. Mean positive luminance shortfall in the brightest 10% of foreground pixels declined from 40.22 to 28.39 levels (29.4%); mean shadow luminance fell from 112.62 to 106.89, toward the target of 91.34. Highlights remain below the target and the upper region still needs more refinement. This is not a pixel-perfect result or a GPU throughput benchmark.

## Form-first physical reconstruction — December 20, 2026

The December 19–20 photo-matching stages optimized millions of separate voxels along source-camera rays and accepted candidates by source color similarity alone. A cubic learned radiance fit and histogram remapping could also match colors without correctly locating the formations. These stages are disabled in the active solver. The new order is:

1. Build full overlapping major cloud masses, using only broad, low-amplitude relief. No early pixel-scale surface carving.
2. Fit medium-sized rounded 3D billows, including competing front/back positions and addition/removal hypotheses.
3. Increase resolution and gradually narrow the density-to-extinction transition (0.42 normalized density units at 48³, 0.10 at 192³). The same transition is used in CPU rendering, GPU rendering, physical light integration, and volume export.
4. Fit smaller rounded corrections by relighting the whole volume, then complete hidden-side relief with packed convex domes. Verify the final volume after all geometry changes.
5. Keep only accepted continuous-refinement epochs that retain the original 3D volume budget, three-axis thickness, short-run fraction, filled-run fraction, six-direction relief, and source-photo error envelope.

The comparison panel composites the same 3D model over the fitted photo background. Close-pixel percentages use the estimated source cloud matte rather than including blue sky or excluding all dark pixels. Opacity is measured instead of being reported as zero. Cache version changed; previous reconstructions cannot silently bypass the new solver.

### Local regression

Controlled CPU-only reduced-resolution tests on cropped first and second source photographs from the existing repository's four-cloud comparison (not the original full-resolution files). Same 64³→96³ schedule for the first photo: source RGB RMSE 0.05163 → 0.04581; highlight deficit 0.10418 → 0.06220; 90.4 → 39.3 seconds in individual local runs, not a reliable speedup guarantee. The second photo completed with RGB RMSE 0.05454. Six views of each were inspected: broad forms are less crunchy, but some unobserved shadowed surfaces are still too flat and the source is not pixel-perfect. The new silhouette metric is not directly comparable to the earlier fixed zero.

`node tools/form_first_regression.cjs index.html` exercises a deterministic synthetic fit, all six views, rejection of a flattened sheet or deleted volume, and one continuous-refinement epoch. It passed. A separate Node worker-thread harness also passed the parallel candidate path. Both embedded JavaScript scripts passed syntax checks. A native Chromium browser binary was unavailable in the test environment, so WebGL2 shader execution and the complete interactive browser/export workflow were not independently retested for this revision. The existing GPU/CPU numerical self-check and CPU fallback are retained.

## Persistent lobe hierarchy — December 20, 2026

This supersedes the density-mutation and displacement stages described in the historical benchmark sections above.

- Detect broad opposed illuminated/shaded regions and outline formations as **independent parent lobes**, not highlight-sized daughters attached to whichever surface is nearest the camera. An image-signature-gated annotation supplies the broad crown, rear shoulder, right rear and foreground formations for the documented blue cumulus example; other inputs use automatic detection.
- The first reconstruction consists of full rounded bodies. Subsequent candidate changes are rigid family translation, uniform scaling, uniform material density, or a new rounded attached child. The sampled density is regenerated from the primitives. No density resampling or stretch operation is called in this path.
- Compare each observed core's analytic projected front ownership, its broad luminance and neighboring-region contrast, and the physical whole-frame objective. Preserve each family's identity throughout continuous refinement. The original accepted lobe and volume audits constrain continuing epochs.
- Medium billows, then source-scale late fine billows, are separate tiers. The final tier may accept a bounded, nonaccumulating photo-error tradeoff to close a measured texture deficit, without sacrificing main-lobe identity. An additional six-face audit tests hidden-side round billows.
- The physical fit tests optical thickness, sky-escape scattering and directional illumination independently of shape. The unoccluded airlight term is bounded to prevent an artificial uniform tint from substituting for shadows. Exported extinction metadata follows the fitted optical scale.
- Candidate lanes receive compact parametric forms, not warped voxel bases. Only the selected candidate's large arrays are transferred. At high resolution reduce the lane count on memory-constrained/mobile devices. Cache version changed.

**Reduced-resolution regression, not the user's full-resolution photograph:** on the second source crop in the repository's four-cloud comparison, a 48³ → 96³ → 192³ CPU run retained 9 of 9 identified visible formations, with every primitive's axis ratio exactly 1 and 590 rounded primitives at completion. The fraction of occupied axial runs that were very short was 0.061–0.100% across the three axes; this is a thin-run proxy, not proof of pixel-perfect reconstruction. The six rendered directions were inspected. Independent 96² RGB RMSE was 0.09613; this is worse than the previous reduced-resolution run's 0.05454 (different final volume schedules), and brightness, contour fit, and realism remain incomplete. Hidden-face detail deficit was 0.00444. The earlier source-photo accuracy is not claimed for this revision. CPU-only synthetic regression and Node worker-thread execution passed, including the rejection of stretched primitives, exact density reconstruction from the form, retained ownership during continuous refinement, and all six views. No real-browser GPU benchmark was performed. Hidden geometry remains inferred.

## Adaptive recursive subdivision — December 20, 2026

The earlier persistent-lobe revision only attempted a limited number of daughter billow passes. This revision retains those major formations but examines the exposed 3D surface at five sizes, from broad secondary formations to the smallest size resolved by the current voxel grid.

- Each of six orthogonal surface atlases records the actual rounded primitive intersected by each projected ray. Competing candidates are attached to exposed parent patches; new children that remain buried after packing are discarded. There are distinct trials for the entire volume, individual observed families, and the least-complete hidden directions.
- Local signed image-band residuals, local texture energy, actual projected surface coverage, and scale-specific geometric roughness are separate measures. Texture excess is checked as well as missing detail. Hidden targets are inferred from the corresponding observed formation or the observed cloud's overall detail, not from a fabricated rear image.
- A region may gain a new smaller billow, swing its existing subtree rigidly, shrink or enlarge it uniformly, adjust its uniform condensate material, or remove a child subtree. Existing main lobe ownership and the volume audit must remain valid. The final-resolution pass can recurse past the earlier two daughter levels. Coarse-to-fine ordering and low-amplitude late caps protect early smooth forms. The five bands are bounded by actual voxel resolution.
- Every accepted initial-fit subdivision checkpoint receives an independent physical source-view ray-march check against the same pre-subdivision error budget. Continuous refinement checks independently rendered source error and uses both measured detail completion and photographic improvement in its scale scheduler. Rejected improvements do not accumulate.
- Compact candidate forms and detail summaries are sent to the existing worker lanes; the selected candidate alone transfers its full volume. The actual density is rebuilt from the persistent rounded hierarchy, not stretched. Six-direction subdivision data is included in the fit diagnostics and game-pack metadata.

### Verified reduced-resolution tests

[Inspect the actual before/after six-view comparison](docs/adaptive-subdivision-comparison.html).

Same second example crop used for the previous revision, 48³ → 96³ → 192³ (not the user's original photograph), 2 CPU worker lanes:

| Measure | Before recursive pass | After recursive pass |
|---|---:|---:|
| Rounded primitives | 590 | 1,840 |
| Identified visible main formations | 9 | 9 |
| Hierarchy depth of daughters | 2 | 3 |
| Adaptive local surface-detail deficit | 0.63356 | 0.50019 |
| Actual six-direction density-surface deficit | 0.004441 | 0.000455 |
| Independent 128² RGB RMSE | 0.096892 | 0.098715 |

Seven of 71 subdivision candidates/batches' individual alternatives were retained as checkpoints. All six directions had exposed daughter surfaces; every primitive's axis ratio remained 1. The final 96² rendered RGB RMSE was 0.097973. The test took approximately 79 seconds in the Node worker-thread harness, not a mobile/browser speed measurement. The additional detail substantially reduced missing surface structure, but source color error increased modestly and the rear remains rougher than the foreground. Neither pixel-perfect source reconstruction nor exact unobserved geometry is claimed.

Run `node tools/adaptive_subdivision_regression.cjs index.html` for a controlled synthetic target containing known nested rounded forms. The regression verifies six-face owner atlases, pruning and rigid subtree movement, rejection of stretched primitives, no retained entirely buried new children, worker evaluation, exact density rebuilding, valid main-lobe ownership and volume, and rendering all six views. It passed with four accepted checkpoints, reducing the adaptive deficit from 0.61316 to 0.53125 and independent RGB RMSE from 0.04729 to 0.04686. The earlier form-first smoke regression also passed. The new interactive browser/GPU workflow has not been independently retested here.

## Exports

| File | Use |
|---|---|
| `volume/cloud.vdb` | OpenVDB with grids `density`, `sun_transmittance` and `sky_visibility`. For Unreal 5, Unity HDRP, Houdini, Blender and EmberGen. |
| `textures/cloud_density_atlas.png` | Z-slice atlas for an Unreal volume texture, Godot Texture3D or Unity Texture3D. |
| `textures/cloud_lighting_atlas_rgba.png` | Same tiling. R = sun transmittance, G = sky visibility, B = ground visibility, A = density. |
| `volume/cloud_density_r8.dds` | 3D texture (DXGI R8_UNORM). |
| `volume/*_u8.raw` | Raw voxels. |
| `mesh/cloud.glb`, `mesh/cloud.obj` | Iso-surface with normals and baked physical vertex colours. |
| `impostor/cloud_impostor_sheet.png` + `.json` | 8 azimuths × 4 elevations, straight alpha. |
| `cloud_params.json` | Sun direction, measured light colours, phase function, extinction and scale. |

Axes are right-handed: +X right, +Y up, +Z toward the original camera.

![The exported VDB rendered in Blender Cycles](docs/images/vdb-in-blender.png)

## Tools

- `tools/browser_fit_and_export.py`: headless Chrome (Playwright) run of a full fit and export.
  `python3 tools/browser_fit_and_export.py index.html photo.png 96 pack.zip`
- `tools/check_exports_blender.py`: loads the VDB grids, GLB and OBJ in Blender (`bpy`) and reports what it finds.
  `python3 tools/check_exports_blender.py -- path/to/image-2-3d-cloud/`

## Known limits

- The front is not yet pixel-exact. Finer refinement passes keep improving it, but cost time.
- The sky behind a cloud is modelled as a smooth field. Contrails and cloud shadows in the sky are not modelled yet.
- In wide sky photos, small clouds get few voxels.
