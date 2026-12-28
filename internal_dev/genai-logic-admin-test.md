# genai-logic-admin: How to Test, and Results

**How to run the tests** is in the [README](../README.md), "Test". This file is what they cover, what to look at by hand, and past results.

## The tour is the test

nw's help (gold: `prototypes/nw/ui/admin/help/`) tells a reader what to do and what they will see. `e2e/help.spec.ts` does what it says. So:

- **When you change the app or nw's data,** run the `help` tests. If one fails, correct the help text or the app.
- **When you add a feature,** add it to nw's help, then add a test that follows it.
- **When you change nw's help,** edit it in the app or in the file. If you change a step, change its test. A test also opens and saves every page's help
  with no edits, and the text must not change. So keep to what the editor keeps: bold, italic, bullets, links.

## Look at by hand

The browser tests do not judge how it looks. Start `e2e/start-nw.sh`, and check:

| Do | Look for |
|---|---|
| Open Customer, then a Customer, then one of its Orders | The panel shows each page's own help. Nothing jumps when a page opens |
| Edit help, and try all four buttons | It looks right as you type, and after you save |
| Suggest a change, then Respond | Reply only, Decline and Accept are clear |
| Make the window narrow | The panel is over the page, and closes |
| Dark mode | The panel and the editor can be read |

## Results: Dec 27 2026, the help and suggestions panel

Not committed at the time. All pass: unit tests, `nw`, `help`, `readonly`, `states`.

- **Found by a repeated test:** the panel appeared a moment after its page, so a click could miss. A test that passes most of the time is worth repeating:
  `npx playwright test nw -g "list: search" --repeat-each=20`. The app now asks at the start which pages have a panel.
- **Found by hand:** a suggestion was answered "no", and stayed Open, because the status was a separate list. Now the buttons are the decision.

## Results: Dec 24 2026

Manual walk of the nw tour, Dec 24 2026: build `d5ccab7`, ApiLogicServer 17.07.02, a scratch copy of `nw_sample`,
Chrome at 1200 x 796. The steps follow `sra-test-plan.md`, Part 1.

**Result:** the app works. One layout bug, found and fixed the same day (below).

## Fixed: the card view icon was absent (wide pages run off the right edge)

On **Employee**, the icon that shows rows as cards could not be seen. It was there, but off screen: the page was wider than
the window, so whatever was at the top right was cut off until you scrolled right. Before the fix:

| Window width | Employee page width | Cards icon |
|---|---|---|
| 1200 | 1437 | off screen (starts at 1329) |
| 1400 | 1437 | visible, but Info (?) is cut off |
| 1600, 1920 | fits | visible |

- **Also affected at 1200:** the Map icon and Add on Customer, and Add on Order.
- **Cause:** react-admin's outer layout does not shrink below the width of its content. `AppLayout.tsx` set `minWidth: 0` on
  the inner content area only.
- **Fix:** `minWidth: 0` on the `Layout` itself too (`src/app/AppLayout.tsx`).
- **Why the tests missed it:** Playwright runs at 1400 wide, where the Cards icon was just visible. `e2e/nw.spec.ts` now also
  checks Employee, Customer, Order and an Order record at 1200. These 4 tests fail on the old build and pass on the new one.

After the fix: 23 unit tests, the type check and all 18 nw browser tests pass.

## Worked

| Area | Checked |
|---|---|
| Pages | home page charts, lists, search, Department tree, info text, dark mode |
| Fields by type | Dues shows for Employee 10, not for Employee 6 |
| Rules, form | Customer ALFKI, Credit Limit 1000: refused, with the rule's message |
| Rules, grid | Order 10643, Quantity 2 to 3: Amount Total 1086 to 1098, no reload. Quantity 1000: refused, with the rule's message |
| Action button | Make Ready shows only when the Order is not Ready, and sets it |
| Security | `u1`: 1 Category. `s1`: 1 Customer, 7 Departments |

## To decide

- Derived fields (Balance, Amount Total) look editable on the edit form. `readonly: true` in `admin.yaml` prevents it.

## Suggested: cards without an image (not built)

Today a list offers cards only when the resource has an attribute of type `image`. Suggest an optional `cards: true` in
`admin.yaml`, for resources that read well as a contact list (Customer, Supplier), with initials in place of the photo:

```yaml
  Customer:
    cards: true
```

- **Not automatic:** without a photo, a card takes more room than a grid row, and has no column sorting or editing in place.
  On a table like Order Detail it would only get in the way.
- **Default unchanged:** an image attribute still offers cards, with no setting.

## Not tested

- By hand: adding and deleting rows, the color theme, the map (the nw browser tests cover these)
- Keycloak, and the action buttons of `basic_demo_states` (Part 2); Part 3
- A side-by-side comparison with SRA

**Test plan note:** it names Order 11079, which is not in a fresh nw database. Clear Ready on another Order instead.
