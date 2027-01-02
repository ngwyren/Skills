---
name: motion-reel-styles
description: Motion style packs for showreels, recaps, launches, brand videos and kinetic type, measured from real work - Wrapped (dark data, dither), ElevenLabs (minimal, morphing shapes), Island (premium green and cream, 3D cards), Hectre (one real object carries the film), Type & Stroke (moving words, drawn lines, after Buff Motion and OVO) - plus a CRT finish and ready After Effects scripts (a type film, a kit of 46 scenes - text moves, carousels, clicks, transitions, lists, chrome, dither, match cut, search box, end card). Use whenever someone names one of these looks ("style Island", "kiểu Buff Motion", "hiệu ứng CRT"), wants type, lines or a picture carousel animated ("chữ chạy", "nét vẽ", "băng chuyền ảnh"), an After Effects template, or a motion graphics video, reel, promo, product film or title that feels premium, even if they only say "làm video motion đẹp". Also use when the user sends a video, reel, studio link or template pack to learn from ("học", "phân tích clip") or to turn into a skill or template.
---

# Motion reel styles

Five looks, one finish, one shared way of cutting. This skill decides how the video moves, its pace, colours and scene order. Build it with whichever tool skill fits: `hyperframes`, `remotion-best-practices`, the `gsap-*` skills, or After Effects with `motion-curves`.

## 1. Pick one pack

| The video is | Pack | Read |
|---|---|---|
| A recap or portfolio of many projects, bold character, tech or sport | **Wrapped** | `references/wrapped-data-dither.md` |
| A launch, a vertical ad, one product that must be understood at once | **ElevenLabs** | `references/elevenlabs-minimal-morph.md` |
| Under 30 seconds, premium brand, many kinds of work | **Island** | `references/island-soft-brand.md` |
| A product or app that is about one real thing (a fruit, a shoe, a parcel) and turns it into an answer or a number | **Hectre** | `references/hectre-hero-object.md` |
| Words are the picture: a manifesto, hiring post, slogan, studio reel; or lines that draw themselves | **Type & Stroke** | `references/type-and-stroke.md`, template `assets/templates/kinetic-type.jsx` |

**Single scenes, ready made:** `assets/templates/ae-kit.jsx` builds 46 scenes in After Effects from words and pictures: text moves, carousels, tiles with a pointer, changes from one subject to the next, a counter, a feature list, windows in depth, coins, posters, chrome, dither, silk, glass, match cut, search box, an end card for logo and name. Read `references/ae-kit.md` to choose one, to run it, or for the numbers of a move in another tool. Give a scene the colours of the chosen pack.

A dark scene with numbers or interface that looks flat can also get the **CRT finish**: `references/crt-finish.md`. It is a layer of effects on top of a pack, not a pack.

Say in one line which pack you chose and why. Read only that file, and keep to it: each pack gets its identity from a narrow palette and a few repeated moves, so mixing two packs loses both. The exception is **Type & Stroke**: its tables of type and stroke moves may be used inside any pack, one or two moves at a time, in that pack's colours.

Use the person's own brand colours and font when they have them. The pack then supplies the roles (background, text, one accent), the pace and the moves.

**A new clip to learn?** Follow `references/learn-a-clip.md`: study it with `scripts/clip_probe.js`, distil it, and package it as a pack, a finish or a template. It also says how to read a template project (.aep). The packs here grew that way.

## 2. The rules the packs share

These matter more than any single effect. They are what makes the reference reels feel like one continuous move.

1. **Cut at top speed.** The old scene speeds up, the cut lands at its fastest frame, the new scene enters fast and settles. The eye follows the movement across the cut and does not notice the picture changed. A cut made after everything has stopped feels like a slideshow.
2. **Keep the direction across the cut.** If the old scene leaves to the left or pushes in, the new one continues to the left or keeps pushing in.
3. **Arrive fast, settle long.** Most of the distance is covered in the first 0.1-0.2 s, then 0.3-0.5 s of slow settling.
4. **Holds are almost never frozen.** While something is being read, drift it or the camera by 1-3% over the hold, linear.
5. **Carry one object into the next scene.** A line, a dot, a picture frame or a pill becomes part of what follows. Plan this per chapter before building.
6. **One becomes many.** Show one item, then multiply it into a grid or cloud of dozens. This says "a lot" without any text.
7. **Type arrives in pieces,** by letter or by word, about 0.1 s apart.
8. **Few colours in the design, one accent.** The work being shown brings the rest.
9. **Rest after a rush.** Follow a fast run with a nearly empty frame: one line of text or the logo.

10. **The first frame after a cut already shows the new picture.** If it opens from black, from far away or from full dither, the beat lands on an empty frame and the cut reads as a gap. Start about half way: half the height, 40% of the cells, a few big things close to the camera.

### Curves

| Move | cubic-bezier | Length |
|---|---|---|
| Enter after a cut | `0.16, 1, 0.3, 1` | 0.5-0.6 s |
| Leave, speeding up into the cut | `0.7, 0, 0.84, 0` | 0.25-0.35 s |
| Whip between two pictures | `0.9, 0, 0.1, 1` with motion blur | 0.4 s per stop |
| Move inside a scene | `0.65, 0, 0.35, 1` | 0.5-0.8 s |
| Drift during a hold | linear | the whole hold |
| Opacity, colour | `0.33, 0, 0.67, 1` | 0.2-0.3 s |

Use at most three of these in one video, not counting drift and opacity.

**Matching speed at the cut.** The leave and enter curves above have the same slope where they meet, so the speeds match when `distance / length` is equal on both sides. Leaving by 300 px in 0.3 s, enter over 550 px in 0.55 s. If the cut jolts, this ratio is the first thing to check.

### Beat

With music, put the **moment the picture changes most** on the beat, not the start of the move:

- A hard cut goes on the frame that carries the beat.
- A whip is **centred** on the beat, because its top speed is in the middle. A 0.4 s whip starts 0.2 s before the beat, which is often in the scene before.
- A scene that speeds up into a cut ends on the beat.
- Things that pop up afterwards (copies, words, placeholder blocks) are hits too. Put the first of them on a beat or half beat.

Work out every frame from the beat number (`floor(n * 60 / BPM * fps)`), never by adding a rounded length, which drifts. `scripts/beats.py 160 --fps 30` prints the list. `scripts/beat_markers.jsx` puts the same grid on an After Effects composition as markers.

Round down. A picture up to a frame before its sound goes unnoticed; viewers catch sound that comes early at about 45 ms and sound that comes late only at about 125 ms (ITU-R BT.1359).

Use the sound's level for the rests: the two longer reference reels start 7-9 dB quieter and get loud when the first big chapter opens, and both go quiet for a few seconds before their biggest moment.

Without music, or under a voice, there is no grid. Then give the few strongest changes a sound of their own and leave the others silent.

## 3. Work in this order

1. List the material there is: number of pictures, clips, lines of text, logo. Ask for what is missing only if the video cannot be made without it.
2. Write the scene list with a start time, length, the one thing to read, and the object carried into the next scene. Take the order from the pack.
3. Set the pace from the pack. If there is music, lay the scenes on its bars (see Beat above); the pack's interval is a starting point, not a rule.
4. Build, then render stills around every cut: 3 frames before, the cut, 3 frames after.
5. Check the list below on those stills and at full speed.

## 4. Check before delivering

- Every cut lands while the picture is moving fast.
- The first frame after each cut is not empty or nearly black.
- With music: the frame with the biggest change is within one frame of its beat. Measure it on the rendered file (difference between neighbouring frames), not in the editor.
- No stretch has zero change between frames. That is a scene whose drawing code failed, and a render still reports success.
- Each chapter hands at least one object to the next.
- Text that must be read holds for 1 s or more, longer for full sentences. In the vertical format it is readable on a phone.
- Every fast run is followed by a rest.
- Vietnamese text shows all its marks: test the font with "Hồ Con Rùa, Phố Đi Bộ, Tết Bính Ngọ".
- No logo, picture, person or sentence from the reference reels appears. Only the way of moving is borrowed.

## How sure this is

Measured on 2027-01-01 from the public posts by sampling frames in the browser: every 0.25 s (Wrapped, ElevenLabs) and 0.125 s (Island), with key transitions at 25-30 samples per second. "Picture change" intervals count strong changes of the image, so they are close to the cut rate but not an exact cut list. Colours come from compressed video and may be slightly off. The curves were chosen to fit the measured speed, they are not the authors' own numbers. 

Sound was measured on 2027-01-02 by recording each post as it played in the browser. The clock was checked with a flash-and-beep clip and its constant 20 ms error removed. Tempo and the match between cuts and beats are computed, and compared with the same cuts shifted at random. Nobody listened, so what instruments or voices are used is not known. Levels are relative to each other, not broadcast loudness.

The Beat rules and rule 10 were also tried on a 15-second piece in the Wrapped pack at 160 BPM. Island was built as a 28-second showreel in After Effects on 2027-01-02. ElevenLabs and Hectre have not been built yet, and the CRT finish has only been read from its tutorial.

Type & Stroke was added on 2027-01-02 and built as a 24-second film in After Effects; its stroke numbers come from the keyframes in the studio's own site files.

The After Effects kit was added on 2027-01-02 and extended on 2027-01-03 from ten bought templates. Its method and most of its numbers were read from their keyframes, then set again for these scenes; what was tested is at the end of `references/ae-kit.md`.

Hectre and the CRT finish were studied on 2027-01-02 the same way: the whole film every 0.25 s, its transitions every 0.04-0.1 s, settings read from enlarged frames. The first four packs agree on rules 1 to 9 except that Hectre's text beats are shorter.
