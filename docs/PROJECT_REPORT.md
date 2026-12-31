# Project Report

What was wrong with ClockBit, what changed in eight phases, and what is still open. Figures were measured on the owner's library of 99 songs (pop, dance and Hindi film music, all FLAC), unless noted.

## 1. Audit: the main problems

| Problem | Effect | Now |
|---|---|---|
| Default mode never matched tempo or beats | Every mix was a plain fade | Beats lock, tempo glides |
| Tempo analysis imprecise ("Alone, Pt. II" was 117.5 BPM, is 88) | No mix could line up | Precise grid, 82 of 99 songs hold one exact tempo |
| Vocal detection called nearly everything singing | Mixes cut across vocals | Trained detector |
| Sections were equal slices of the song | Labels meant nothing | Found from changes in the music |
| 40% of the match score barely varied | Rankings partly meaningless | Rates the planned mix |
| One analysis used about 1 GB, with no limit on how many ran | Imports could exhaust memory | One at a time, about 500 MB |
| Imports blocked the server | App froze during imports | Slowest library request 126 ms |
| No loudness matching; "limiter" was a compressor | Level jumps, possible clipping | Levelled; peaks stay at or below -1 dBFS |
| No database upgrades; songs stored by full path | Updates or a moved folder broke the library | Upgrades with backups; stored by name |
| No frontend tests, no automatic checks | Regressions went unnoticed | 30 tests; checks on GitHub |

Earlier fixes, from before the audit, include Tailwind spacing that was cancelled by a stylesheet, half the library not loading, Smart Shuffle failing with an error, songs repeating at the end of the queue, and EQ applied to the wrong deck.

## 2. What was built

- **AutoMix** with five transition types, planned around singing, phrases and quiet intros or endings
- **Beat lock**, look-ahead **limiter**, loudness levelling, filter and echo
- **Mix view**, **mix preview**, deck volume, **Assisted mode**, tempo and key filters, mix ratings
- **Vocal detector** trained on lyric timing, with a script to retrain it
- **Database upgrades** with backups, a library lock, background progress in the top bar

## 3. Results

| Measure | Before | After |
|---|---|---|
| Beat offset, measured from recordings of five mixes | Not lined up | About 20 ms |
| Song pairs more than 3 dB apart in loudness | 14% | None |
| Singing faded out by a mix, average | 1.5 s | 0.3 s with lyrics, 0.6 s without |
| Instrumental moments recognised | 17% | 73% |
| Section changes found within 2.5 s | 55% (chance: 53%) | 56% (chance: 25%) |
| Analysis of one song | About 34 s | 3 to 11 s, depending on its length and what else is running |
| Opening a library of 2,000 songs | 4.2 s | 0.13 s |
| Finding matches among 2,000 songs | 4.9 s | 0.2 s |

Key detection was tested against 64 variants and left as it was: none did better than its 28 of 33 songs right or in the relative key.

## 4. Where the changes are

| Area | Files | Why |
|---|---|---|
| Analysis | `backend/app/audio_analysis/`: `mix_profile`, `vocal_detector`, `phrase_classifier`, `loudness`, `energy_analyzer`, `deck_waveform`, `gate` | Accurate enough to mix on, and light enough to run in the background |
| Mixing | `backend/app/mixing/`: `automix`, `blend_score`, `shortlist`, `transition_planner`, `smart_shuffle` | Choose and rate real mixes; stay fast in large libraries |
| Server | `backend/app/services/`, `database/migrations`, `single_instance`, `main`, `logging_config`, API routes | Queue, upgrades, lyrics timing, clear errors |
| Playback | `frontend/src/audio/` | Rewritten crossfader and transitions; new beat lock, effects, limiter, preview |
| Interface | `frontend/src/components/`, `pages/`, `stores/`, `hooks/`, `utils/` | Rebuilt layout, DJ Studio, filters, Assisted mode, long lists |
| Checks | `backend/tests/`, `frontend/tests/`, `scripts/`, `.github/workflows/checks.yml` | Keep it working |

`git log` has every change.

## 5. Checks

- Backend: 126 tests pass, on Python 3.12 (from a clean copy) and 3.15.
- Frontend: 30 tests, lint and production build pass.
- A clean copy was installed, started with an empty library, and used to import, analyze and plan a mix.
- An exact copy of the real library was upgraded with every row intact.

## 6. Known limits

- **Nobody has judged the mixes by ear** as part of this work. They were recorded and measured.
- Bar lines are estimated and can be off by a beat.
- The vocal detector is weakest on Hindi film songs with a lead instrument, and untested on instrumental music.
- Chorus and verse labels are for display only: 61% of repeated lyric lines are labelled chorus, and 39% of other lines.
- The reference keys, and the lists of calm and lively songs, came from general knowledge rather than a published dataset.
- Tested with FLAC files. MP3 seeking can be less exact, which may loosen the beat lock.
- The limiter needs `localhost` or HTTPS. Opened from another device over plain HTTP, a compressor takes its place.
- Only tested in a Chromium-based browser, on Windows.

## 7. Technical debt

- `usePlayerStore.ts` is large and holds playback, queue, mixing and lyrics together.
- `transition_planner.py` still computes older estimates that are only used for songs that can't be read.
- `requirements.txt` has no version numbers, so a new release of a library could break a fresh install. The GitHub checks would show it on the next push.
- The interface has no automated tests.
- Ratings are collected but not used.

## 8. What to do next

See the [roadmap](DEVELOPMENT_ROADMAP.md). The first step is to listen, and adjust what sounds wrong.
