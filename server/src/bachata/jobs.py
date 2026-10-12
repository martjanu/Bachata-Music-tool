"""One background thread that processes tracks one at a time.

A single worker keeps GPU memory predictable and is plenty for one person.
"""

import logging
import queue
import re
import threading
import traceback

from .library import Library

log = logging.getLogger(__name__)
ANSI = re.compile(r"\x1b\[[0-9;]*m")


class JobRunner:
    def __init__(self, lib: Library):
        self.lib = lib
        self._queue: queue.Queue[str] = queue.Queue()
        self._thread = threading.Thread(target=self._run, name="bachata-worker", daemon=True)

    def start(self) -> None:
        self._thread.start()
        # Re-queue anything a previous run left half done.
        for meta in reversed(self.lib.list()):
            if meta.status not in ("ready", "failed"):
                self.enqueue(meta.id)

    def enqueue(self, track_id: str) -> None:
        self._queue.put(track_id)

    def _run(self) -> None:
        from .process import process  # heavy imports stay off the API startup path

        while True:
            track_id = self._queue.get()
            try:
                process(self.lib, track_id)
            except KeyError:
                pass  # deleted while queued
            except Exception as e:
                log.error("processing %s failed:\n%s", track_id, traceback.format_exc())
                try:
                    self.lib.update(track_id, status="failed", error=ANSI.sub("", str(e)) or type(e).__name__)
                except KeyError:
                    pass
