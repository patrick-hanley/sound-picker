---
name: "Who's That on My Bridge?"
description: "A living picture book: old paintings that move when they make their noise, carried through one night to sunrise."
colors:
  lamp: "#ffd77a"
  rust: "#8a2f16"
  night: "#2a2347"
  deep: "#1d1736"
  moon: "#e4ebf6"
  pale-lilac: "#d8d0ea"
  lilac: "#c3b9de"
  plank-cream: "#fff3d6"
  title-cream: "#fff6dc"
  ink: "#2a1f45"
  dusk-rose: "#b79bbd"
  sky: "#c9dfea"
typography:
  display:
    fontFamily: "Grenze Gotisch, serif"
    fontSize: "min(24vw, 17vh)"
    fontWeight: 800
    lineHeight: 0.8
    letterSpacing: "-0.02em"
  score:
    fontFamily: "Grenze Gotisch, serif"
    fontSize: "clamp(4.5rem, 15vw, 9rem)"
    fontWeight: 800
    lineHeight: 0.85
  headline:
    fontFamily: "Grenze Gotisch, serif"
    fontSize: "clamp(2.6rem, 7vw, 5rem)"
    fontWeight: 700
    lineHeight: 0.95
    letterSpacing: "-0.01em"
  title:
    fontFamily: "Grenze Gotisch, serif"
    fontSize: "clamp(1.9rem, 5.2vw, 3rem)"
    fontWeight: 600
    lineHeight: 1.05
  tile-label:
    fontFamily: "Grenze Gotisch, serif"
    fontSize: "clamp(1.4rem, 3vw, 2.1rem)"
    fontWeight: 700
    lineHeight: 1
  plank-label:
    fontFamily: "Grenze Gotisch, serif"
    fontSize: "1.7rem"
    fontWeight: 700
    lineHeight: 1
  story-line:
    fontFamily: "Grenze Gotisch, serif"
    fontSize: "1.45rem"
    fontWeight: 500
    lineHeight: 1.3
  body:
    fontFamily: "Grenze, serif"
    fontSize: "1.25rem"
    fontWeight: 400
    lineHeight: 1.45
  text-action:
    fontFamily: "Grenze, serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: 1.2
  aside:
    fontFamily: "Grenze, serif"
    fontSize: "1.1rem"
    fontWeight: 400
    lineHeight: 1.45
rounded:
  board: "2px 3px"
  plank: "3px 5px 4px 6px"
  eye: "50%"
spacing:
  board-gap: "3px"
  picture-seam: "4px"
  gutter: "clamp(1.25rem, 5vw, 5rem)"
components:
  plank:
    textColor: "{colors.plank-cream}"
    typography: "{typography.plank-label}"
    rounded: "{rounded.plank}"
    padding: "0.62em 1.15em 0.72em"
  text-action:
    textColor: "{colors.moon}"
    typography: "{typography.text-action}"
    padding: "0.7em 0.3em"
  text-action-hover:
    textColor: "{colors.lamp}"
  picture-tile:
    backgroundColor: "{colors.night}"
    textColor: "{colors.title-cream}"
    typography: "{typography.tile-label}"
  eye:
    rounded: "{rounded.eye}"
    size: "clamp(104px, 15vmin, 150px)"
  board:
    rounded: "{rounded.board}"
    height: "2.8rem"
  story-line:
    textColor: "{colors.ink}"
    typography: "{typography.story-line}"
    padding: "0.65rem 0"
  story-line-on:
    textColor: "{colors.rust}"
  toy-label:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.plank-cream}"
    rounded: "{rounded.plank}"
    padding: "0.35em 0.7em 0.45em"
  toy-label-on:
    backgroundColor: "{colors.rust}"
---

# Design System: Who's That on My Bridge?

Scope: the public game in `docs/`. The private picker at the repository root is a separate, older surface and does not follow this system.

## Overview

**Creative North Star: "The Living Picture Book"**

Old paintings fill the screen edge to edge, and sound moves the paint. The interface is made from things already in the picture: the controls are planks of the troll's own bark, the replay button is his eye, and progress is a bridge that keeps or loses its boards. Type is large, blackletter-flavoured and spoken in character.

The page is one night. It opens on a pale moonlit hill, falls to violet dusk when the troll wakes, stays dark through the game and the wall of pictures, then rises through dusk rose to a clear sky-blue morning where the toys are. Colour follows that clock: light words on dark grounds at night, violet ink on pale grounds at moonrise and morning.

The paintings come from many hands and centuries, in full colour and in black and white. The violet grounds, the thin seams and the two related typefaces hold them together; the pictures themselves are never recoloured into a matching set.

**Key Characteristics:**
- Full-bleed, unframed paintings, with words laid over a fade at the edge.
- One yellow light: the troll's eye, echoed sparingly in the interface.
- Controls cut from the painting's own bark, with slightly uneven corners.
- Movement driven by the measured loudness of the sound that is playing.
- Two related typefaces: a carved one for the troll and the tale, a plain one for explanation.

## Colors

A violet night with one lamp in it, ending in a pale blue morning.

### Primary
- **Lamp Yellow** (lamp): the light of the troll's eye. In the interface it marks the final score, the board being played (at 42% opacity), keyboard focus on dark grounds, the hover of text actions and selected text.

### Secondary
- **Rust** (rust): the daytime signal. It colours the story line that is sounding, and the toy label on hover and while sounding. It appears only on the morning section.

### Neutral
- **Night Violet** (night): the page ground, the wall of pictures, the stage before a painting loads, and the browser theme colour.
- **Deep Violet** (deep): the ground behind the four tiles, the seam between them, the ring around the eye, and the fade under words (78% to 94% opacity).
- **Moon White** (moon): default text on dark grounds.
- **Pale Lilac** (pale-lilac): quieter text on dark grounds, such as picture credits and the wall's introduction.
- **Lilac** (lilac): boards not yet crossed (at 24% opacity) and the scrollbar thumb.
- **Plank Cream** (plank-cream): lettering on bark planks and toy labels.
- **Title Cream** (title-cream): lettering laid on a painting, which is the game title and the tile labels.
- **Violet Ink** (ink): text and focus rings on pale grounds, toy label grounds, and hairlines at 28% opacity.
- **Dusk Rose** (dusk-rose): the middle of the sunrise, used only as a gradient stop between night and sky.
- **Morning Sky** (sky): the ground of the morning section and the footer.

### Named Rules
**The One Lamp Rule.** Yellow is light, never paint. It marks what is lit (the score, the current board, focus, a hovered text action) and never fills a button or a panel.

**The Clock Rule.** Moon white, pale lilac and the creams belong to night grounds; violet ink belongs to pale ones. Text changes with the hour of the section it sits in, and the sunrise gradient finishes its dark part before any text begins.

## Typography

**Display Font:** Grenze Gotisch (with serif), self-hosted variable file
**Body Font:** Grenze (with serif), self-hosted, weights 400 to 600

**Character:** Two cuts of one family idea. Grenze Gotisch is heavy, hooked and loud enough for a troll; Grenze keeps the same angular bones and reads easily at small sizes.

### Hierarchy
- **Display** (800, sized to the screen, 0.8): the game title only. It lands in two bursts at opposite corners, sized by the smaller of viewport width and height; landscape screens use smaller limits (14vw or 26vh for the first burst, 9.4vw or 20vh for the second).
- **Score** (800, 72 to 144px, 0.85): the final result, in lamp yellow.
- **Headline** (700, 41.6 to 80px, 0.95): section headings below the stage.
- **Title** (600, 30.4 to 48px, 1.05): the troll's lines and the verdict, held to 22 characters wide.
- **Label** (700, 1.7rem on planks; 22.4 to 33.6px on tiles): short names and commands, in sentence case.
- **Story line** (500, 1.45rem, 1.3): tappable sentences of the tale.
- **Body** (400, 1.25rem, 1.45): explanation, held between 34rem and 44rem.
- **Aside** (400, 1.1rem, 1.45): credits and small instructions, held to 46 characters. Artwork titles are set in italic.

### Named Rules
**The Two Voices Rule.** Grenze Gotisch is for anything spoken, carved or told: the title, the troll, headings, planks, tile names, story lines. Grenze is for people explaining things: instructions, credits, paragraphs and text actions.

**The Own Script Rule.** Grenze covers western European letters only. Spanish, French, Portuguese, German, Indonesian and Swahili keep both voices; Russian, Turkish and Vietnamese use the reader's system serif, and Chinese, Japanese, Korean, Hindi, Bengali and Arabic the system face for their script, in one weight, never boxes and never one word in two fonts. The display title is shrunk until each line fits its corner. Arabic is set right to left (`dir="rtl"`): tile labels, the bridge of boards, rows of buttons and the text edge all mirror, the toys' photograph and the painted corners do not. The language picker is a globe and each language's own name, so it can be found without reading.

**The Sentence Case Rule.** Every label is written as a person would say it. No all-caps, no tracked-out lettering; the large sizes are tightened slightly instead.

## Layout

The stage is exactly one screen high (100svh) and holds every state of the game: opening, title, round, reveal and ending fade in place over the same canvas. Below it, the page scrolls through the wall, the morning and the footer.

Words sit at the bottom of the painting. In portrait they are centred; from a square viewport upward they move to the left with a 5vw margin, leaving the picture's subject clear on the right.

A round is a two-by-two grid of pictures with a 4px seam, filling the screen under the bridge, with the eye on the crossing point. Labels hug the outer edges: top row at the top, bottom row at the bottom, right column aligned right.

The wall is a justified run of pictures in rows 150 to 330px high (24vw between), each as wide as its own proportions ask within limits, with the same 4px seam and no side margin. Headings and paragraphs take the shared gutter.

The morning is two columns, text then toys, aligned at the bottom. At 800px wide and below it becomes one column with the toys first. Two further adjustments protect small screens: at 520px high and below, type, planks, boards and the eye shrink together; at 360px wide and below, planks and labels tighten. Edge padding respects the device's safe areas.

## Elevation & Depth

Depth belongs to the painting. Interface surfaces are flat, and legibility comes from fades in deep violet (or pale sky on the moonlit opening) that rise out of the screen's edge. Soft, downward shadows are kept for objects that are physically there: planks, kept boards, the eye, and the photographed toys.

### Shadow Vocabulary
- **Plank** (`box-shadow: inset 0 1px 0 rgba(255,236,200,.28), inset 0 -2px 0 rgba(0,0,0,.35), 0 6px 14px -4px rgba(14,8,30,.6)`): a lit top edge, a dark lower edge and a soft fall.
- **Kept board** (`box-shadow: inset 0 1px 0 rgba(255,236,200,.5), 0 4px 8px rgba(10,4,28,.5)`): a board still in the bridge.
- **Eye** (`box-shadow: 0 0 0 5px #1d1736, 0 10px 24px rgba(10,4,28,.6)`): a deep violet ring that cuts it out of the four pictures, then a soft fall.
- **Cut-out** (`filter: drop-shadow(0 18px 16px rgba(42,31,69,.28))`): the toys standing in morning light.
- **Title** (`text-shadow: 0 .03em .16em rgba(20,10,44,.75)`): keeps the title readable on the bare painting.

### Named Rules
**The Fade, Not Card Rule.** Words over a painting sit on a fade that comes from the screen edge. They never sit in a box.

## Shapes

Paintings are plain rectangles with square corners, no border and no shadow; a thin line of night between them is the only divider. Cut wood has small, deliberately unequal corners: planks use 3, 5, 4 and 6px with a different vertical set (6, 3, 6, 4px), toy labels use the first set alone, and bridge boards use 2 and 3px. The eye is the only circle.

### Named Rules
**The Unframed Rule.** A painting gets no frame, rounded corner or shadow. Where a picture ends before the screen does, its own colours continue, dim and out of focus.

## Components

### Planks
The main action, like a board you could step on.
- **Shape:** uneven, barely rounded corners (3px 5px 4px 6px / 6px 3px 6px 4px).
- **Primary:** plank cream lettering on a bark texture taken from the troll painting, darkened by a 72% to 84% plum-brown gradient. There is one plank per state.
- **Hover:** brightens (1.22) and lifts 2px with a 0.6 degree tilt, over 0.35s.
- **Pressed:** sinks 2px and darkens slightly.
- **Focus:** a 3px outline set 3px away, lamp yellow on dark grounds and violet ink in the morning and footer.

### Text Actions
The second choice beside a plank: "Hear it again", "Cross again".
- **Style:** semibold Grenze with a thin underline, no ground or border.
- **Hover:** turns lamp yellow.

### Picture Tiles
Four unframed answers that meet at the eye.
- **Style:** the picture fills the tile, slightly dimmed (86% brightness), with its label on a fade at the outer edge.
- **Hover / Focus:** the picture returns to full brightness and grows 5%. Focus adds a 5px lamp yellow line inside the tile with a 3px deep violet line inside that, so it reads on any painting.
- **Entrance:** tiles open from their centres over 0.7s, 0.07s apart.
- **Reveal:** the chosen sound's picture grows out of its tile to fill the screen in 0.75s.

### The Eye
Replays the noise. It is the troll's own painted eye, between 104 and 150px, at the centre of the four tiles. Its size (up to 16% larger) and brightness follow the loudness of the sound.

### The Bridge
Ten boards across the top, one for each noise, 3px apart on a deep violet fade.
- **Not yet crossed:** translucent lilac.
- **Current:** translucent lamp yellow.
- **Kept:** lit brown bark that swings down into place (0.6s).
- **Lost:** dark bark that falls, turns 24 degrees and stays faintly visible (0.9s).

### Picture Wall
The same unframed pictures without visible labels; each has a spoken name for screen readers. Hover grows the picture 6% with a 0.6 degree tilt. Focus uses the tile treatment.

### Story Lines
Sentences that are buttons, separated by 1px violet ink hairlines (28% opacity). Hover moves the words in by 0.5rem; while the sound plays the line is also rust.

### Toy Labels
Plank cream names on violet ink, with plank corners, at the foot of each photographed toy. The whole toy is the target. The label turns rust on hover and while the toy sounds.

### Living Paint
The signature of the system. A shader repaints each picture from the loudness of the playing sound, and movement starts from the point in the picture the sound comes from. Each picture has one kind of movement to suit its subject: swelling, water rings, wind, beating wings, a jumping crowd or a flash. The troll also has a jaw that opens with his roar and an eye that lights the dusk. Where the graphics card cannot draw it, the plain painting shows instead.

### Named Rules
**The Sound Moves Paint Rule.** A painting moves because it is heard. Its movement is scaled by the measured loudness of the sound, so silence is stillness. The one exception is the sleeping troll's brief peek.

**The Quiet Rule.** When reduced motion is asked for, paintings hold still and entrances are instant; nothing is lost but the movement. Lightning swells and fades for everyone and never strobes.

The judging row under an answer is two outlined buttons and a slider. Lamp yellow fills the button that is on and the slider's knob; it is never used for both choices at once. Noises with no painting are asked in front of the troll's face: he makes the noise, and the four answers are planks.

State changes share one settling curve, `cubic-bezier(.16,1,.3,1)`. Only a lost board accelerates away, on `cubic-bezier(.5,0,.9,.6)`.

## Do's and Don'ts

### Do:
- **Do** let paintings run to the screen edge, and keep a 4px seam where pictures meet.
- **Do** keep each picture's own colours, including black-and-white engravings.
- **Do** cut new main actions from the bark texture, with the uneven plank corners, and give each state one plank.
- **Do** use violet ink for text and focus rings on pale grounds.
- **Do** tie any new movement in a painting to loudness, starting from the source of the sound.
- **Do** name the artist, title and year beside a revealed picture.

### Don't:
- **Don't** put a frame, rounded corner or shadow on a painting.
- **Don't** fill a button or panel with lamp yellow.
- **Don't** put reading text on a painting without an edge fade; only the title goes bare, on its soft shadow.
- **Don't** use a lamp yellow focus ring on a pale ground.
- **Don't** set labels in all-caps or tracked-out lettering.
- **Don't** flash or strobe a picture.
