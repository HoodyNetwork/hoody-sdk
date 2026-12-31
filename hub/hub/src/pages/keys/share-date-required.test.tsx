// Share a realm, Ends "Pick a date and time" with nothing picked yet: Review is off and the reason names the date, not
// only "Fix the limits above first.", while the date field, empty, shows no error. Picking a date clears it.
import { beforeEach, describe, expect, it } from "vitest";
import userEvent from "@testing-library/user-event";
import { renderPage, screen, waitFor, within } from "@app/testing";
import calendarStrings from "@kit/forms/DatePickButton.strings.en.json";
import dtStrings from "@kit/forms/DateTimeField.strings.en.json";
import pickStrings from "@kit/pick/strings.en.json";
import { REALM_A, catalogueFixture, createBodies } from "./fixtures";
import { links } from "./links";
import page from "./page";
import strings from "./strings.en.json";

const open = async () => {
  await renderPage(page, { state: "shared", realm: "all", path: links.shareRealm(REALM_A) });
  return screen.findByRole("dialog", {}, { timeout: 8000 });
};

describe("share: an end date still to pick is named", () => {
  beforeEach(() => {
    createBodies.length = 0;
    catalogueFixture.reset();
  });

  it("says to pick the date, keeps Review off, and frees it once a date and time are in", async () => {
    const d = await open();
    await userEvent.click(await within(d).findByRole("radio", { name: strings["share.endsPick"] }));
    expect(await within(d).findByText(strings["share.whyDate"])).toBeInTheDocument();
    expect(within(d).queryByText(strings["share.whyLimits"])).toBeNull();
    expect(within(d).getByRole("button", { name: strings["share.review"] })).toBeDisabled();
    // The 15th of next month, picked in the field's own window; the time there is 09:00 until it is changed.
    await userEvent.click(within(d).getByText(pickStrings["when.both"]).closest("button")!);
    const pick = within((await screen.findByLabelText(dtStrings["dt.time"])).closest<HTMLElement>("[role=dialog]")!);
    // The calendar adds a second, unseen button of the same name for screen readers.
    await userEvent.click(pick.getAllByRole("button", { name: calendarStrings["datepick.next"] })[0]!);
    await userEvent.click(pick.getAllByText("15").at(-1)!);
    await userEvent.click(pick.getByRole("button", { name: pickStrings["when.set"] }));
    await waitFor(() => expect(within(d).queryByText(strings["share.whyDate"])).toBeNull(), { timeout: 8000 });
    await waitFor(() => expect(within(d).getByRole("button", { name: strings["share.review"] })).toBeEnabled(), { timeout: 8000 });
    expect(createBodies.length).toBe(0);
  }, 30000);
});
