from bachata.pipeline import sections


def test_labels_intro_derecho_mambo_outro():
    energies = {
        "vocals":     [0.0, 0.0, 1.0, 1.0, 1.0, 0.1, 0.1, 1.0, 1.0, 0.0, 0.0],
        "percussion": [0.3, 0.5, 1.0, 1.0, 1.0, 1.6, 1.6, 1.0, 1.0, 0.6, 0.4],
    }
    assert sections.label_phrases(energies) == [
        "intro", "intro", "derecho", "derecho", "derecho", "mambo", "mambo", "derecho", "derecho", "outro", "outro",
    ]


def test_instrumental_phrase_with_normal_percussion_is_derecho():
    energies = {"vocals": [1.0, 0.0, 1.0], "percussion": [1.0, 1.0, 1.0]}
    assert sections.label_phrases(energies) == ["derecho", "derecho", "derecho"]


def test_merge_collapses_runs_and_covers_whole_track():
    merged = sections.merge(["intro", "derecho", "derecho", "mambo"], [1.0, 5.0, 9.0, 13.0], duration=20.0)
    assert [(s.type, s.start, s.end) for s in merged] == [
        ("intro", 0.0, 5.0),
        ("derecho", 5.0, 13.0),
        ("mambo", 13.0, 20.0),
    ]


def test_empty():
    assert sections.label_phrases({}) == []
    assert sections.merge([], [], 10.0) == []


def test_sung_intro_lasts_until_the_rhythm_comes_in():
    energies = {
        "vocals":     [1.0, 1.0, 1.0, 1.0, 1.0, 1.0],
        "bass":       [0.0, 0.0, 1.0, 1.0, 1.0, 1.0],
        "percussion": [0.0, 0.3, 0.4, 1.0, 1.0, 1.0],
    }
    assert sections.label_phrases(energies) == ["intro", "intro", "intro", "derecho", "derecho", "derecho"]


def test_percussion_dropping_out_mid_song_is_a_break():
    energies = {
        "vocals":     [1.0, 1.0, 1.0, 0.0, 0.0, 1.0, 1.0, 1.0],
        "percussion": [1.0, 1.0, 0.2, 0.1, 0.1, 1.0, 1.0, 1.0],
    }
    assert sections.label_phrases(energies) == [
        "derecho", "derecho", "break", "break", "break", "derecho", "derecho", "derecho",
    ]


def test_a_single_shout_does_not_end_the_intro_or_a_mambo():
    energies = {
        "vocals":     [0.0, 0.5, 0.0, 0.0, 1.0, 1.0, 0.0, 0.0, 0.6, 0.0, 0.0, 1.0, 1.0],
        "percussion": [1.0] * 13,
    }
    assert sections.label_phrases(energies) == ["intro"] * 4 + ["derecho"] * 2 + ["mambo"] * 5 + ["derecho"] * 2


def test_long_instrumental_ending_is_a_mambo_before_the_outro():
    vocals = [1.0] * 4 + [0.0] * 6
    percussion = [1.0] * 8 + [0.0] * 2
    assert sections.label_phrases({"vocals": vocals, "percussion": percussion}) == ["derecho"] * 4 + ["mambo"] * 4 + ["outro"] * 2


def test_ending_sung_without_percussion_is_outro():
    energies = {"vocals": [1.0] * 6, "percussion": [1.0, 1.0, 1.0, 1.0, 0.1, 0.0]}
    assert sections.label_phrases(energies) == ["derecho"] * 4 + ["outro"] * 2
