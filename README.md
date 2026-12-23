# Piano practice

A small web app for playing simple songs from notes. It runs on a phone, a tablet or a computer, works offline once opened, and needs no account.

- **Songs:** 11 songs (folk songs, a carol and Brahms's lullaby) from the songbook *Já, písnička I.* (titles only, no lyrics), from easy to harder. The right hand plays the melody as printed; the left hand is made from the chord symbols, as bass notes, chords, or bass and chord. Repeats and 1st/2nd endings are written out; verses are played once. A song without chord symbols has only the right hand.
- **Songbooks:** more songs can be opened from a file in Settings. They stay on the device and are not part of this repository. The list can be searched and sorted by difficulty or name.
- **At my pace:** the song waits for the right key and shows a wrong one in red.
- **In tempo:** a countdown from 5, then the music moves by itself. Afterwards every note is marked: right, early or late, wrong or left out. Four speeds and a choice of bars.
- **Listen:** the app plays the song and lights up the keys.
- **Swipe the music** to go back or forward at any time. After a song, tap a bar to start from there, or press any key to play it again.
- **Mark the keys to press** lights up the next keys. **The app plays the other hand** adds the hand you don't play (off unless you turn it on).
- **Note names:** C D E F G A H (Czech) or C D E F G A B (English).
- **MIDI keyboard:** works in Chrome through a USB cable. Used with a Yamaha PSR-E373 on a computer and an Android tablet. `test.html` checks the connection.

Results are stored only in the browser. Use Settings to save a backup or to combine devices.

Up to version 8 the app also trained reading notes, rhythm, chords and hearing. Results from that training stay on the device and in backups.

## Publishing

There is nothing to build. In the repository settings open Pages, choose "Deploy from a branch", then `main` and `/ (root)`.

After changing any file, also raise `VERSION` in `sw.js`. Devices notice an update only when that file changes. A new file in `js` also has to be added to the list there.

## Files

| File | What it does |
|---|---|
| `js/song-book.js` | the songs, written as text (the format is described at the top) |
| `js/songs.js` | reading a song, repeats, the left hand from chords, judging a song in tempo |
| `js/song-draw.js` | drawing a song, in rows of bars or as one long line |
| `js/song-play.js` | a song's page and the player |
| `js/strip.js` | the moving line of music and swiping it |
| `js/stage.js` | the frame of the playing screen |
| `js/staff.js`, `js/keyboard.js`, `js/sound.js` | clefs and signs, on-screen keys, sound |
| `js/midi.js` | MIDI keyboard |
| `js/naming.js` | Czech or English note names |
| `js/app.js`, `js/dom.js` | start-up, the list of songs, settings |
| `js/model.js`, `js/store.js` | results, practice days, saving, backup and songbook files |
| `sw.js` | offline copy |
