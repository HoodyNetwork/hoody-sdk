# Rows

Choose the host by what the user does. The row reads in the same order in each host. Import the components and types from `@kit`.

| Job | Host | Stable key | Name and action |
| --- | --- | --- | --- |
| Read or open a short collection | `ItemList` | `items[].id` | `title`, optional accessible `name`, and either `href` or `onOpen` |
| Find, order or act on records | `DataTable` | `getRowId` | Give the main column the record name. Put secondary commands in the row menu. |
| List a few computers on a card | `ComputerRows` | `computers[].id` | `name`, `state` and, with a page to open, `href`. A menu or picker that draws its own rows takes `ComputerLetter` and `ComputerStatePill`, and shows the server's name. |
| Choose one or more records | `PickerPanel` | `items[].id` | `label`, controlled `value` and `onChange`. Single mode uses radios and multi mode uses checkboxes. |
| Choose a setting with its own fields | `ChoiceCards` | `options[].value` | `name`, a short `line`, and a `detail` outside the radio label |
| Choose where something will be, once and for good | `PlaceChoice` | `places[].value` | `question`, then every place in view: `name`, `country`, and `full` for one with no room. With only one place, say it with `PlaceFact` |

## Reading order

1. Give a sign beside words to `SignText` or the `sign` prop of `Tag`, `RowNote` or `Heading`, keeping the words readable on their own. Use `pixel`, `icon` or `monogram` in a section menu, `leading` or `mark` in an item, `lead` or `icon` in a picker and `MarkCell mark=` in a table’s identity column.
2. Put the name in semibold body text. Reserve monospace for literal data. Use `PathField` for an editable path.
3. Describe one state in words. ItemList accepts `status`. Elsewhere use `StatusPill` with the tone and a short word. Its dot is decorative. An icon can replace it. A tag is metadata.
4. Put quiet context in `meta` or the picker's `note`. Supply search-only words through `keywords`. Use `figures` for aligned numeric readings and `aside` for other trailing content.
5. Keep row actions separate from the control that opens the record. The frameless menu keeps the same focus target and touch area. A disabled choice explains why through `disabledReason`.

Group by a stable identity and supply translated labels. Filter before presenting groups. Keep rows, columns and callbacks stable while their inputs are unchanged. Replace arrays when items change so memoized hosts see the update.

## Messages

A list of messages (Email, Notifications, Support, Logs) takes its columns from `messageColumns`. The first line is the subject, the second says who or what, the time stands at the end. A list that draws its own rows uses `MessageRowBody`.

A dot and a bold subject mean unread and nothing else. State any other status in words, in `marks`. Leave `unread` out for a list without read states, such as Logs. Pass `rowMark={(row) => messageRowMark(row.unread)}` so a terminal draws the dot too.

A row the person opens keeps its place. Never group or sort by read state. When a filter would remove an opened row, put it back with `keepOpened`.

A row never changes its height when it is opened. Give a row action `onPoint` to show it as a word under the pointer and with the keyboard focus, on a place every row keeps free; it stays in the row's menu. Set `menuRoom` where some rows have no menu, so all buttons end on one line. Beside an open message, put its actions in the message's own header.

Pass `beside` for that narrow list, so every row has two lines. The title keeps to one line with the time at its end. `line` is a `MessageLineFit`: `gives` is cut first, `keeps` is never cut (a sender's address, a status), `rest` fills the room that is left.

Pass `markAll={{ count, onPress }}` to the table and it draws "Mark all read" with the number, at the end of its toolbar while there is something unread. `count` is every message the press marks. When a search or a filter hides some of them, pass a `label` that names the scope. The press is given the rows this page of the list draws: where marking can't be undone, ask first when an unread one is on another page, in a collapsed group or inside a folded row.

## Page composition

Use one `FeaturePlate` above a collection when the page needs a summary. Its `label` names the group even without a visible `title`. Use `identity` for the subject, `items` for labelled readings and `chips` for inclusions. `PlateSentence` keeps a closing mark with its sentence in a terminal. Reserve the primary action for the decision in that region.

## Settings cards

For a short read-only fact use `<SettingRow fact label={label}>` with the value and its actions. Pass an address explanation to `IpInfo` as `note` so Copy and one Details control follow the address. In plain text, `flagged(country, name, address)` keeps a space on each side of the flag. Use `Tag` for a kind such as Hoody CLI.

Put segmented `FilterChips` and a `Button size="toolbar"` in a wrapping `Row justify="between"`. If the chips are outside the table, pass the table a view with an empty `chips` array. Let the card grow with the page. Set `pageSize` and `more: true` in `useDataView`, pass `fill={false}` to `DataTable`, and leave `maxHeight` unset. Give the card a compact `EmptyState`. A current record can use `rowMark` with `'acc'` and a visible state label.

## Purchases

Anything that takes money from the wallet reads in one order: `PurchaseItem` (what you buy), the page's own choices (`PlaceChoice` first when a place is chosen, any other in a `FormSection` with its title), `PurchasePay` (the price now, what it is for and where, what comes later, the wallet before and after), then the agreement. While the button waits for the box or for money, `ReasonLine` in the footer says so and leads there. The button says what it buys and for how much. After the press, `PurchaseDone` only for an answer that says it went through, and `OutcomeBanner` for a refusal and for an answer that may have gone through.

Pass amounts as the API gave them, already formatted. Leave out `wallet.after` when it isn't known for sure, and the whole `wallet` when the price answer has no amounts. Name a place only when an answer names it.

## Checks

Check a narrow pane, long labels, right-to-left order, selection after filtering, and the keyboard route through the name, actions and back. Verify the menu stays reachable on touch and the terminal reads state in words. See the adjacent scenarios for role and focus contracts.
