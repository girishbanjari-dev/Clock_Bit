"""Finding lyrics: how songs are looked up, and which provider is asked when."""

import pytest

from app.services import lyrics_service as ls


class Answer:
    def __init__(self, data=None, status=200):
        self.data, self.status_code = data, status

    def json(self):
        return self.data


@pytest.fixture
def web(monkeypatch):
    """Answers requests from a dict of 'get', 'search' and 'lrcmux', and records them."""
    calls = []
    answers = {}

    def fake(url, params=None, **_):
        name = "lrcmux" if "lrcmux" in url else url.rsplit("/", 1)[1]
        calls.append((name, params))
        answer = answers.get(name, Answer(status=404) if name != "search" else Answer([]))
        answer = answer(params) if callable(answer) else answer
        if isinstance(answer, Exception):
            raise answer
        return answer

    monkeypatch.setattr(ls.requests, "get", fake)
    return answers, calls


def mux(title="Khairiyat", duration=280, level="word", **meta):
    word = {"text": "Khairiyat ", "start": 24193, "end": 25000}
    line = {"text": "Khairiyat poocho: \u201ckaise\u201d \U0001f600", "start": 24193, "words": [word]}
    return Answer({
        "track": {"title": title, "artist": "Arijit Singh", "album": "A", "duration": duration},
        "meta": {"level": level, **meta},
        "lines": [line, {"text": "", "start": 26000}, {"text": "Kabhi to", "start": 86713}],
    })


SONG = ("Khairiyat (From \"Chhichhore\")", "Arijit Singh; Pritam", None, 280.3)


@pytest.mark.parametrize(
    ("title", "simple"),
    [
        ('Khairiyat (From "Chhichhore")', "Khairiyat"),
        ("Baatein Ye Kabhi Na (Female)", "Baatein Ye Kabhi Na (Female)"),
        ("Like I'm Gonna Lose You (feat. John Legend)", "Like I'm Gonna Lose You"),
        ("Manja - From Kai Po Che", "Manja"),
        ("A Letter from Home", "A Letter from Home"),
        ("(From Now On)", "(From Now On)"),
    ],
)
def test_titles_are_searched_without_their_film(title, simple):
    assert ls.simple_title(title) == simple


def test_artists_are_told_apart():
    assert ls.artist_names("Arijit Singh; Pritam") == ["Arijit Singh", "Pritam"]
    assert ls.artist_names("AC/DC") == ["AC/DC"]
    assert ls.artist_names("Simon & Garfunkel") == ["Simon & Garfunkel"]
    assert ls.artist_names("Unknown Artist") == []


def test_lrclib_is_searched_the_way_people_would(web):
    answers, calls = web
    answers["search"] = Answer([{"id": 5, "trackName": "Khairiyat", "duration": 280, "syncedLyrics": "[00:24.00] a"}])
    assert ls.fetch_lyrics(*SONG)["provider_record_id"] == 5
    assert calls[-1] == ("search", {"q": "Khairiyat Arijit Singh"})


def test_a_title_alone_has_to_match_the_artist_too(web):
    answers, _ = web

    def search(params):
        if "q" in params:
            return Answer([])
        return Answer([
            {"id": 1, "trackName": "Khairiyat", "artistName": "Someone Else", "duration": 280, "syncedLyrics": "x"},
            {"id": 2, "trackName": "Khairiyat Remix Party", "artistName": "Pritam", "duration": 280, "syncedLyrics": "x"},
            {"id": 3, "trackName": "Khairiyat", "artistName": "Pritam/Others", "duration": 281, "syncedLyrics": "x"},
        ])

    answers["search"] = search
    assert ls.fetch_lyrics(*SONG)["provider_record_id"] == 3


def test_lrcmux_is_asked_when_lrclib_has_nothing(web):
    answers, calls = web
    answers["lrcmux"] = mux()
    lyrics = ls.fetch_lyrics(*SONG)
    assert (lyrics["source"], lyrics["has_word_sync"]) == ("lrcmux", True)
    assert calls[-1] == ("lrcmux", {"title": "Khairiyat", "artist": "Arijit Singh", "duration": 280})
    lines = ls.parse_lrclib_lyricsfile(lyrics["lyricsfile"])
    assert [(l["time"], len(l["words"])) for l in lines] == [(24.19, 1), (86.71, 0)]
    assert lines[0]["text"].endswith("\u201ckaise\u201d \U0001f600")
    assert [l["time"] for l in ls.parse_lrc(lyrics["synced_lyrics"])] == [24.19, 86.71]


def test_lrcmux_is_not_asked_when_lrclib_has_timed_lyrics(web):
    answers, calls = web
    answers["get"] = Answer({"id": 1, "syncedLyrics": "[00:01.00] a"})
    assert ls.fetch_lyrics(*SONG)["source"] == "lrclib"
    assert [name for name, _ in calls] == ["get"]


def test_timed_lyrics_are_preferred_over_plain_ones(web):
    answers, _ = web
    answers["get"] = Answer({"id": 1, "plainLyrics": "a"})
    answers["lrcmux"] = mux()
    assert ls.fetch_lyrics(*SONG)["source"] == "lrcmux"
    answers["lrcmux"] = Answer(status=404)
    assert ls.fetch_lyrics(*SONG)["source"] == "lrclib"


def test_another_recording_gives_its_words_but_not_its_timing(web):
    answers, _ = web
    answers["lrcmux"] = mux(duration=252)
    lyrics = ls.fetch_lyrics(*SONG)
    assert not lyrics["has_synced"] and lyrics["lyricsfile"] is None and "Kabhi to" in lyrics["plain_lyrics"]


def test_a_different_song_is_turned_down(web):
    answers, _ = web
    answers["lrcmux"] = mux(title="Something Else Entirely")
    assert ls.fetch_lyrics(*SONG) is None


@pytest.mark.parametrize("broken", [OSError("offline"), Answer(status=503), Answer(status=429), Answer({"odd": 1})])
def test_a_provider_that_fails_leaves_the_question_open(web, broken):
    answers, _ = web
    answers["lrcmux"] = broken
    with pytest.raises(ls.LyricsProviderUnavailable):
        ls.fetch_lyrics(*SONG)
    answers["get"] = Answer({"id": 1, "plainLyrics": "a"})
    assert ls.fetch_lyrics(*SONG)["source"] == "lrclib"
