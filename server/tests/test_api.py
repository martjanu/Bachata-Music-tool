import pytest
from fastapi.testclient import TestClient

from bachata.app import create_app


@pytest.fixture
def client(tmp_path):
    with TestClient(create_app(library_dir=tmp_path, start_worker=False)) as c:
        yield c


def test_upload_creates_queued_track(client, tmp_path):
    r = client.post("/api/tracks", files={"file": ("Song Name.mp3", b"not really audio", "audio/mpeg")})
    assert r.status_code == 200
    track = r.json()
    assert track["title"] == "Song Name"
    assert track["status"] == "queued"
    assert (tmp_path / track["id"] / "upload.mp3").read_bytes() == b"not really audio"
    assert [t["id"] for t in client.get("/api/tracks").json()] == [track["id"]]


def test_from_url_validates_scheme(client):
    assert client.post("/api/tracks/from-url", json={"url": "file:///etc/passwd"}).status_code == 422
    assert client.post("/api/tracks/from-url", json={"url": "https://youtu.be/x"}).json()["source"]["kind"] == "youtube"


def test_edits_round_trip(client):
    tid = client.post("/api/tracks/from-url", json={"url": "https://youtu.be/x"}).json()["id"]
    assert client.get(f"/api/tracks/{tid}/analysis").json() == {"analysis": None, "edits": {"one_shift": 0, "sections": None}}
    client.put(f"/api/tracks/{tid}/edits", json={"one_shift": 2})
    assert client.get(f"/api/tracks/{tid}/analysis").json()["edits"]["one_shift"] == 2


def test_files_are_restricted(client, tmp_path):
    tid = client.post("/api/tracks/from-url", json={"url": "https://youtu.be/x"}).json()["id"]
    (tmp_path / tid / "stems" / "bass.opus").write_bytes(b"opus")
    assert client.get(f"/api/tracks/{tid}/files/stems/bass.opus").content == b"opus"
    assert client.get(f"/api/tracks/{tid}/files/meta.json").status_code == 404
    assert client.get(f"/api/tracks/{tid}/files/../../etc/passwd").status_code == 404


def test_unknown_and_malformed_ids_404(client):
    assert client.get("/api/tracks/000000000000").status_code == 404
    assert client.get("/api/tracks/..").status_code == 404


def test_section_edits_are_validated(client):
    tid = client.post("/api/tracks/from-url", json={"url": "https://youtu.be/x"}).json()["id"]
    good = [{"type": "intro", "start": 0, "end": 10}, {"type": "break", "start": 10, "end": 20}]
    assert client.put(f"/api/tracks/{tid}/edits", json={"sections": good}).status_code == 200
    assert client.get(f"/api/tracks/{tid}/analysis").json()["edits"]["sections"][1]["type"] == "break"

    gap = [{"type": "intro", "start": 0, "end": 10}, {"type": "mambo", "start": 12, "end": 20}]
    backwards = [{"type": "intro", "start": 5, "end": 2}]
    for bad in (gap, backwards, [], [{"type": "chorus", "start": 0, "end": 1}]):
        assert client.put(f"/api/tracks/{tid}/edits", json={"sections": bad}).status_code == 422

    assert client.put(f"/api/tracks/{tid}/edits", json={"sections": None}).json()["sections"] is None


def test_ready_track_can_be_redone_but_a_running_one_cannot(client, tmp_path):
    from bachata.library import Library

    tid = client.post("/api/tracks/from-url", json={"url": "https://youtu.be/x"}).json()["id"]
    assert client.get(f"/api/tracks/{tid}").json()["revision"] == 0
    assert client.post(f"/api/tracks/{tid}/retry").status_code == 409  # still queued
    Library(tmp_path).update(tid, status="ready", revision=1)
    redo = client.post(f"/api/tracks/{tid}/retry")
    assert redo.status_code == 200
    assert redo.json()["status"] == "queued"
    assert redo.json()["revision"] == 1
