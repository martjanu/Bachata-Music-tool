"""Allow `python -m bachata`, which avoids the generated bachata.exe launcher.

On Windows, Smart App Control blocks that unsigned launcher; going through
python.exe directly works around it. See start.bat in the repo root.
"""

from .app import main

main()
