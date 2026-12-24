// A paste in the SAME read as a Tab belongs to the field Tab reached, on a page and inside a layer. Shape: Host name
// (TextField), Private key (multiline SecretInput, no Show), Passphrase.
import { test } from 'bun:test';

test.todo('one read: Tab from Host into the multiline private key, then a paste: the key gets it, Host and Passphrase do not (page and layer)');
test.todo('one read: Tab from the multiline private key to Passphrase, then a paste: only Passphrase gets it, the key keeps its text (page and layer)');
