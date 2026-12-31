// The picture at the end of "You're on the list for a free server" (GetServer.tsx). Its name stands here and nowhere else.
import { Illustration } from '@kit/illus/Illustration';

/** A wide drawing: 330 by 150 on the page (illusSize makes a wide one less high than `px`). */
export function WaitPicture() {
  return <Illustration name="waitinglist" px={264} />;
}
