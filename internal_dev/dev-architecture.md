# Developer architecture: genai-logic-admin

For AI assistants and developers changing this app. To run it, see [../README.md](../README.md). The code is the reference for
details; this file has what the code does not say: the shape, the reasons, and the traps.

## Status (Dec 25 2026)

- Written from scratch, to replace SRA (`../safrs-react-admin`). **The default for new projects** in releases after 17.07.04 (that release includes
  it, as an option).
- **SRA still ships, as the fallback:** `admin_app: sra` in a project's `admin.yaml` returns to it. Existing projects, with no `admin_app`, stay on SRA.
  The fallback works only while both apps read the same `admin.yaml`, so keep it that way.
- **Known gaps:** derived fields look editable unless the yaml says `readonly: true`; the list search problem in "Traps"; real Windows is not tested yet.
- **Goals and library choices:** "Rewrite: Val's goals" and "Which UI libraries" in the
  [SRA assessment](../../ApiLogicServer-src/internal_dev/react-admin/sra-assessment-2026-12-09.md). In short: today's `admin.yaml` works unedited, rows are
  edited in the list (with lookups), menu items can open a filtered list, and `show_when` and the `home.js` dashboard still work.
- That document also records the first trial's results: which tours passed, and that all 72 gold `admin*.yaml` files are read.

## How it runs

```
browser: /admin-app/index.html
  main.tsx              fetch /ui/admin/admin.yaml (never cached) -> AdminConfig -> login -> App
  App.tsx               one React-admin <Resource> per resource in the yaml, all using the same generic pages
  dataProvider.ts       SAFRS JSON:API at the yaml's api_root
project server
  admin_loader.py       serves this build, and fills in api_root and authentication in the yaml
  LogicBank             runs the rules on every save; a refusal comes back as an error message
```

No code is generated, and nothing is built per project. The app knows a project only through its `admin.yaml` and its data.

| To change | Start in |
|---|---|
| What a yaml setting means, or a new setting | `src/config/adminYaml.ts`: the only file that reads the raw yaml (`home.js` also gets it, as `raw`) |
| `show_when` | `src/config/showWhen.ts` |
| Requests, filters, error messages | `src/data/dataProvider.ts` |
| Login | `src/data/auth.ts` |
| The version on the home page | `version` in `package.json`; `vite.config.ts` adds the commit and build date |
| A field's type, input or display | `src/fields/`: `kinds.ts` decides the type |
| Adding and changing rows in place | `src/grid/RowGrid.tsx`, used by lists and child tabs |
| The help and suggestions panel | `src/help/`: `HelpPanel.tsx`, then `RichTextEditor.tsx`; the server side is `api/api_discovery/page_help.py` (gold: ApiLogicServer-src `prototypes/base`) |
| List views (cards, tree, map) | `viewsOf` in `src/pages/ListPage.tsx`, then the view's own file |

## Decisions, and why

- **One normalized config.** `adminYaml.ts` turns every layout, including the older ones, into one `Resource` shape. Other files never test for yaml variants.
- **A row is saved whole.** One save is one transaction, so the rules see all its columns together. When a rule refuses it, the row stays open
  with what was typed. After a save, everything on the page is read again, because rules change other rows (an Item changes its Order's total).
- **Only changed columns are sent**, plus `S_CheckSum` when the server sent one (optimistic locking).
- **`show_when` is parsed, not `eval`ed.** One syntax for fields and actions. An expression it cannot read shows the field and warns in the console:
  hiding data silently would be worse.
- **Nothing about a project is cached.** SRA's cached `admin.yaml` cost hours when two projects shared `localhost:5656`. Here the browser
  keeps only the user's choices (theme, view), and logins under a key that names the project.
- **Views come from the yaml alone**: every resource has a list and cards (an attribute of type `image` is the picture), a tree needs children of the same resource, a map needs an attribute named
  `Country` on a resource with no parents.
- **Types are learned** from the data when the yaml gives none, since generated files type only a few columns (`kinds.ts`).
- **The map is drawn from data in the build:** no map service, key or internet connection. So it places rows by country, not by city.

- **Help is Markdown, edited as rich text.** TipTap reads and writes Markdown directly, so nothing is converted through HTML. It drops what it does not
  know (a table, an image), so a file it cannot keep whole is shown but not opened for editing (`keepsAll`).
- **The app asks at the start which pages have a panel** (`/page_help`), before it draws one. When the panel appeared later, it moved the page under the
  user's mouse, and clicks were lost.
- **While someone writes in the panel, it stays on their page**, wherever they go in the app. So no "leave without saving?" is needed there.

## Traps

- **`base: "/admin-app/"`** in `vite.config.ts` must match where `admin_loader.py` serves the build.
- **`public/robots.txt` must stay.** `admin_loader.py` looks for that file to recognize an Admin App folder.
- **Several `search` fields:** the server requires the text in ALL of them, so nw's Customer search for "Alfreds" finds nothing. Lookups work around it with
  one request per field; list search needs a server fix in `../ApiLogicServer-src` (`SAFRSBaseX._s_filter`).
- **SAFRS can answer 200 with an `errors` body.** `request` in `dataProvider.ts` checks for it; do not bypass it with a plain `fetch`.
- **Multi-column keys** are joined with `_` (`KEY_DELIMITER`), and SAFRS cannot filter them by a list of ids, so `getMany` sends one request per row.
- **Keycloak uses `responseMode: "query"`**, because the default puts its answer after `#`, where this app keeps its page address.
- **Photos and nw's home page name `localhost:5656`** in the sample's own data, so run nw on that port.
- **HTML from the yaml is trusted** (`info_list`, `info_show`, `home.js`), as in SRA: the project's developer writes it. **Help files and suggestions are not:**
  users write them, so show them only with `toHtml` in `src/help/markdown.ts`, which removes scripts.
- **An open help panel narrows the grids**, so a grid may scroll sideways where it did not before (a browser test failed on that).

## Test

The commands are in the README, "Test". What each covers:

| Test | Covers | Needs |
|---|---|---|
| `npm test` | the yaml, `show_when`, filters, values, Markdown | nothing |
| `npm run typecheck` | types | nothing |
| `playwright test nw` | lists, row editing, menu filters, cards, tree, map | `e2e/start-nw.sh` |
| `playwright test help` | the side panel, nw's help followed step by step, older projects, scripts in help text | `e2e/start-nw.sh`, started again for each run |
| `playwright test readonly` | production: help is shown, nothing can be changed | `EDIT=false e2e/start-nw.sh` |
| `playwright test states` | Keycloak login, action buttons | a fresh scratch copy of `basic_demo_states` on 5656, and the Keycloak container |

- **What to look at by hand, and past results:** `genai-logic-admin-test.md`.
- The Playwright tests run against `build/`, so run `npm run build` first.
- To serve this build, start the scratch project with `APILOGICPROJECT_SRA=<this folder>/build`. Nothing installed changes.
- The tours follow `sra-test-plan.md` (gold: `prototypes/manager/system/ApiLogicServer-Internal-Dev/`). Use it to compare with SRA.
- Port 5656 is shared with BLT and F5. Stop the server when you finish.

## How it ships

- **The build is copied into gold**, in `../ApiLogicServer-src/api_logic_server_cli/create_from_model/genai-logic-admin-build/`, and committed there.
  Its `build-info.txt` names the commit it came from. BLT and the release then package it. Copy it only when Val asks.
- **Commit and push here first**, so the build traces to published source. Replace the whole folder, because file names change with each build.
- **The steps, and how a project picks its Admin App**, are in ApiLogicServer-src's `dev-architecture.md`, "How the Admin App (SRA or GLA) is located".
- **The default for new projects** is `admin_app` in gold's `prototypes/manager/system/style-guide.yaml`.
- BLT does not open the Admin App in a browser: the Playwright tests here are the check.
