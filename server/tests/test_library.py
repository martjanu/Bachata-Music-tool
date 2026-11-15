from bachata.library import Library
from bachata.models import Source


def test_titles_outside_the_windows_codepage_round_trip(tmp_path):
    lib = Library(tmp_path)
    title = "Señal – Ėjimas 日本語"
    meta = lib.create(title, Source(kind="file", filename="x.mp3"))
    assert lib.meta(meta.id).title == title
    assert title.encode("utf-8") in (tmp_path / meta.id / "meta.json").read_bytes()


def test_reads_files_written_in_cp1252_by_older_versions(tmp_path):
    lib = Library(tmp_path)
    meta = lib.create("Señal", Source(kind="file", filename="x.mp3"))
    path = tmp_path / meta.id / "meta.json"
    path.write_bytes(path.read_bytes().decode("utf-8").encode("cp1252"))
    assert lib.meta(meta.id).title == "Señal"
    # The next write turns it into UTF-8.
    lib.update(meta.id, artist="Pinto Picasso")
    assert "Señal".encode("utf-8") in path.read_bytes()
