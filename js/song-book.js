// The songs: melodies and chord names from the songbook "Já, písnička I." (folk songs, carols and old
// composers only), written out by hand. Titles only, no words.
//
// How a song is written, token by token, with spaces in between:
//   c4q     a note: letter (c d e f g a b, b is the Czech h), then # b or n if printed before the note, octave
//           (c4 is middle C), and length: w whole, h half, q quarter, e eighth, s sixteenth, and x t T H a
//           sixteenth, an eighth, a quarter, a half under a 3 (three in the time of two). A dot after it
//           makes it longer by half, and ~ ties it to the next note. Without a length, the last one goes on.
//           The key signature and earlier accidentals in the bar count, as on paper: in D major f4 is F sharp.
//   rq      a rest, with the same lengths
//   ^G7     a chord name from here on: C, Cm, C7, Cm7, Cdim, F#7, Bb, D/A ... (English names: B7 is the Czech H7)
//   ^G7@3   the same, but it comes in on beat 3, while a note goes on
//   |       bar line.  |: and :|  repeat signs.  [1 and [2  first and second ending, at the start of the bar
//   M3/4    a new time signature from this bar on: 2/4, 3/4, 4/4, 5/4, 6/4, 3/2, 3/8 or 6/8
// A first bar that is shorter than the rest is an upbeat.
// A repeat of the whole song for the next verse is left out, so a song is played once.
//
// bpm: beats a minute at full speed (a beat is a quarter; in 3/8 an eighth, in 6/8 a dotted quarter), chosen for practice: the busiest bar of a song has at most
// about 145 notes a minute, as in Ovčáci: a song all in eighths needs a slower beat to feel equally fast.

// More songs can be opened from a file (Settings, Songbooks): see readBook in store.js for its form.
export const BOOK_TITLE = "Já, písnička I.";
export const BOOK = [
  {
    id: "ovcaci", title: "Ovčáci, čtveráci", origin: "Czech folk song", page: 48, key: 0, meter: 4, bpm: 96, level: 1,
    notes: `^C c4q e4 ^G7 g4 rq | ^C c4q e4 ^G7 g4 rq | ^C e4e e4 d4 e4 ^G7 f4q d4 | ^C e4e e4 d4 e4 ^G7 f4q d4 |
            ^C e4q ^G7 d4 ^C c4 rq`,
  },
  {
    id: "pec", title: "Pec nám spadla", origin: "Czech folk song", page: 51, key: 0, meter: 2, bpm: 72, level: 1,
    notes: `^C g4e e4 e4 e4 | g4 e4 e4 e4 | g4 g4 a4 g4 | ^G7 g4 f4 f4q |
            f4e d4 d4 d4 | f4 d4 d4 d4 | f4 f4 g4 f4 | ^C f4 e4 e4q`,
  },
  {
    id: "nanynka", title: "Šla Nanynka do zelí", origin: "Czech folk song", page: 64, key: 0, meter: 2, bpm: 72, level: 2,
    notes: `^C e4e e4 e4 e4 | e4 f4 g4q | ^G7 a4e g4 f4q | ^C g4e f4 e4q |
            e4e e4 e4 e4 | e4 f4 g4q | ^G7 a4e g4 f4q | ^C e4q rq |
            g4e g4 a4 g4 | ^G7 d4 d4 d4 re | g4 g4 a4 g4 | ^C e4 e4 e4 re |
            c5 c5 c5 re | ^F a4 a4 a4 re | ^G7 g4 e4 f4 d4 | ^C c4 c4 c4 re`,
  },
  {
    id: "kolibala", title: "Kolíbala bába čerta", origin: "Czech folk song", page: 36, key: 2, meter: 2, bpm: 72, level: 2,
    notes: `^D d4e f4 f4 f4 | d4 f4 f4 f4 | a4 a4 g4 f4 | ^A7 f4 e4 e4q |
            c4e e4 e4 e4 | c4 e4 e4 e4 | g4 g4 f4 e4 | ^D e4 d4 d4q`,
  },
  {
    id: "prsi", title: "Prší, prší", origin: "Slovak folk song", page: 57, key: 2, meter: 2, bpm: 72, level: 2,
    notes: `^D a4e a4 b4 a4 | a4 a4 b4 a4 | a4 a4 b4 a4 | a4 a4 b4 a4 |:
            ^G g4e g4 g4q | ^D f4e f4 f4q | ^A7 e4e e4 a4 a4 | ^D d4e d4 d4q :|`,
  },
  {
    id: "louka", title: "Na tý louce zelený", origin: "Czech folk song", page: 46, key: 0, meter: 3, bpm: 100, level: 3,
    notes: `^C e4h d4q | e4h g4q | ^G7 g4h f4q | d4h. | f4h e4q | f4h a4q | ^C a4h g4q | e4h. |:
            ^F c5h b4q | c5q b4 a4 | ^C g4h c5q | e4h g4q | ^G7 f4h e4q | f4h d4q |
            [1 ^C e4q f4 g4 | g4 a4 b4 :| [2 ^C e4q f4 g4 | e4h rq`,
  },
  {
    id: "noviny", title: "Nesem vám noviny", origin: "Czech carol", page: 110, key: 2, meter: 3, bpm: 84, level: 3,
    notes: `^D a4q a4e f4 ^G b4 g4 | ^D a4q a4e f4 ^G b4 g4 | ^D a4q f4e a4 ^A7 e4 f4 | ^D d4h rq |
            a4q a4e f4 ^G b4 g4 | ^D a4q a4e f4 ^G b4 g4 | ^D a4q f4e a4 ^A7 e4 f4 | ^D d4h rq |
            d4q f4e d4 f4 a4 | d4q f4e d4 ^A7 e4 a3 | ^D d4q f4e d4 f4 a4 | d4q f4e d4 ^A7 e4 a3 |
            ^D a4q f4e a4 ^A7 e4 f4 | ^D d4h rq`,
  },
  {
    id: "velvary", title: "Ó, Velvary", origin: "Czech folk song", page: 51, key: 2, meter: 4, bpm: 92, level: 4,
    notes: `b4q |: ^D a4q. f4e d4q b4 | ^A7 a4q. g4e e4q a4e g4 | ^D f4q f4 ^A7 e4 e4e f4 |
            [1 ^D d4h. b4q :| [2 ^D d4h rh |:
            ^A e4q e4 ^D f4 f4 | ^G g4q g4e b4 ^D b4q a4 | ^A e4q e4 ^D f4 f4 | ^G g4q g4e b4 ^D b4q a4 |
            a4q. f4e d4q b4 | ^A7 a4q. g4e e4q a4e g4 | ^D f4q f4 ^A7 e4 e4e f4 | ^D d4h rh :|`,
  },
  {
    id: "brahms", title: "Ukolébavka", origin: "Johannes Brahms", page: 112, key: 2, meter: 3, bpm: 76, level: 4,
    notes: `f4e f4 | ^D a4h f4e f4 | a4h f4e a4 | d5q c5q. b4e | ^A7 b4q a4 e4e f4 |
            g4q e4 e4e f4 | g4h e4e g4 | c5e b4 a4q c5 | ^D d5h ^D7 d4e d4 |
            ^G d5h b4e g4 | ^D a4h f4e d4 | ^A7 g4q a4 b4 | ^D a4h ^D7 d4e d4 |
            ^G d5h b4e g4 | ^D a4h f4e d4 | ^A7 g4q f4 e4 | ^D d4h.`,
  },
  {
    id: "reka", title: "Červená řeka", origin: "American folk song (Red River Valley)", page: 81, key: 2, meter: 4, bpm: 92, level: 4,
    notes: `a3q d4 | ^D f4h f4q e4 | ^D7 d4h e4q d4 | ^G b3q d4h. | rh a3q d4 |
            ^D f4h f4q f4 | ^B7 a4h g4q f4 | ^Em e4w | ^A7 rh a3q d4 |
            ^D f4h f4q e4 | ^D7 d4h e4q f4 | ^G a4q g4h. | rh b3q bb3 |
            ^D a3h d4q d4 | ^A7 f4h e4q e4 | ^D d4w`,
  },
  {
    id: "holubicka", title: "Sivá holubičko, kdes byla", origin: "Moravian folk song", page: 58, key: -1, meter: 4, bpm: 72, level: 5,
    notes: `^F f4e c4 a3 c4 f4q ^C7 g4 | ^F a4e. a4s a4q rh | ^C g4e c5 g4 f4 e4q ^G7 d4 | ^C c4e. d4s c4q rh |
            M3/4 ^F a4e b4 c5q c5 | ^D7 c5e c5 d5 c5 b4 a4 | ^Gm g4e a4 b4q b4 | ^C7 b4e b4 c5 b4 a4 g4 | ^F c5e. b4s a4q rq`,
  },
];
