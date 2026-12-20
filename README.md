# Piano practice

A small web app for practising note reading, rhythm, short melodies, chords, hearing and simple songs away from the piano. It runs on a phone, a tablet or a computer, works offline once opened, and needs no account.

- **Notes:** a note appears on the grand staff, you press the exact key.
- **Distances:** you get a first note and play the rest by how far each one moves.
- **Rhythm:** four bars on one line, a count-in and a steady click. You tap the rhythm and see afterwards which taps were in time. 19 patterns, from quarter notes to sixteenths, dotted notes and 6/8. A short check measures the delay of the device.
- **Groups:** three to five notes appear for a moment and disappear; you play them from memory. The time they are shown gets shorter while you get them right and longer after a miss, so about five in six come out right, and groups grow from three notes to five. Based on brief-display training of note groups ([Wong & Wong 2016](https://doi.org/10.1167/16.8.15)), which measured recognition, not playing.
- **Phrases:** a short melody for one hand, four bars, played on the keys while the click keeps going. Afterwards you see every note: right and in time, early, late, a wrong key or left out. Six levels, from neighbouring notes to melodies that reach an octave; a level opens when rhythm or distances have taught what it needs.
- **Chords:** a chord symbol appears, as on a song sheet, and you play its notes in any order and octave. 25 chords. They start the way adult piano courses do (C, G7, F, then G and D7), go on to the main chords of A minor, D and F, then slash chords such as C/E, and end with the English-sheet trap where B means H.
- **Keys:** a key signature appears; you press the home note of the major or minor key. Up to four sharps or flats, with Czech names (B dur has two flats; h moll has two sharps).
- **Hearing:** four chords set up a key, then one note sounds; you find it on the keys. It starts with the 1st, 3rd and 5th of the key, in C; other keys join as more notes of the key are learnt. It trains the notes of a key rather than bare intervals, as a theory teacher argues it should; the evidence that it helps reading is indirect.
- **Songs:** 11 songs (folk songs, a carol and Brahms's lullaby) from the songbook *Já, písnička I.* (titles only, no lyrics), from easy to harder. The right hand plays the melody as printed; the left hand is made from the chord symbols, as bass notes, chords, or bass and chord. Repeats and 1st/2nd endings are written out; verses are played once. *At my pace*: the song waits for the right key and shows a wrong one in red. *In tempo*: a count-in and a moving cursor, then every note marked right, early or late, wrong or left out; four speeds and a choice of bars. *Listen* plays it.
- **Starting check:** finds the notes you already know.
- **Weak spots first:** notes you miss or read slowly, and patterns you tap unevenly, come back sooner. New ones are added when the current ones are solid.
- **Note names:** C D E F G A H (Czech) or C D E F G A B (English).
- **MIDI keyboard:** can be used in Chrome through a USB cable. Tested with a Yamaha PSR-E373 on a computer. `test.html` checks the connection.

Progress is stored only in the browser. Use Settings to save a backup or to combine devices.

## Publishing

There is nothing to build. In the repository settings open Pages, choose "Deploy from a branch", then `main` and `/ (root)`.

After changing any file, also raise `VERSION` in `sw.js`. Devices notice an update only when that file changes.

## Files

| File | What it does |
|---|---|
| `js/notes.js` | notes, names, levels, distances |
| `js/model.js` | what you know and what to ask next |
| `js/practice.js` | practice sessions, rounds of notes and distances, the starting check |
| `js/rhythms.js` | rhythm patterns, making a line, judging the taps |
| `js/tap.js` | the rhythm round and the delay check |
| `js/rhythm-draw.js` | drawing rhythm |
| `js/phrases.js` | phrase levels, making a melody, judging what was played |
| `js/play.js` | the phrase round |
| `js/phrase-draw.js` | drawing a melody with its rhythm |
| `js/groups.js` | flashed groups: making a group, how long it is shown |
| `js/flash.js` | the round of flashed groups |
| `js/harmony.js` | chords, key signatures and the notes of a key |
| `js/theory.js` | the rounds of chords, keys and hearing |
| `js/song-book.js` | the songs, written as text (the format is described at the top) |
| `js/songs.js` | reading a song, repeats, the left hand from chords, judging a song in tempo |
| `js/song-draw.js` | drawing a song in rows of bars |
| `js/song-play.js` | the song list, the song page and the player |
| `js/naming.js` | Czech or English note names |
| `js/beat.js` | the click and the speeds, shared by rhythm and phrases |
| `js/stage.js` | the frame all practice screens share |
| `js/app.js` | start-up and the other screens |
| `js/staff.js`, `js/keyboard.js`, `js/sound.js` | drawing, on-screen keys, sound |
| `js/midi.js` | MIDI keyboard |
| `js/store.js` | saving and backup |
| `sw.js` | offline copy |

The rules for repeating weak notes are adapted from Mettler and Kellman (2014), "Adaptive response-time-based category sequencing in perceptual learning". The delay check follows the method of [dacapo](https://github.com/ya-luotao/dacapo) (MIT licence).
