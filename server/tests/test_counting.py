from bachata.pipeline import counting


def grid(n: int, bpm: float = 120.0, offset: float = 0.5) -> list[float]:
    step = 60.0 / bpm
    return [round(offset + i * step, 4) for i in range(n)]


def test_estimate_bpm():
    assert counting.estimate_bpm(grid(32, bpm=128)) == 128.0
    assert counting.estimate_bpm([1.0]) == 0.0


def test_downbeat_indices_match_nearest_beat():
    beats = grid(16)
    downbeats = [beats[0] + 0.02, beats[4] - 0.03, beats[8], beats[12] + 0.25]  # last one falls between beats
    assert counting.downbeat_indices(beats, downbeats) == [0, 4, 8]


def test_one_defaults_to_first_downbeat():
    beats = grid(32)
    downbeats = beats[2::4]  # pickup of two beats before the first bar
    assert counting.choose_one_index(beats, downbeats) == 2


def test_one_follows_bass_accent_parity():
    beats = grid(32)
    downbeats = beats[0::4]
    accents = [0.1] * 32
    for i in range(4, 32, 8):  # bass hits hardest on every other bar, starting at bar 2
        accents[i] = 1.0
    assert counting.choose_one_index(beats, downbeats, accents) == 4


def test_count_for_beat_wraps_and_shifts():
    assert [counting.count_for_beat(i, one_index=2) for i in range(2, 12)] == [1, 2, 3, 4, 5, 6, 7, 8, 1, 2]
    assert counting.count_for_beat(0, one_index=2) == 7
    assert counting.count_for_beat(2, one_index=2, shift=1) == 8


def test_phrase_starts_every_eight_beats():
    beats = grid(20)
    assert counting.phrase_starts(beats, 3) == [beats[3], beats[11], beats[19]]


def test_estimate_bpm_averages_out_the_20_ms_grid():
    # 130 BPM is 0.4615 s per beat; on a 20 ms grid that becomes a mix of 0.46 and 0.48.
    beats = [round(round(i * 60 / 130 / 0.02) * 0.02, 2) for i in range(200)]
    assert counting.estimate_bpm(beats) == 130.0


def test_estimate_bpm_ignores_missed_and_doubled_beats():
    beats = grid(64, bpm=120)
    del beats[10:13]  # three beats missed in a sparse intro: one 2 s gap
    beats.insert(30, beats[29] + 0.08)  # a doubled beat
    assert counting.estimate_bpm(beats) == 120.0
