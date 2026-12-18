# arch-maps

Architecture maps drawn by a script, so they stay in sync with the system: an **LLD** with every piece, **one map per flow** with numbered arrows, a simple **HLD** and a README **banner**. Each render is checked image by image.

```txt
/arch-maps            # all of them
/arch-maps flows      # or one kind: lld | flows | hld | banner
```

Output: `docs/architecture/v1.png`, `docs/architecture/flows/*.png`, `docs/assets/hld-light.png`, `docs/assets/banner.png`.

**Needs** Python 3 and Google Chrome (headless render; set `CHROME` if it is not in the default macOS path).

<img src="../../../docs/assets/example-arch-maps.png" alt="LLD of a notes app: users and team on the left, the API service's parts in the middle, queue, LLM API, Postgres and object storage on the right, one color per flow" width="720">

<sub>The template's example, before you replace it with your system.</sub>
