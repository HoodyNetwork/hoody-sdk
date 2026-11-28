// The language flag in the terminal: no picture. The compact mark is the short code alone ("FR").
import type * as Web from './LanguageFlag';
import { languageCode } from '../lang';

export const LANGUAGE_FLAG_ART: typeof Web.LANGUAGE_FLAG_ART = [];

export const LanguageFlag: typeof Web.LanguageFlag = () => null;

export const LanguageMark: typeof Web.LanguageMark = ({ tag }) => languageCode(tag);
