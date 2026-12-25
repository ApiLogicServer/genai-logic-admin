# genai-logic-admin: Test Results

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
