// A paste in the SAME read as a Tab belongs to the field Tab reached, on a page and inside a layer. Today it does not (the
// terminal burst class): the OtpField takes a paste by its last render's focus, so Tab into it and the code pasted at once
// lose the code; Tab out of it to a field and a paste at once reach the code field. Asking the focus store when the paste
// arrives needs the engine focus in step with the store, which only an ordered input model for keys, pastes and clicks
// gives safely. Shape: Email (TextField), Code (OtpField, submitOnEnter false), Note (TextField).
import { test } from 'bun:test';

test.todo('one read: Tab from Email into the code, then a paste: the code gets it, Email and Note do not (page and layer)');
test.todo('one read: Tab from the code to Note, then a paste: only Note gets it, the code keeps its digits (page and layer)');
