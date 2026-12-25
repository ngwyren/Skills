# Light, materials and soft things

What worked and what did not, so you do not have to find out again.

- [Light](#light)
- [Colour](#colour)
- [Textures](#textures)
- [Cloth, cushions, fur](#cloth-cushions-fur)
- [Clothes](#clothes)
- [Blender notes](#blender-notes)

## Light

**Find the real sources, then add nothing else.** An invented fill light fixes one frame and breaks the next. If the shadows look wrong, a source is in the wrong place or missing.

**LED strips and tubes** need `strip_light()`. A plain glowing tube next to a wall burns a wide white band onto it, because half its light goes straight backwards. A real strip sits on a backing and hardly lights what is behind it.

**Daylight:** find an object and the tip of its shadow, and `measure.sun()` gives the direction. Then `daylight(elevation, azimuth)`. Soft shadow edges mean haze or cloud: raise `size_deg`.

**Lamps in shot glow** because of the phone's lens, not the room. `fit_look.py` measures that and `add_haze()` reproduces it. Do not imitate it with a brighter lamp. Haze from a lamp just outside the frame is not modelled, so a pale wash near an edge in the video can stay missing.

**Screens and keyboards** are small emitters: image textures with `emit='tex'` at strength 1 to 3.

## Colour

Use the Standard view transform. It is closest to what a phone saves, and clips highlights in a similar way.

Work in this order, rendering between steps:

1. Exposure, from `fit_look.py`.
2. Light colour, from the ceiling or something white. Phones correct white balance, so a lamp you know is warm can be nearly neutral in the footage. Match the footage.
3. Big surfaces, with `compare.py colour`. Walls light each other, so apply about two thirds of the suggested change and measure again.
4. Small objects.

Take patches from matt, evenly lit areas. Near a lamp you are measuring haze.

## Textures

Drawing a clean texture that resembles the original usually beats projecting video frames, which bakes in blur, shadow and compression. `flatten.py --surface wall --colour` gives a straight-on reference to draw from. Projecting directly is fine for something flat, evenly lit and filmed close up.

Match the size of a pattern before its detail. A curtain with the right spacing and a simpler motif reads as right; the reverse does not.

## Cloth, cushions, fur

| want | use | avoid |
|---|---|---|
| towel, blanket, dropped clothes | `drape()`: flat cloth over two to four small hidden lumps | mounds made from noise (reads as rock), starting very crumpled (reads as coral), heavy smoothing afterwards (reads as toffee) |
| anything hanging: clothes on a hook, hanger or line, a towel on a rail | `hang()`: pinned where it is held, the rest falls | a flat or hand-shaped mesh; `drape()`, which moves the piece sideways after the drop |
| cushion, pillow | `inflate()` with pressure about 1.2 | pressure above 3, which pulls the corners into points |
| curtain | `curtain()` with the real number of folds | evenly repeated waves |
| fleece, bath mat, plush | `fur()` with 4 to 12 mm strands | long strands, unless it is a long-haired rug |
| soft bags | rounded lump, flattened at the base | cushions, which keep their horned corners |

Simulated cloth slides as it lands. `drape()` moves each piece back to the position you measured.

## Clothes

Clothes lying about or hanging up are always simulated. For each piece:

1. **Look** at it in the sharpest frame. What holds it up, what does it lie on, how far down does it reach, and which way do the big folds run?
2. **Measure** the held spots (hook, pegs, ends of the hanger or rail) or, on the floor, the middle and the extent. Mark or triangulate them like anything else.
3. **Cut** the flat garment with `outline`, corners as (u, v) from 0 to 1 with v = 1 at the top. A plain rectangle reads as a towel.
4. **Simulate** with the real objects it touches in `solids`. They must be meshes, and `tube()` makes a curve.
5. **Compare** a render with the frame, change one thing and run it again.

```python
SHIRT = [(.3, 0), (.7, 0), (.7, .62), (.9, .5), (1, .68), (.72, 1), (.58, 1), (.5, .95), (.42, 1), (.28, 1), (0, .68), (.1, .5), (.3, .62)]
TROUSERS = [(0, 0), (.4, 0), (.5, .65), (.6, 0), (1, 0), (.92, 1), (.08, 1)]
front = (0, -1, 0)                                  # horizontal, the way the front faces
hang([
    dict(name='shirt', size=(.85, .72), mat=red, normal=front, outline=SHIRT, pins=[((.5, .94), hook)]),
    dict(name='jeans', size=(.5, 1.0), mat=denim, normal=front, outline=TROUSERS, bend=1.5, pins=[((.1, .98), peg_1), ((.9, .98), peg_2)]),
    dict(name='towel', size=(.5, .9), mat=blue, normal=front, rail=(end_a, end_b, .42, .016)),
], solids=[wall])
drape([dict(name='dropped shirt', size=(.85, .72), at=(x, y), z=.14, rot=.4, mat=green, outline=SHIRT, squeeze=.92, bend=2)],
      lumps=[(x - .12, y, .03, .14, .1, .07), (x + .12, y + .1, .02, .1, .12, .05)], solids=[floor])
```

- **Hook:** one pin at the collar or loop. **Line:** one pin per peg; pegs closer together than the cloth is wide make it sag. **Hanger:** three pins along each shoulder, following the slope of the hanger.
- **Rail or chair back:** `rail` takes both ends, the height of the fold on the cloth, and the bar's radius.
- **On a bed, chair seat or floor:** `drape()`, with that furniture in `solids`.

| it looks | change |
|---|---|
| too stiff, too few folds | lower `bend`; for a hanging piece, move the pins closer together |
| crinkled like paper | raise `bend` (2 for a shirt, up to 5 for heavy cloth), lower `ripple` |
| smaller than in the footage | `squeeze` .92 to .95. In a test the default .82 shrank a dropped shirt to about half its width |
| still swinging | more `steps`. At 100, trousers on a line were up to 7 cm from where they were at 160 |
| through the wall | add the wall to `solids`, and check that the held spots are in front of it |

A garment here is one layer of cloth, which is enough at room distance. The exact folds will not match the footage, because they depend on how the cloth fell. Match the outline, the length, the held spots and the direction of the main folds. Tag it `estimated`, and give the held spots as the basis if you measured them.

Tried on Blender 5.3 on a made-up scene: a towel on a rail, shirts on a hook and a hanger, trousers on a line, and a shirt and trousers dropped on the floor. It has not been compared with real footage yet.

## Blender notes

- Everything here was tested on Blender 5.3 only. `add_haze()` relies on `scene.compositing_node_group`, which Blender 4 does not have.
- Cycles with denoising at 96 to 128 samples is enough to compare. Render comparisons at half size and only the final set at full size.
- Compositor blur is set in pixels, so `render_views.py` rescales the haze for each render size. If you render some other way, call `scale_haze(height)`.
- Fur shows only a few percent of its strands in the viewport, to keep Blender responsive.
- Cloth simulation steps the timeline. Run it before adding camera keyframes.
- Blender's bundled Python has numpy but not scipy, which is why fitting runs outside Blender.
