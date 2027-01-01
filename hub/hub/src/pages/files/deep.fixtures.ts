// Two folders far down, for the fixtures and the tests: one many folders deep, which the Hub opens like any other, and one whose
// path is almost as long as a computer can name (4,096 bytes), below which a name can be too long.

/** 25 folders, one in the other; names of every kind among those past the eighth. */
export const DEEP = ['srv', 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'with space', 'has#hash', 'ملفات', ...Array.from({ length: 13 }, (_, i) => `n${i + 13}`)];
export const DEEP_DIR = '/' + DEEP.join('/');

/** 17 folders with a path of 4,080 bytes: a name of 15 characters in it still fits, one of 16 does not. */
export const LONG_DIR = '/' + [...Array.from({ length: 16 }, () => 'x'.repeat(240)), 'y'.repeat(224)].join('/');
export const TOO_LONG_NAME = 'z'.repeat(16);
