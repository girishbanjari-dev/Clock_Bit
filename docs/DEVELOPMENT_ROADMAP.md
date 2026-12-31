# AutoMix AI — Roadmap

## Done

| Area | State |
|---|---|
| Library | Import with duplicate detection, search, tempo and key filters, playlists, synced lyrics |
| Analysis | Tempo and beat grid, bars, key, loudness, energy, singing, sections; one song at a time in the background |
| Mixing | Beat-matched bass swap, filter, breakdown and echo transitions, soft fade; planned around singing and phrases |
| Playback | Two decks, beat lock, EQ, loudness levelling, limiter, mix preview; Normal, Assisted, AutoMix and AI DJ modes |
| Data | Database upgrades with backups; tested with 2,000 songs |
| Quality | Backend and frontend tests, run on GitHub for every push |

How accurate each kind of analysis is, and how that was measured, is in [Audio engine](AUDIO_ENGINE.md#3-music-analysis).

## Next, in order of value

1. **Listen and tune.** The mixes were measured, not judged by ear. Echo strength, filter depth, blend lengths and loudness are constants at the top of `automix.py`, `DeckEffects.ts` and `config.py`.
2. **Learn from ratings.** Every mix can be rated, and nothing uses the ratings yet. With a few hundred, a model could be compared with the current scores; it should only replace them if it predicts ratings better on mixes it has not seen.
3. **Better vocal detection.** Retrain it as more songs get synced lyrics (`scripts/train_vocal_model.py`), and test it on instrumental music.
4. **Optional source separation** (such as Demucs), to fade vocals and drums on their own. It needs a GPU, a large download, and a check that it supports the Python version in use.
5. **Mood, genre and similarity.** Only with a model that measurably improves Smart Shuffle.
