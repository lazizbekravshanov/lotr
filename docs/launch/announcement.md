# The announcement and the launch checklist

A draft thread for the owner to post on X, and the steps that come before it. Nothing here has been posted, and
nobody has been contacted.

## The post

Four posts, for the owner to edit and post as one thread.

- Each post fits X's 280 characters. X counts every link as 23 characters, however long it is.
  `tests/test_launch.py` (class `Announcement`) counts the same way, so run
  `uv run python -m unittest tests.test_launch -v` after an edit. Write each link in full, with `https://`: X also
  links a bare address such as `karpathy.ai/usaciv` and counts it as 23, which the test cannot see.
- The posts name Andrej Karpathy without tagging him. Writing `@karpathy` notifies him; dropping the `@` credits him
  without a ping. To tag him, write `(@karpathy)` after his name in post 1, which brings it to 258 characters.
  Whether to tag him is still open (step 1 of "Before launch").
- Post 1 carries the site's link, so X shows the social card under it (`web/og-image.png`, rendered in step 3).
- Post 2 quotes the map's own reasons for two names (`web/data/legendarium.json`). No post names any of the three
  places whose names are being changed.
- The numbers in post 3 come from the data: 31 sources (`web/data/sources.json`), 524 metro and micro areas
  (`web/data/cities.json`) and 15 realms (`web/data/legendarium.json`).

### Post 1

```text
I made The Reunited States: the real United States and its public data, recast as a map of legend. Inspired by Tolkien, and built on usaciv by Andrej Karpathy.

Every state and every renamed city says why it has its name.

https://www.lazizbek.us/lotr
```

### Post 2

```text
Some of the names, and why:

Indianapolis is Bree, the crossroads town. The Prancing Pony is a team called the Colts.

Washington is Minas Tirith, the White City. The Monument is the Tower of Ecthelion.

One switch brings back the real names.
```

### Post 3

```text
usaciv is open source, under the MIT licence: https://karpathy.ai/usaciv

This map keeps its land, hex grid and data: 31 public sources and 524 metro and micro areas. It adds 15 realms made of whole states, and the names. The numbers never change.
```

### Post 4

```text
An unofficial, non-commercial fan project, not affiliated with or endorsed by the Tolkien Estate, Middle-earth Enterprises, Warner Bros., New Line Cinema or Amazon. It is free, with no ads. All the art is original and drawn in code.

Source: https://github.com/lazizbekravshanov/lotr
```

## Before launch

One box per step; tick each when it is done. The steps run in order. The original session does steps 2 to 8, and
the owner posts in step 9.

### 1. Settled by the owner on 2026-11-30

- [x] The public name is "The Reunited States" (`SITE.name` in `web/js/site.js`).
- [x] The address: people type and see `lazizbek.us/lotr`; the canonical form is `https://www.lazizbek.us/lotr`
  (`SITE.url`), the form the owner's site settles on after its apex-to-www 307 and its slash-stripping 308. It is a
  path on the owner's own site, the Vercel project `lazizbek-dev`, which will proxy `/lotr` and `/lotr/:path*` to this site's own Vercel project (step 8).
- [x] The three disputed names become neutral landform names. The names session does this, and step 2 merges it.
- [ ] Still open: whether the post tags usaciv's author. See the notes under "The post".

### 2. Merge the branches

The original session merges; the owner allowed it to merge reviewed branches into `design/look`. Merge in this
order, and run all four gates after each merge.

- [ ] Look finished on `design/look`, with its banners and realm borders merged in.
- [ ] Land merged (`claude/land-9f8403`).
- [ ] The names swap merged (`claude/landform-names-3ba5e3` on 2026-11-30): the three disputed names are landform
  names.
- [ ] This branch merged (`claude/launch-6200d6`).

Merge conflicts to expect:

- `banners` and Land each conflict with `design/look` on the `CASE_FILES` declaration in
  `web/dev/selftest.run.js`: resolve by joining the lists.
- The names swap and Land conflict on the generated `web/data/legendarium.json`: rebuild it with
  `uv run python -m pipeline build legendarium` instead of merging it by hand.

The four gates, with the merged checkout served by `uv run python -m pipeline serve --port <port>` and `$OUT` a
scratch folder outside the repository:

```bash
uv run python -m unittest discover -s tests   # all pass
uv run python -m pipeline check               # 0 fail
node web/dev/selftest.mjs                     # 0 failed
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu --no-first-run \
  --user-data-dir="$OUT/chrome" --virtual-time-budget=120000 \
  --dump-dom "http://127.0.0.1:<port>/dev/apptest.html" | grep -o '[0-9]* passed, [0-9]* failed'   # 0 failed
```

### 3. Render the card and the tab icon

- [ ] Run Task 8 of `docs/superpowers/plans/2026-11-30-launch.md`, "Render the social card and the tab icon", on
  the merged checkout. With the checkout served, `node web/dev/card.mjs --base http://127.0.0.1:<port> --out web`
  writes `web/og-image.png` (1200×630) and `web/icon.png` (180×180). Task 8 then replaces the head's
  `data:image/svg+xml` favicon line with the two lines that point at `icon.png`. If the script skips the icon,
  Look's brand glyph (Look's Task 9) is not merged: stop there.

### 4. Preflight

- [ ] `LAUNCH=1 uv run python -m unittest tests.test_launch -v` passes with nothing skipped. Without `LAUNCH=1`,
  its three launch tests (the address, the card and the tab icon) are skipped.

### 5. The subpath check

- [ ] On the merged checkout, repeat Task 2 step 5 of the launch plan. A scratch server, outside the repository and
  never committed, serves `web/` under `/lotr/` on port 8786 and answers `/lotr` itself with `index.html`, with no
  redirect, as the owner's proxy will. `/lotr` and `/lotr/` both load fully: no request fails and the console shows
  no errors, apart from the stray root requests described under step 8; `__app.extensions` is set,
  `__app.fonts.failed` is `[]`, and the map draws. `/lotr#names=real&state=Texas` shows "Real names" on the Names
  button and Texas's panel open.

### 6. Browser checks

Use the merged checkout under `/lotr` (step 5's server). A phone that cannot reach this machine can use the preview
deployment from step 8 instead.

- [ ] iPhone, Safari, at 375×812
- [ ] Android phone, Chrome, at 375×812
- [ ] Desktop Chrome, at 1440×900
- [ ] Desktop Safari, at 1440×900
- [ ] Desktop Firefox, at 1440×900

In each, check:

- the first load and its lettering;
- the Names switch;
- search;
- a City View and an Advisor;
- the Almanac;
- help, then About and credits;
- a downloaded share image in each tongue.

### 7. First-draw budget

- [ ] Measure as in Look's Task 13 step 3 (`docs/superpowers/plans/2026-11-28-look.md`). Serve usaciv at `c447505`
  from a temporary worktree, and the merged checkout under `/lotr` (step 5's server). For each, in a fresh tab,
  record `performance.now()` when `__app.extensions` first exists, and take the median of 5 loads. Load the merged
  site at `/lotr`, without the slash, because that is where visitors land. Expected: its median is at most 1.10
  times usaciv's, on the same machine. Remove the temporary worktree afterwards. Step 8 measures it again after
  the deploy.

### 8. Deploy

Each step needs the owner's yes, and the original session does it.

- [ ] Putting the merged work on `main`, or setting another production branch, is the owner's call and needs their
  yes. Until that push, `origin/main` holds only `LICENSE`, so the help dialog's "see its README" leads to an empty
  repository.
- [ ] Put the merged work on GitHub (`lazizbekravshanov/lotr`, a public repository), on the branch Vercel will build
  for production: `main`, the repository's default branch, or another branch set as the project's production
  branch. The owner chooses which. Post 4's source link opens the repository on `main`.
- [ ] Create a Vercel project for this site from the GitHub repository: static, no build, output `web/`, with the
  root directory at the repository root (`vercel.json` supplies the rest). Take a preview deployment and check it:
  - [ ] the build log shows no install or build step, and Vercel accepted `vercel.json`, including its
    negative-lookahead header source `/((?!fonts/).*)`. If it rejects the empty `buildCommand`, fix the config
    before going further;
  - [ ] `curl -I` shows the cache and `nosniff` headers: `Cache-Control: public, max-age=0, must-revalidate` on
    `/js/main.js`, `Cache-Control: public, max-age=31536000, immutable` on
    `/fonts/eb-garamond/eb-garamond-latin.woff2`, and `X-Content-Type-Options: nosniff` on both. If the preview
    asks for a Vercel sign-in (deployment protection), plain `curl` gets the sign-in instead of the site: use
    `vercel curl`, which gets past it;
  - [ ] `/dev/apptest.html` is a 404.
  - [ ] if `https://<project>.vercel.app/` asks for a sign-in, set the project's Deployment Protection to cover
    previews only, so the production URL the proxy fetches answers openly.
- [ ] In `lazizbek-dev`'s `next.config`, add two rewrites. Nothing else on the owner's site changes.
  - `/lotr` → `https://<project>.vercel.app/`
  - `/lotr/:path*` → `https://<project>.vercel.app/:path*`

  As entries of `rewrites()`:

  ```js
  { source: "/lotr", destination: "https://<project>.vercel.app/" },
  { source: "/lotr/:path*", destination: "https://<project>.vercel.app/:path*" },
  ```

- [ ] Check that `lazizbek-dev`'s `headers()` or middleware add no `Content-Security-Policy` to `/lotr` (a CSP would
  block the inline base script, and the map would not start) and no `Cache-Control` override on `/lotr/*`.
- [ ] Deploy both, then check:
  - [ ] `https://<project>.vercel.app/` answers without a sign-in, because the proxy fetches it;
  - [ ] `https://www.lazizbek.us/lotr` loads fully, and so does `https://www.lazizbek.us/lotr/` (it answers 308
    to `/lotr`);
  - [ ] `https://lazizbek.us/lotr` answers 307 to `https://www.lazizbek.us/lotr`;
  - [ ] `curl -I` on `https://www.lazizbek.us/lotr/js/main.js` and on a font
    (`https://www.lazizbek.us/lotr/fonts/eb-garamond/eb-garamond-latin.woff2`) shows the cache headers through the
    proxy;
  - [ ] `https://www.lazizbek.us/lotr/dev/apptest.html` is a 404;
  - [ ] the first-draw budget of step 7, measured again at `https://www.lazizbek.us/lotr` against usaciv
    (`c447505`) on the same machine. This figure includes the network, and the local usaciv's does not;
  - [ ] an iPhone Safari pass and an Android Chrome pass at `https://lazizbek.us/lotr`.
- [ ] Check the address and the card before posting:
  - [ ] `curl -sS -o /dev/null -w '%{http_code} %{redirect_url}\n' https://www.lazizbek.us/lotr` gives 200 and no
    redirect;
  - [ ] the same on `https://www.lazizbek.us/lotr/og-image.png` gives 200, and `curl -sSI` on it shows
    `content-type: image/png`;
  - [ ] the post's link shows the card in the X composer preview, in Facebook's Sharing Debugger and in LinkedIn's
    Post Inspector, each given `https://www.lazizbek.us/lotr`;
  - [ ] re-run the curl checks after any change to the owner's domain settings, because such a change moves the
    final URL.

A known cost, accepted: on `https://www.lazizbek.us/lotr` (no slash; the owner's Next.js site always strips it),
Chrome's speculative pre-parse requests `css/fonts.css`, `css/style.css`, `css/credits.css`, `js/main.js` and the
display-font preload from `www.lazizbek.us`'s root before the first-in-head base script runs. Each 404s on the owner's
site and is then fetched at `/lotr/`. It is harmless and small. It disappears only if the owner's site keeps the
slash on `/lotr/` (`skipTrailingSlashRedirect` plus middleware), which the owner chose not to do. The same requests
fail on step 5's local server.

### 9. Post

- [ ] The owner posts the thread above from the owner's own account, once the card shows (step 8) and the tag
  question (step 1) is settled. Nobody else posts it.

### Notes

- Not in this launch: the trailer (a new storyboard and an original score); Places, Words, and Time and roads come later as announced updates.
- From Ruling 10 of the launch plan: `uv run python -m pipeline package` still makes `usaciv.zip`, which Vercel does
  not use. If the site is ever hosted from the zip, rename `NAME` in `pipeline/package.py` first.
