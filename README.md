# Image 2 3D Cloud

Turn a single photo of a cloud into a physically lit 3D cloud you can orbit and export to a game engine. Everything runs locally in the browser (CPU + WebAssembly); there is no server, GPU or network requirement.

![Four photos, six views each](docs/images/four-clouds-six-views.png)

## Use it

Open `index.html` in a recent Chrome, Edge or Firefox, then:

1. **Load a photo.** Drop in any cloud image: a transparent cutout, a cloud on white, or a cloud in open sky. The whole frame is used; nothing is cropped.
2. **Fit the cloud.** About 3 minutes at *Balanced* detail.
3. **Look around it.** Drag to orbit, or use the Front/Back/Top/Left/Right/Bottom buttons.
4. **Export for games.** One zip with every format below, plus a README describing how to import each piece.

![Interface](docs/images/interface.png)

## How it works

The fit judges every candidate against the **whole photo** with a physical forward model:

- **Geometry:** rounded, overlapping billows in 3D, refined coarse-to-fine (96³ → 144³ → 192³) with bounded caps and cavities. Detail statistics accepted on the visible face (turret size, density per area, bump/hollow ratio, micro-texture amplitude and scale) are reproduced on the hidden sides and top. Downward-facing bases are left alone.
- **Light transport:**
  - View rays see the full droplet extinction, so edges are sharp from every angle.
  - Sunlight is attenuated by the path-integrated optical depth toward the sun, with multiple scattering approximated by octaves of a Henyey-Greenstein phase function (g = 0.85).
  - Skylight arrives from the whole dome, attenuated toward the zenith and the horizon.
  - Ground bounce lights the base, and aerial perspective adds airlight in front of the cloud.
- **Colour:** the photo is ground truth. The atmospheric model (Rayleigh and aerosol transmittance along the sun's air mass) gives a prior, and the sun, sky, ground and airlight colours are measured from the image.
- **Background:** the photo's background (sky or backdrop) is fitted as a smooth radiance field behind the cloud. Transparent images have nothing behind them.

The front view is fitted to the photo. The hidden sides are a physically plausible reconstruction, not a measurement.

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
