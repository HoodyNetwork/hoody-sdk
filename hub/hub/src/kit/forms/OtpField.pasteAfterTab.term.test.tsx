// A paste in the SAME read as a Tab belongs to the field Tab reached, on a page and inside a layer. Shape: Email
// (TextField), Code (OtpField, submitOnEnter false), Note (TextField).
import { test } from 'bun:test';

test.todo('one read: Tab from Email into the code, then a paste: the code gets it, Email and Note do not (page and layer)');
test.todo('one read: Tab from the code to Note, then a paste: only Note gets it, the code keeps its digits (page and layer)');
