from bachata.pipeline.ingest import clean_artist


def test_credit_list_is_cut_to_the_main_performer():
    credits = (
        'Pinto Picasso, Vikina, Pedro "SP" Polanco, Pedro "SP" Polanco, Israel Palma "Mayinbito", '
        'Israel Palma "Mayinbito", Joel Rodriguez, Enrique Terrero, Bleu Era Music Corp'
    )
    assert clean_artist(credits) == "Pinto Picasso"


def test_short_lists_are_kept_without_repeats():
    assert clean_artist("Esme, Akai Rojas") == "Esme, Akai Rojas"
    assert clean_artist("Jean & Alex") == "Jean & Alex"
    assert clean_artist("Esme, Esme , Akai Rojas") == "Esme, Akai Rojas"


def test_falls_back_to_the_uploader():
    assert clean_artist(None, "Pinto Picasso - Topic") == "Pinto Picasso"
    assert clean_artist("", "Some Channel") == "Some Channel"
    assert clean_artist(None, None) is None
