# Rows

Choose the host by what the user does. The row reads in the same order in each host. Import the components and types from `@kit`.

| Job | Host | Stable key | Name and action |
| --- | --- | --- | --- |
| Read or open a short collection | `ItemList` | `items[].id` | `title`, optional accessible `name`, and either `href` or `onOpen` |
| Find, order or act on records | `DataTable` | `getRowId` | Give the main column the record name. Put secondary commands in the row menu. |
| Choose one or more records | `PickerPanel` | `items[].id` | `label`, controlled `value` and `onChange`. Single mode uses radios and multi mode uses checkboxes. |
| Choose a setting with its own fields | `ChoiceCards` | `options[].value` | `name`, a short `line`, and a `detail` outside the radio label |

## Reading order

1. Lead with a mark. Use `leading` or `mark` in an item, `lead` or `icon` in a picker, and `MarkCell` for the table's identity column. Use `CountryFlag` for a country. Keep the name readable without the mark.
2. Put the name in semibold body text. Reserve monospace for literal data. Use `PathField` for an editable path.
3. Describe one state in words. ItemList accepts `status`. Elsewhere use `StatusPill` with the tone and a short word. Its dot is decorative. An icon can replace it. A tag is metadata.
4. Put quiet context in `meta` or the picker's `note`. Supply search-only words through `keywords`. Use `figures` for aligned numeric readings and `aside` for other trailing content.
5. Keep row actions separate from the control that opens the record. The frameless menu keeps the same focus target and touch area. A disabled choice explains why through `disabledReason`.

Group by a stable identity and supply translated labels. Filter before presenting groups. Keep rows, columns and callbacks stable while their inputs are unchanged. Replace arrays when items change so memoized hosts see the update.

## Page composition

Use one `FeaturePlate` above a collection when the page needs a summary. Its `label` names the group even without a visible `title`. Use `identity` for the subject, `items` for labelled readings and `chips` for inclusions. `PlateSentence` keeps a closing mark with its sentence in a terminal. Reserve the primary action for the decision in that region.

## Settings cards

For a short read-only fact use `<SettingRow fact label={label}>` with the value and its actions. Pass an address explanation to `IpInfo` as `note` so Copy and one Details control follow the address. In plain text, `flagged(country, name, address)` keeps a space on each side of the flag. Use `Tag` for a kind such as Hoody CLI.

Put segmented `FilterChips` and a `Button size="toolbar"` in a wrapping `Row justify="between"`. If the chips are outside the table, pass the table a view with an empty `chips` array. Let the card grow with the page. Set `pageSize` and `more: true` in `useDataView`, pass `fill={false}` to `DataTable`, and leave `maxHeight` unset. Give the card a compact `EmptyState`. A current record can use `rowMark` with `'acc'` and a visible state label.

## Checks

Check a narrow pane, long labels, right-to-left order, selection after filtering, and the keyboard route through the name, actions and back. Verify the menu stays reachable on touch and the terminal reads state in words. See the adjacent scenarios for role and focus contracts.
