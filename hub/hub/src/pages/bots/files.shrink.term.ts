// A terminal has no canvas, so it makes no smaller picture: a picture within the byte cap goes out as it is (the agent
// takes it within its byte and pixel caps); one over the cap is refused as too large, and the person can attach a smaller
// one (or send it from the web Hub, which shrinks it).
import type * as Web from './files.shrink';

export const shrinkImage: typeof Web.shrinkImage = async () => null;
