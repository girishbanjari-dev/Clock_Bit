"""Train the vocal detector from the songs in the library that have synced lyrics.

Run from the backend folder, with its virtual environment:

    python ../scripts/train_vocal_model.py            # report only
    python ../scripts/train_vocal_model.py --save     # also replace the model

The library is only read. Every score below is for songs the model was not trained
on: the songs are split into groups, and each group is scored by a model that
learned from the others.
"""

import argparse
import json
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

from app.audio_analysis.vocal_detector import (  # noqa: E402
    MODEL_FILE,
    SAMPLE_RATE,
    STEP_SECONDS,
    VOCAL_THRESHOLD,
    smooth_probability,
    stereo_columns,
    vocal_features,
)

FEWEST_SONGS = 10
GROUPS = 10
REGULARIZATION = 0.001
# Lyric timing is approximate, so moments close to the edge of a line are left out
INSIDE_MARGIN = 0.1
OUTSIDE_BEFORE = 0.8
OUTSIDE_AFTER = 1.0


def _load(job: tuple[int, str, str, list]) -> tuple[int, str, np.ndarray, np.ndarray]:
    """Return a song's features, and labels: 1 sung, 0 instrumental, -1 unclear."""
    import librosa

    track_id, title, path, spans = job
    y, sr = librosa.load(path, sr=SAMPLE_RATE, mono=False)
    features = vocal_features(y, int(sr))
    times = (np.arange(len(features)) + 0.5) * STEP_SECONDS
    labels = np.zeros(len(times), dtype=int)
    for start, end in spans:
        labels[(times > start - OUTSIDE_BEFORE) & (times < end + OUTSIDE_AFTER) & (labels == 0)] = -1
    for start, end in spans:
        labels[(times > start + INSIDE_MARGIN) & (times < end - INSIDE_MARGIN)] = 1
    return track_id, title, features, labels


def _fit(features: np.ndarray, labels: np.ndarray) -> tuple[np.ndarray, float]:
    from sklearn.linear_model import LogisticRegression

    # Every song counts twice, once as if it were mono, so mono files work too
    mono = features.copy()
    mono[:, stereo_columns()] = 0.0
    both = np.vstack([features, mono])
    scale = both.std(axis=0) + 1e-6
    model = LogisticRegression(C=REGULARIZATION, max_iter=500, class_weight="balanced")
    model.fit(both / scale, np.concatenate([labels, labels]))
    return model.coef_[0] / scale, float(model.intercept_[0])


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--save", action="store_true", help="replace the model used by the app")
    parser.add_argument("--workers", type=int, default=3)
    args = parser.parse_args()

    from sklearn.metrics import roc_auc_score

    from app.database.connection import SessionLocal
    from app.database.models import Track, TrackLyric
    from app.services.vocal_timing import get_lyric_spans

    with SessionLocal() as db:
        tracks = db.query(Track).join(TrackLyric).filter(TrackLyric.has_synced.is_(True)).order_by(Track.id)
        jobs = [(t.id, t.title, str(t.audio_path), get_lyric_spans(t)) for t in tracks]
    jobs = [job for job in jobs if job[3] and Path(job[2]).is_file()]
    if len(jobs) < FEWEST_SONGS:
        sys.exit(f"Only {len(jobs)} songs have synced lyrics; at least {FEWEST_SONGS} are needed.")

    with ProcessPoolExecutor(args.workers) as pool:
        songs = list(pool.map(_load, jobs))

    order = np.random.default_rng(0).permutation(len(songs))
    held_out: dict[int, np.ndarray] = {}
    mono_out: dict[int, np.ndarray] = {}
    for group in range(GROUPS):
        unseen = set(order[group::GROUPS])
        seen = [s for i, s in enumerate(songs) if i not in unseen]
        x = np.vstack([f[l >= 0] for _, _, f, l in seen])
        weights, bias = _fit(x, np.concatenate([l[l >= 0] for *_, l in seen]))
        for i in unseen:
            features = songs[i][2]
            flat = features.copy()
            flat[:, stereo_columns()] = 0.0
            held_out[i] = smooth_probability(1 / (1 + np.exp(-(features @ weights + bias))))
            mono_out[i] = smooth_probability(1 / (1 + np.exp(-(flat @ weights + bias))))

    labels = np.concatenate([l for *_, l in songs])
    for name, result in (("stereo", held_out), ("mono", mono_out)):
        p = np.concatenate([result[i] for i in range(len(songs))])
        sung, instrumental = p[labels == 1], p[labels == 0]
        auc = roc_auc_score(labels[labels >= 0], p[labels >= 0])
        print(
            f"{name}: AUC {auc:.3f}, sung found {np.mean(sung > VOCAL_THRESHOLD):.0%}, "
            f"instrumental found {np.mean(instrumental <= VOCAL_THRESHOLD):.0%} ({len(songs)} songs)"
        )

    if args.save:
        x = np.vstack([f[l >= 0] for _, _, f, l in songs])
        weights, bias = _fit(x, labels[labels >= 0])
        model = {"songs": len(songs), "bias": round(bias, 6), "weights": [round(float(w), 6) for w in weights]}
        MODEL_FILE.parent.mkdir(parents=True, exist_ok=True)
        MODEL_FILE.write_text(json.dumps(model), encoding="utf-8")
        print(f"Saved {MODEL_FILE}")


if __name__ == "__main__":
    main()
