# HLD and banner

Rules for step 3 of [`SKILL.md`](SKILL.md) when writing the README images in `docs/assets/build.py`. Change the CONFIG block at the top; the layout code below it rarely needs touching. Both pages also render dark with `?theme=dark`.

## HLD (1200×500)

The first look for someone who has never seen the project: what it is made of, nothing more.

- White background. Illustrated devices on the left (laptop, phone) labelled by who uses them (`LEFT`).
- A dashed platform frame with its logo or icon (`PLATFORM`).
- **4–6 tiles** (`TILES`), each 104 px, the role color at 12% with a 50 px colored icon, the same role colors as the LLD.
- Solid gray orthogonal arrows, no labels. Moving a tile means redrawing its arrow paths (marked in the HTML).

## Banner (1280×300, or 364 with a footer)

- A huge title (`NAME`), a two-line subtitle (`TAGLINE`), stack chips (`STACK`, optional logo `STACK_LOGO`).
- On the right, the inputs (`INPUTS`) joined by curves to a sand block (`CORE`), and optionally the client that uses it (`CLIENT`).
- Optional footer (`FOOTER`): avatar, "A project by …", a one-line bio and a stat. Leave it `None` for no footer.
