"""Limits heavy audio work to one song at a time.

Decoding and analyzing a song takes hundreds of megabytes, so running several at
once can exhaust the memory of an ordinary laptop. The steps of one song do run side
by side, as they share the decoded audio.
"""

import threading

heavy_audio_work = threading.Lock()
