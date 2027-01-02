# The After Effects kit: 46 scenes that build themselves

`assets/templates/ae-kit.jsx` is one script with five families of scenes: **text**, **carousel**, **cards**, **looks** and **stage**. Each scene is its own composition, made from your words, pictures and colours, and a film called PHIM MẪU plays them one after the other (153 s at 1920 x 1080).

Use it for a scene inside any pack, for a quick animatic in After Effects, or to look up how a move is made: every number below is also in the script.

Learned on 2027-01-02 and 03 from ten After Effects templates the user had bought, by reading their keyframes, effects and expressions. The kit is written from scratch. Nothing of the templates is in this skill: no project, picture, font, text, logo or expression. They are licensed items, so never copy a part of one into the repository. Which original scene became what is in the table near the end.

## Run it

1. Put `ae-kit.jsx` in a folder of its own. Beside it, a folder `img` with 8 to 15 pictures called `1.jpg`, `2.jpg` and so on, or write their names into `CFG.pictures`. Without pictures, numbered coloured cards stand in.
2. Change only the block `CFG`: words, colours, fonts, pictures, size, frame rate. `SHOW` holds the seconds of each scene.
3. File > Scripts > Run Script File. It adds one folder, "AE kit", to the open project. It saves and closes nothing. About 30 s for everything; the match cut takes most of it.
4. Run it again after a change. The folder from the last run is replaced, **with everything you changed inside it**, so move a composition you want to keep out of that folder first.

- **Only some scenes:** `build: ['accordion', 'chrome']`.
- **A move on your own text:** select text layers, set `apply` to `spring`, `single`, `front`, `lift`, `centre`, `blurin`, `up`, `down`, `left`, `right`, `drift` or `weight`, run. It starts at the playhead and is one undo step.
- **Vertical:** `size: [1080, 1920]`. The scenes rearrange themselves.
- **Choose by need:** a number or a claim: `count`. A list of features: `list`. Many screens or pages: `fly`. Prices, currencies, payments: `coins`. Many pictures in one shot: `path`, `ring`, `wall`. An idea without a picture: `orb`. One strong word: `ghost`, `chrome`, `rush`. An opening with character: `poster`, `match`. A change of subject: `swipe`, `ripple`, `reveal`. One word against another: `swap`. A few pictures shown large: `deck`, `panels`. The last shot with logo and name: `brand` (put the logo in `img` and its name in `CFG.logo`; without one a star stands in).
- **Fonts** are those of a Mac and carry all Vietnamese letters. Before changing one, check it: Arial Black, Menlo, Impact, Avenir Next and Palatino lack some, and After Effects then fills in single letters from another font.

## Text

| Scene | What happens | Numbers |
|---|---|---|
| `spring` | words jump up into place | from 180 px below, 90% size, blur 30; damped swing of 1.5 a second, decay 7; 0.07 s from word to word |
| `front` | words come from the right; a hot colour runs through the line just behind them | 230 px, 0.75 s a word, 0.11 s apart; each word turns from the hot colour to ink |
| `lift` | words slide in, two of them rise and stay above the line | 307 px, 0.7 s a word, 0.1 s apart; the two rise 100 px and grow to 108% |
| `rush` | one word at a time slams down from double size with a trail, and leaves while it is landing | 230% to 100%, hard curve; echo of 9, 0.02 s apart |
| `giant` | a word five times too large crosses, then the whole sentence, then the camera falls back | blur 80 to 0 in 0.5 s; each step is cut while it moves |
| `single` | one big word after another, letter by letter, eaten by a soft edge above and below | 0.75 s a word, 0.045 s from letter to letter, from 240 px below |
| `centre` | two lines open from the middle and close again | the delay grows by 0.035 s a letter away from the middle |
| `typed` | typed by a hand; the newest letters are hot; the camera draws back | gaps of 0.05 to 0.13 s, never equal; 190% to 100% |
| `gradient` | two lines out of a blur, one gradient of four colours over both | 0.03 s a letter |
| `sides` | each line comes in from one side and leaves on the opposite one | from 200 px above or below, 280 px left or right; the next line starts 0.4 s after the old one begins to go |
| `weight` | thin letters turn bold one after another, and back before they go | 0.055 s apart, 0.55 s each on `.5, 0, .2, 1` |
| `swap` | one zoom runs through two words of the same width | 100 to 38% in 0.64 s on `.8, 0, .2, 1`, the word changes exactly in the middle, where it is fastest; blur 70 on both sides of the change |
| `unfold` | one word stands alone, moves to the front of its sentence, the rest opens out of it | 0.85 s on `.85, 0, .15, 1`; the new letters come out of the word, 170 px, 0.028 s apart |

**The springs are selectors, not keyframes.** One expression gives each letter, word or line an amount from 100 (away) to 0 (in place); position, size, blur and opacity all hang on it. A new sentence needs no new keys.

**Weight without a variable font.** The templates move the weight axis of a variable font. The kit grows a stroke in the colour of the letter instead (4.6% of the type size, with 3% more tracking so that letters do not touch), so it works with any font. Start from a light cut.

## Carousels

| Scene | What happens | Numbers |
|---|---|---|
| `accordion` | the wide card in the middle hands its width to the next | 17% and 43% of the width, gap 16 px, a step each 1.25 s |
| `fan` | a hand of cards, the top one is thrown away | 9 degrees and 44 px between cards; the thrown one turns to 76 degrees |
| `columns` | three columns step in opposite directions | 0.07 s apart |
| `strips` | a picture opens from a line in the middle, over the last one; the row behind steps sideways | 1.4 s each |
| `wheel` | cards on a wheel far larger than the frame, the top one a little larger | radius 83% of the longer side, 20 degrees a step, 122% |
| `ring` | pictures in a circle in 3D round the title | 240 degrees in 1.5 s, then 24 more in the rest |
| `panels` | pictures as high as the frame stand side by side behind one large title | 47.5% of the width each, gap 6 px; a step is four fifths of its beat, on `.79, 0, .2, 1`; pictures darkened so the title reads |
| `wall` | out of one slide to a wall of nine that all go on running, into another | 100 to 33% in 2 s on `1, 0, 0, 1` |

What makes them look expensive:

- **One hard curve for every step:** `.86, 0, .18, 1`. Hold, go, hold.
- **The group drifts while the cards step.** A null above them moves 140 px, or turns 10 to 14 degrees, at constant speed over the whole scene. So the holds are never still.
- **Little furniture, always the same:** a number top left, a name top right, a star that turns 39 degrees a second, one very large title. It ties seven different movements into one film.
- **The wall is made of the real scenes,** not of pictures of them.

## Cards

A pale sky, rounded tiles in a few loud colours, and a pointer that really does things.

| Scene | What happens |
|---|---|
| `gap` | two words part, four pictures are thrown into the gap, everything falls into one orange dot |
| `orbit` | the dot bursts into a ring of cards round a text that is selected like in a design program; a ring of light runs over a field of dots |
| `bento` | loose tiles, one click, a tidy grid, one pile, one icon |
| `toggle` | a switch stands in the middle of a sentence; click, and the camera dives into it |
| `resize` | the pointer pulls a corner, the frame opens, its size is counted on a label |

- **Cause before effect.** The pointer arrives on a bent path, presses (100 to 76%, back past 104%), and only then does anything change, one to two frames later.
- **Arrive turned.** Tiles come in turned by 13 degrees and straighten as they land. Each tile starts 0.035 s after the one before.
- **A switch has weight:** it pops past its size, the knob travels in 0.34 s, shrinks under the press and comes back at 106%.
- **Every scene ends as one thing** (a dot, an icon, one colour), and the next one starts from it.
- **Dive into a colour:** the camera zooms into a flat area at rising speed until it fills the screen. That is the cut.

## Looks

| Scene | How it is built |
|---|---|
| `chrome`, `metal: 'bands'` | The same metal with a band of colour glowing in from the top and the bottom edge, a cross of light over the letters (two directional blurs, added, fading to 26%), corner marks that move out and two gauges at the sides |
| `chrome` | The reflection is a moving field of blurred light and dark bands (fractal noise, turning). CC Blobbylize bends it, with the text as the bump (softness 14, cut away 12), the text is also the matte. Then Tritone for the metal, Sharpen, and the same text blurred by 130 px behind it, added |
| `dither` | The picture in grey, averaged into squares of 5 px (Mosaic), a 4 x 4 tile of sixteen thresholds repeated over it at **50% opacity, blend mode Normal**, Threshold at 0.5. All of it at full size: a small picture enlarged at draft quality looks the same in the preview, but the render queue smooths it |
| `silk` | Four solids in screen mode. Each has a mask with one sharp edge and a second, very soft one that lets it fall off; both move slowly. Glow, and 5% noise against banding. `folds` picks one of 13 colour sets (sea, ember, rose, flame, neon, night, citrus, coral, dawn, forest, mint, pop, ice), `from` the side the light comes from |
| `glass` | A dark pane with two strokes running round its edge, blue and orange, each 36% long and tapered; the same strokes wide and blurred behind the pane. In 3D, from lying down to standing |
| `match` | One word keeps its place and width while the page under it changes every five frames: font, paper, tilt. Blur and shade at the edges, grain, a slow push of 7% |
| `search` | A search box seen from the side. Typing with uneven gaps; the list answers each letter, and what was typed turns dark in every line. `view` picks where it is seen from: `side`, `steep`, `left`, `low`, `above`, `close`, `front`, `wide`. `complete: true` shows the whole guess in the box at once; the part not typed yet is white on blue and shrinks with every letter |

Dither in Linear Light looks right in a tutorial and loses the middle greys: the values are cut off at black and white before the threshold sees them.

## Stage

Depth, numbers and lists: what a product film needs between its titles.

| Scene | What happens | Numbers |
|---|---|---|
| `path` | pictures run along a line that lies like a ring in space; large in front, small behind | 15 cards, 30% to 125% of their size; a quarter turn in 1.7 s on `.8, 0, .28, 1`, then a slow drift. The line is the shape "Đường chạy": redraw it and the cards follow |
| `fly` | windows hang at different depths, the camera stops at one, then at another, then new windows pile up and one stays | 0.75 s from stop to stop on `.85, 0, .12, 1`; a new window every 0.135 s; each one further back is 5.5% smaller and 58 px higher; the camera focuses on each stop |
| `count` | a line comes in while its number runs up, a pill opens round it and sends out three rings | 1 to 10 in 0.9 s, eased at both ends; rings 0.13 s apart, each fainter and wider than the one before |
| `list` | one line is large and coloured, its neighbours small and pale; the eye goes through the last one | neighbours at 40% size and 26% opacity, the next ones at 30% and gone by the third; a step each 0.67 s |
| `orb` | a ball of moving colours in the middle, words fly past in front, and it opens into the next scene | seven coloured discs under a blur of 11% of the ball and a lens; a soft white rim inside, one highlight; 100 to 620% in 0.5 s |
| `ghost` | a word in hot colours, pale copies of it in rows above and below that run the other way, all behind one lens | rows drift 520 px in 1.3 s, every second one the other way; lens at 92 degrees; the word swaps while everything moves |
| `coins` | coins lie in a pile, the pile unwinds into a ring that keeps turning round the words | ten coins, 36 degrees apart, unwound in 1.4 s on `.7, 0, .3, 1`, then 46 degrees a second. A coin is 16 flat discs 2.6 px apart, so no 3D renderer is needed |
| `poster` | thin lines, tight type, a picture in dots, and a liquid colour that lies over all of it in multiply, then fills the frame. `layout`: `grid`, `band` (one enormous line under a strip of dots), `split` (words left, picture right), `number` (a huge liquid figure behind the words), `row` (one line over a row of circles), `page` (a paragraph beside four tiles) | letters 0.026 s apart on `.9, 0, .1, 1`; liquid: 13 discs, blur 62, matte choked back to a sharp edge |
| `swipe` | the frame turns away, one colour takes over, the mark rolls aside and brings a picture in | frame: 52 degrees and down to 55%, starting 0.55 s before the colour; the colour covers all in 0.44 s; mark and picture share one second on `.9, 0, .1, 1` |
| `tunnel` | thin rings fall in from behind the eye and stop round the words, over a net bent by a lens; everything runs into one dot | rings from 1400 to 100% on `.08, .75, .2, 1`, 0.07 s apart, turning 20 and -16 degrees a second; the centre of the lens travels sideways |
| `deck` | cards one behind the other; the front one passes the eye, the next takes its place | 330 px apart in depth, 8.8% of the height up; darker the further back; the whole stack tips from 26 to 5 degrees |
| `ripple` | one press on a button; a wave bends what it passes and the new colour comes behind it | the button falls to 88%, then to 0 in 0.26 s; the wave is a blurred ring used as the bump of CC Glass, across the frame in 0.95 s |
| `reveal` | a picture opens inside a ball of glass, fills the frame, then melts into the next, its bright or dark parts first | CC Lens size 0 to 46 in 0.55 s, 49 to 500 in 0.65 s; Gradient Wipe of the picture by itself, 1.25 s, softness 0.28 |
| `brand` | four balls of light circle the mark, spiral into it, it flashes and moves over for the name | orbits at 17, 27, 37 and 47% of the shorter side; 190 degrees in 1.45 s, then 530 more in 0.6 s while the circles close; name 0.03 s a letter from behind the mark |

- **One slider moves many layers.** In `list` and `path` a null carries one number, "which line" or "how far round". Size, place, colour, blur and opacity of every layer follow from its distance to that number. Two keys change the whole scene, and it goes on working with more lines.
- **The number is part of the sentence,** and it runs while the sentence is still arriving. By the time it can be read it has stopped.
- **The pill measures the text,** so it fits any sentence. Rings are the same pill, offset outward.
- **Depth needs three things at once:** different distances, a focus that follows the stop, and motion blur on the way. Take one away and it looks like a slide.
- **Something round leads into the next scene:** the ball, the liquid and the last line all grow until they fill the frame, at rising speed.

## Where each original scene went

All ten packs, scene by scene. "Left out" is said where something was not taken.

| Pack | Original scenes | In the kit |
|---|---|---|
| Text Animation, full film | its 14 text scenes | `giant`, `front`, `lift`, `spring`, `single` (the four big words), `centre`, `gradient`, `blurin`, `typed` (the address at the end). Left out: the pale gradient page behind them, which is one solid with soft edges |
| Text Animation, 21 presets | highlight reveal left and right | `front` |
| | drift in, drift out fast and slow | `weight`, and `drift` by `apply` |
| | slide in down, up, right; right in and drift out | `sides`, and `up`, `down`, `left`, `right`, `drift` by `apply` |
| | highlight up | `lift`, `front` |
| | typewriter sentence | `typed` |
| | word to word 1 to 5 | `swap`, `rush`, `ghost` |
| | word to sentence 1 to 3 | `unfold` |
| Carousel | 01, 03, 09 pictures on a line | `path` |
| | 02, 04, 05, 07 | `columns`, `accordion`, `fan`, `strips` |
| | 06 | `wheel` |
| | 08 | `panels` |
| | 10, and the film itself | `ring`, `wall` |
| Brand studio opener | scene 1: words, then a gap full of pictures | `rush`, `giant`, `gap` |
| | scene 2: turned frame, colour, mark, picture; field of dots | `swipe`, `orbit`, `ripple` |
| | scene 3: tiles, stack, switch, frame on handles | `bento`, `toggle`, `resize`, `deck` |
| | scene 4: glass ball, melting pictures, logo and name | `reveal`, `brand` |
| Software promo | 1, 5, 7, 11 sentences | `spring`, `ghost`, `sides`, `swap` |
| | 2 search box with a pointer | `search`, `ripple` |
| | 3 logo with orbits | `brand` |
| | tilted page that types itself | `glass` |
| | number, list, currencies, ball, windows in depth, steps | `count`, `list`, `coins`, `orb`, `fly`, `deck` |
| | circles on a net | `tunnel` |
| Bitmap | 001, 002, 004, 007, 008 | `poster` with `band`, `split`, `number`, `row`, `page` |
| | 003, 005, 006 | `poster` with `grid`; the picture alone is `dither` |
| Chrome | 001 to 005 | `chrome`, `clean` or `bands`. They differ in colour, marks and word, not in method |
| Gradients | 16 backgrounds | `silk`: 13 colour sets, four sides. The sets are our own; the packs' shapes are films and were not copied |
| Match cut | 5 titles in two formats | `match`. Left out: brush strokes and film grain from files; the grain here is an effect |
| Search screen | 8 cameras | `search`, 8 views. Left out: a split of the three colour channels by 2 px at 4K, which nobody can see at 1080 |

## Rules worth taking elsewhere

1. **Cut while it moves.** In the vertical opener the zoom reaches its top speed on the cut itself; in the text presets a slow drift runs on through it. Scenes that come to rest first are the exception.
2. **Blur is part of the move.** Words and letters arrive out of a blur of 17 to 120 px that is gone before they stop. Motion blur on layers comes on top of it.
3. **Two speeds at once:** a hard step and a slow constant drift, on different layers.
4. **Everything hangs on a few nulls.** One for the drift, one for the push. Changing the camera never touches the cards.
5. **Light and dark scenes take turns.** The software promo does this all the way through.

## When you change the script

- ExtendScript reads `a ? b : c ? d : e` from the left and gives the wrong answer without an error. Put the second choice in brackets.
- Gaussian Blur made by a script repeats the edge pixels, which cuts glows off in a straight line. Turn that off for glows, on for full-frame layers.
- Put a time that goes into an expression in brackets: `time-(-0.3)`. Without them a negative start becomes `time--0.3`, which is an error.
- A script that stops early must not call `endSuppressDialogs` if it never called `beginSuppressDialogs`. The next notice then appears on screen and holds everything up.
- The Threshold effect takes 0 to 1 here, not 0 to 255.
- Draft quality on a layer does not survive the render queue: its usual setting, Best, overrides it. Build sharp pixels at full size.
- A shape layer starts in the middle of the composition. Paths written in the composition's coordinates need their layer at `[0, 0]`.
- A lens (Optics Compensation) pulls the edge of its layer inward, and a blur cuts shapes off at the edge. Build both in a composition 1.4 to 1.6 times the frame.
- Adding a property to a group kills older references into it. Fetch them again by name.
- Gradient Wipe takes completion and softness from 0 to 1 here, not 0 to 100.
- A text animator can only grow a stroke if the text already has one: switch the stroke on in the text itself with a width of 0.01. A text layer without a fill has no fill colour to read, and asking for it is an error.
- An `alert` in a script started from the shell waits for a click nobody makes, and every later command waits with it. Test such a script with `alert` replaced.
- `saveFrameToPng` returns before the file exists, and a loop of them may save one frame and stop. Send one script for each still and wait until its file is there: about half a second each, enough to check layout, colour and order. To judge the movement itself, render the scene through the queue at a third of the size (`setSettings({ Resolution: { x: 3, y: 3 } })`): 15 to 60 s for three scenes, and the movement can be judged too.

## Sources

Names of the ten templates, from their own files: Text Animation (one with full scenes, another of the same name with 21 presets), Elegant Carousel Slideshow Pack, Brand Studio Vertical Opener, Saas Product Promo, Bitmap Typography, Advanced Chrome Typography, Gradient Backgrounds, Text Match Cut, Search Screen Pro.

## What was tested

In After Effects 2027 on a Mac, on 2027-01-02 and 03.

- **All 46 scenes:** built twice in a row in 16:9 without pictures, every expression checked for errors.
- **All twelve moves of `apply`:** on existing text layers, `weight` also on text without a fill.
- **The first 27:** rendered as one film in 16:9, built in 9:16. **The eight after them** (`path` to `poster`): rendered small in both formats.
- **The last eleven** (`sides`, `weight`, `swap`, `unfold`, `panels`, `swipe`, `tunnel`, `deck`, `ripple`, `reveal`, `brand`) **and the new options:** checked on stills. In both formats, except `panels` and the three newest settings of `search` (`front`, `wide`, `complete`), seen in 16:9 only. Of the 13 colour sets six were looked at. Only the first four of the eleven have been seen moving, once, before their last changes. Before one of these goes into a finished film, render it small and watch it.

Not tested: other frame rates, Windows (its fonts differ), sentences much longer than the ones in `CFG`, `brand` with a real logo file.
