"""AutoMix AI — Unit Tests for Synchronized Lyrics Parsing and LRCLIB integration."""

from app.services.lyrics_service import parse_lrc, parse_lrclib_lyricsfile


def test_parse_lrc_standard():
    lrc = """
    [00:05.12] First line of the song
    [00:15.50] Second line of the song
    [01:02.00] Third line after one minute
    """
    lines = parse_lrc(lrc)
    assert len(lines) == 3
    assert lines[0]["time"] == 5.12
    assert lines[0]["text"] == "First line of the song"
    assert lines[1]["time"] == 15.5
    assert lines[1]["text"] == "Second line of the song"
    assert lines[2]["time"] == 62.0
    assert lines[2]["text"] == "Third line after one minute"


def test_parse_lrc_multi_timestamps_and_offset():
    lrc = """
    [ti:Unit Test Track]
    [ar:Artist Name]
    [offset:+500]
    [00:10.00][00:20.00] Repeated chorus line
    [00:02.00] Intro line
    [malformed:timestamp] Just plain text
    """
    lines = parse_lrc(lrc)
    assert len(lines) == 3
    # 00:02.00 + 0.5s offset = 2.5s
    assert lines[0]["time"] == 2.5
    assert lines[0]["text"] == "Intro line"
    # Multi-timestamp line generated two entries
    assert lines[1]["time"] == 10.5
    assert lines[1]["text"] == "Repeated chorus line"
    assert lines[2]["time"] == 20.5
    assert lines[2]["text"] == "Repeated chorus line"


def test_parse_lrclib_word_level_lyricsfile():
    yaml_sample = """
    version: '1.0'
    lines:
    - text: Look at the stars
      start_ms: 33370
      end_ms: 34667
      words:
      - text: 'Look '
        start_ms: 33370
      - text: 'at '
        start_ms: 33803
      - text: stars
        start_ms: 34152
    """
    lines = parse_lrclib_lyricsfile(yaml_sample)
    assert len(lines) == 1
    assert lines[0]["time"] == 33.37
    assert lines[0]["text"] == "Look at the stars"
    assert len(lines[0]["words"]) == 3
    assert lines[0]["words"][0]["text"] == "Look "
    assert lines[0]["words"][0]["time"] == 33.37
    assert lines[0]["words"][1]["time"] == 33.8


def test_parse_lrc_empty_or_none():
    assert parse_lrc("") == []
    assert parse_lrc(None) == []
