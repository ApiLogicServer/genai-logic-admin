# genai-logic-admin

The Admin App for GenAI-Logic ("GLA"). It builds a multi-table app at run time from a project's `ui/admin/admin.yaml`. React 19, React-admin 5, MUI 9, MUI X Data Grid, Vite.

## Status

**New, and the default for new projects** in GenAI-Logic releases after 17.07.04. Existing projects stay on the earlier Admin App
(safrs-react-admin, "SRA") until you change them.

**SRA is still included, as a fallback.** Both apps read the same `admin.yaml`, so you can switch either way without changing your application.
To go back to SRA, set this in the project's `ui/admin/admin.yaml`, and refresh the browser:

```yaml
settings:
  style_guide:
    admin_app: sra    # or gla
```

To set it for all new projects, or with an environment variable, see
[Choose the Admin App](https://apilogicserver.github.io/Docs/Admin-Customization/#choose-the-admin-app).

## Run your own build

GenAI-Logic includes a build of this app, so you need this only to change it. It serves from any project, with no change to the project:

```bash
npm install && npm run build
cd <project>
APILOGICPROJECT_SRA=<path to this folder>/build python api_logic_server_run.py
```

For development, start a project as usual, then `npm run dev` here and open http://localhost:5173/admin-app/. Another
address for the project: `ADMIN_SERVER=http://localhost:5657 npm run dev`.

## What is new

- **Rows are added and changed in the grid**, on lists and on a record's child tabs, with lookups. One save per row. If a
  rule refuses it, the row stays open with the rule's message. `Add` opens the full form when a required field is not a column.
- **Menu filters**: a menu item that opens a filtered list.
- **Views**, offered when the yaml supports them: cards (an attribute of type `image`), a tree (a resource with children of its
  own kind), a map (an attribute named `Country`; drawn from data in the build, with no map service).
- One page to read, edit and add a record; parent preview; column chooser and filters; dark mode; a warning before losing edits.
- `admin.yaml` is read on every start and never cached, and logins are kept per project.

## Version

The home page shows it, at the top right: the version, the commit it was built from, and the build date. To change the version, run
`npm version <new version> --no-git-tag-version`, commit, then build. A build from uncommitted source says so.

## admin.yaml: two optional additions

SRA ignores both, so a file that uses them works in either app.

```yaml
  Order:
    menu_filters:
    - label: Orders not Shipped
      filter: {ShippedDate: null}          # empty
    - label: Large Orders
      filter: {AmountTotal: {gt: 5000}}    # eq ne gt ge lt le ilike; a list means any of
    attributes:
    - name: AmountTotal
      readonly: true                       # shown, never typed in
```

`show_when` takes one syntax for fields and actions, without `eval`: `record["any_name"]`, `isInserting`, comparisons, `&&`, `||`, `!`,
and `[...].includes(...)`. Names with underscores work.

## Not supported

If you need one of these, use SRA (see [Status](#status)).

- Custom components named in the yaml (`component`, `user_component`, and page overrides such as `list` or `show`): shown as standard fields
  and pages.
- Tabs for a record's parents (`direction: toone`): the parent's name on the record opens a preview instead.
- `settings.Home` (ApiFab, WebGenAI), choosing several rows to delete at once, and uploading an image (its address is typed in).

**Known limitation:** fields that rules derive (sums, formulas) look editable. The rules still compute them, so a value typed there is ignored.
Set `readonly: true` on the attribute to prevent typing.

## Test

```bash
npm test             # unit tests: the yaml, show_when, data
npm run typecheck
npx playwright test nw       # the nw tour, in Chrome
npx playwright test states   # Keycloak and action buttons
```

The Playwright tests change data. Run each on a **scratch copy** of its sample, on port 5656, serving this build: `samples/nw_sample` (in
17.07.04 or earlier, add the `menu_filters` above to its Order), and `samples/data_modeling/basic_demo_states` (needs the Keycloak container; copy it again before each run).

## Where things are

| Folder | What |
|---|---|
| `src/config` | reads `admin.yaml`; `show_when` |
| `src/data` | the JSON:API client; login |
| `src/fields` | a field's display and input, used by the grid and the pages |
| `src/grid` | the row-editing grid |
| `src/pages` | home, list, record, cards, tree, map |
| `src/app` | layout, menu, themes |
