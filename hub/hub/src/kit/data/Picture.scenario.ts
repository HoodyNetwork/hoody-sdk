// Behaviour contract of Picture (web and terminal): with no address its words are the text a reader meets, and no
// picture is drawn. With an address the web draws the picture (its alt text for a reader) and the terminal its words.
import { scenarios } from '../scenario-types';
import { Picture } from './Picture';

export default [
  scenarios('Picture', Picture, {
    ignored: {
      href: 'a terminal draws no picture and fetches nothing: its words stand in its place',
      alt: 'the picture words for a reader; a terminal shows the caption, which holds them',
      width: 'pixel size of a drawn picture; a terminal draws none',
      height: 'pixel size of a drawn picture; a terminal draws none',
    },
    unsupported: {},
    cases: [
      {
        name: 'no address: its words, and no picture',
        props: { href: null, alt: 'A wide banner', width: 1500, height: 500, caption: 'Picture: A wide banner' },
        steps: [],
        expect: { nodes: [{ target: { text: /Picture: A wide banner/ } }, { target: { role: 'img' }, absent: true }] },
      },
    ],
  }),
];
