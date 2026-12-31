// The picker forms' focus in a terminal: the window they open in puts the focus on the first control and keeps it inside, so the
// form itself moves nothing. The web's module reads the page's own elements, which a terminal does not have.
import type * as Web from './formFocus';

const QUIET: Web.FormFocus = { ref: () => undefined, onFocus: () => undefined, onBlur: () => undefined };

export const useFormFocus: typeof Web.useFormFocus = () => QUIET;
