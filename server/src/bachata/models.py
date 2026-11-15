from typing import Literal

from pydantic import BaseModel, Field, field_validator

Status = Literal["queued", "ingesting", "separating", "analyzing", "encoding", "ready", "failed"]
SectionType = Literal["intro", "derecho", "majao", "mambo", "break", "outro"]


class Source(BaseModel):
    kind: Literal["file", "youtube"]
    url: str | None = None
    filename: str | None = None


class Stem(BaseModel):
    lane: str  # vocals | guitars | bass | percussion | other
    file: str  # file name inside the track's stems/ folder
    approximate: bool = False  # true for heuristic splits (e.g. güira vs bongó)


class TrackMeta(BaseModel):
    id: str
    title: str
    artist: str | None = None
    source: Source
    duration: float | None = None
    status: Status = "queued"
    progress: float = 0.0  # 0..1 within the whole pipeline
    error: str | None = None
    stems: list[Stem] = Field(default_factory=list)
    created_at: str
    # Goes up each time processing finishes. Stem and peak URLs carry it, because
    # those files are served as immutable and a redo replaces them in place.
    revision: int = 0


class Section(BaseModel):
    type: SectionType
    start: float = Field(ge=0)
    end: float


class Analysis(BaseModel):
    bpm: float
    beats: list[float]  # seconds
    downbeats: list[float]  # seconds, first beat of each 4-beat bar
    one_index: int  # index into `beats` of the first "1" of an 8-count
    sections: list[Section]


class Edits(BaseModel):
    """User corrections. Applied on top of Analysis, never written into it."""

    one_shift: int = 0  # beats to move the "1" by
    sections: list[Section] | None = None  # None = use the detected sections

    @field_validator("sections")
    @classmethod
    def contiguous(cls, sections: list[Section] | None) -> list[Section] | None:
        """Sections must tile the track: each non-empty, each starting where the previous ended."""
        if sections is None:
            return None
        if not sections:
            raise ValueError("at least one section is required")
        for s in sections:
            if s.end <= s.start:
                raise ValueError(f"section {s.type} ends before it starts")
        for a, b in zip(sections, sections[1:]):
            if abs(a.end - b.start) > 1e-3:
                raise ValueError(f"gap or overlap between {a.type} and {b.type} at {a.end:.3f}s")
        return sections
