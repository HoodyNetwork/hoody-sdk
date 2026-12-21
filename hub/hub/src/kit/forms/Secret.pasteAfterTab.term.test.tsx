// A paste in the SAME read as a Tab belongs to the field Tab reached, on a page and inside a layer. Today it does not (the
// terminal burst class): the multiline SecretInput (a private key) takes a paste by its last render's focus, so Tab from
// it to a passphrase field and a paste at once reach the key; Tab into it and a paste at once lose the paste. Asking the
// focus store when the paste arrives needs the engine focus in step with the store, which only an ordered input model for
// keys, pastes and clicks gives safely. Shape: Host name (TextField), Private key (multiline SecretInput, no Show),
// Passphrase.
import { test } from 'bun:test';

test.todo('one read: Tab from Host into the multiline private key, then a paste: the key gets it, Host and Passphrase do not (page and layer)');
test.todo('one read: Tab from the multiline private key to Passphrase, then a paste: only Passphrase gets it, the key keeps its text (page and layer)');
