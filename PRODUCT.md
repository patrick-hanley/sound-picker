# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Two surfaces share this repository. The private judging app is a Python standard-library server with one `index.html`. The public game is static files in `docs/`, served by GitHub Pages, with no build step (Dec 15 2026). Since Dec 16 visitors can also like a noise, call it bad, or change its length; two likes send it to the toys. Answers go to a small Cloudflare Worker (`tally/`). Recordings people cannot name, or call bad, are removed.

## Users

- **Patrick**, who picks sound effects by ear, many in a row, usually on a phone, for talking toys that add sounds while a child reads a story.
- **Anyone he sends the public link to**, adults and children, mostly on phones, who play one round and may pass it on.

## Product Purpose

Find sound effects people recognise without being told what they are. The judging app collects them; the public game lets others enjoy them and shows the toys they are for.

## Positioning

Every sound in the game was kept by ear after a blind guess. They are picked for three talking toys that add sounds while a child reads a story aloud; 40 of the first 91 kept recordings are ones the toys already play (compared by Freesound id, Dec 15 2026).

## Operating Context

- The judging app runs on Patrick's Mac as a login service on port 8765 and is never public.
- Kept sounds are 16 kHz mono wav files in `library/`, with credits in `library.json`.
- The toys are at github.com/patrick-hanley/sentient: Dyno, Sage and Penny.

## Capabilities and Constraints

- The public game has no accounts and no tracking. Each browser has a random number, so a person counts once; what that number answered is stored, never a name or an address. The page says so.
- Sounds are CC0 recordings from Freesound. Pictures must be out of copyright, or Patrick's own photographs.
- Browsers play no sound before the first tap.

## Brand Commitments

- The public game is called "Who's That on My Bridge?" (Patrick, Dec 15 2026).
- Antique storybook paintings that move when they make their sound (Patrick, Dec 15 2026).
- A troll's roar is part of it, and it links to the Sentient Toys project with pictures.

## Evidence on Hand

- Kept sounds and credits: `library/`, `library.json`.
- Photograph of the three toys: `docs/img/banner.png` in the sentient repository.
- Measured in that repository: 46 of 49 expected story sounds played when six stories were read to the real toys; each sound plays about 0.7 s after the sentence.
- There are no visitor numbers, reviews or press. Do not invent any.

## Product Principles

1. The sound comes first; nothing gives the answer away before the guess.
2. One tap to the first delight.
3. Credit every recording and every picture.
4. Only answers, likes and lengths leave a visitor's device, under a random number.

## Accessibility & Inclusion

Playable by keyboard and screen reader. Movement stops for people who ask for reduced motion. Loud sounds only ever play after a tap.

The game is for children everywhere (Patrick, Dec 19 2026): it speaks 16 languages, including Arabic right to left, and chooses one from the link, the browser, or a globe anyone can find. Every word comes from one table per language (`site/i18n/`); the translations are machine-made and have not been read by native speakers. A group of noises from around the world has no religious sounds and no caricatures: an instrument or an animal of a place, never a stereotype.
