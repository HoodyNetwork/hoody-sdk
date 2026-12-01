// How the list screen and New VM lay out their parts where the screen is small. The browser's copy says no to each: a
// window shows the parts as they are. The terminal's copy (shape.term.ts) says yes.

/** "This computer" follows the VM list (or what stands in its place) instead of opening the screen. */
export const HOST_AFTER_LIST = false as boolean;
/** New VM's summary gives what the VM gets as one run of words ("Memory 2 GB · CPUs 2 · …"), not a grid of facts. */
export const SUMMARY_LINE = false as boolean;
