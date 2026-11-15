import pytest

from bachata.pipeline.separate import INPUT_GAIN, PEAK_CEILING, restore_gain


def test_quiet_stems_get_the_input_gain_undone_exactly():
    # Loudest sample 0.6 at full scale: nothing would clip, so no backing off.
    assert restore_gain(0.6 * INPUT_GAIN) == pytest.approx(1 / INPUT_GAIN)


def test_loud_stems_are_backed_off_to_the_ceiling():
    # A drum stem peaking at 1.5 at full scale must land on the ceiling.
    peak = 1.5 * INPUT_GAIN
    assert peak * restore_gain(peak) == pytest.approx(PEAK_CEILING)


def test_silence_does_not_divide_by_zero():
    assert restore_gain(0.0) == pytest.approx(1 / INPUT_GAIN)
