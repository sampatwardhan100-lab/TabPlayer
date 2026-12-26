# Tab Video

Interactive guitar and ukulele tab player. Import a Guitar Pro 7+ file and see the notes on an animated fretboard, with sound.

## Run locally

    npm install
    npm run dev

## Build

    npm run build

The output in `dist/` is static and can be hosted on GitHub Pages.

## Features (current)

- Import Guitar Pro 7+ (.gp) files; the reference ukulele tab is built in
- Horizontal or vertical fretboard
- Right or left hand, plus flip horizontal and flip vertical
- Play, pause, restart, seek, speed (25% to 150%), loop first 4 bars
- Sound via a placeholder synth

## Not yet

- MIDI import, and Guitar Pro 3 to 5 and .gpx files
- MP4 export
- 3D view
- Saving imported tabs between visits
- Sampled instrument sounds

## Credits

- Acoustic guitar samples: University of Iowa Electronic Music Studios, via tonejs-instruments (MIT), as used in ChordLens.
- Electric bass samples: tonejs-instruments (CC-BY 3.0).
