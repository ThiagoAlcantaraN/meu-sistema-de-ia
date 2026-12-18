#!/usr/bin/env python3
"""One map per flow (docs/architecture/flows/*.svg), in the same style as v1.svg: only the boxes the
flow touches, arrows numbered in order. The flows below are the example to replace.
Run: docs/architecture/render.sh"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from draw import box, arrow, svg  # also redraws v1, unchanged

OUT = os.path.join(os.path.dirname(__file__), "flows")
os.makedirs(OUT, exist_ok=True)
def save(name, w, h, title, sub, parts):
    open(os.path.join(OUT, name + ".svg"), "w").write(svg(w, h, title, sub, "".join(parts)))

web = lambda x, y, cap=None: box(x, y, "Web app", "write · search notes", "slate", cap, icons=("laptop",))
api = lambda x, y, cap=None: box(x, y, "HTTP API", "API service", "indigo", cap, icons=("terminal",), kind="part")
admin = lambda x, y, cap=None: box(x, y, "Admin API", "API service", "indigo", cap, icons=("terminal",), kind="part")
db = lambda x, y, cap=None: box(x, y, "Postgres", "notes · tags · users", "red", cap, icons=("database",))
files = lambda x, y, cap=None: box(x, y, "Object storage", "uploads/ → files/", "green", cap, icons=("folder",))
queue = lambda x, y, cap=None: box(x, y, "Queue", "one job per note", "orange", cap, icons=("queue",))

# 1. request
save("1-request", 1560, 500, "Flow 1 · Create a note", "The file goes straight to storage; the API only signs the URL, checks the upload and records the note.", [
    web(40, 180), api(460, 180),
    db(880, 60), files(1300, 180), queue(880, 320),
    arrow([(260, 196), (460, 196)], "1. new note · auth", flow="req"),
    arrow([(570, 180), (570, 92), (880, 92)], "2. draft · 6. saved", at=0.6, flow="req"),
    arrow([(460, 228), (260, 228)], "3. signed URL", flow="req"),
    arrow([(150, 270), (150, 440), (1410, 440), (1410, 244)], "4. upload in the background while the user types", at=0.5, flow="req"),
    arrow([(230, 270), (230, 300), (500, 300), (500, 244)], "5. Save", at=0.5, flow="req"),
    arrow([(680, 212), (1300, 212)], "6. check size + real type · move or delete", at=0.5, flow="req"),
    arrow([(640, 244), (640, 352), (880, 352)], "7. summarize(id)", flow="bg"),
])

# 2. background job
save("2-background", 1160, 420, "Flow 2 · Summary and tags", "In the background, so the user never waits; a failed job retries, then lands in the dead-letter queue.", [
    queue(40, 100, "fails → retries, then dead-letter"), box(460, 100, "Job worker", "queue consumer", "indigo", icons=("cpu",), kind="part"),
    box(880, 100, "LLM API", "summary · tags", "teal", icons=("sparkles",), kind="api"),
    files(460, 280), db(880, 280),
    arrow([(260, 132), (460, 132)], "1. deliver", flow="bg"),
    arrow([(540, 164), (540, 280)], "2. read file", flow="bg"),
    arrow([(680, 116), (880, 116)], "3. summarize · 5. tag", flow="bg"),
    arrow([(880, 148), (680, 148)], "4. summary · 6. tags", flow="bg"),
    arrow([(640, 164), (640, 222), (990, 222), (990, 280)], "7. save summary + tags", at=0.6, flow="bg"),
])

# 3. admin
save("3-admin", 1160, 420, "Flow 3 · The team and the agent read", "Same API part for both: single sign-on in the browser, an API token for the agent.", [
    box(40, 80, "Admin", "dashboard", "slate", icons=("user",)),
    box(40, 260, "AI agent", "MCP client", "slate", icons=("claude",)),
    admin(460, 170), db(880, 80), files(880, 260),
    arrow([(260, 112), (360, 112), (360, 186), (460, 186)], "1. SSO", at=0.5, flow="admin"),
    arrow([(260, 292), (360, 292), (360, 218), (460, 218)], "1. MCP · token", at=0.5, flow="admin"),
    arrow([(570, 170), (570, 112), (880, 112)], "2. list · search · tags", at=0.55, flow="admin"),
    arrow([(570, 234), (570, 292), (880, 292)], "3. export · download", at=0.55, flow="admin"),
])

# 4. nightly job
save("4-nightly", 1160, 460, "Flow 4 · Nightly job", "Finishes uploads the browser never confirmed; deletes abandoned drafts after 24 h.", [
    box(40, 190, "Nightly job", "cron · 03:00", "indigo", icons=("clock",), kind="part"),
    db(460, 70), files(460, 310, "drafts kept 24 h"), queue(880, 190),
    arrow([(150, 190), (150, 102), (460, 102)], "1. find stuck · 3. set status", at=0.45, flow="cron"),
    arrow([(150, 254), (150, 342), (460, 342)], "2. complete? move or delete", at=0.6, flow="cron"),
    arrow([(260, 222), (880, 222)], "4. summarize the valid ones", at=0.62, flow="bg"),
])
print("flows ok")
