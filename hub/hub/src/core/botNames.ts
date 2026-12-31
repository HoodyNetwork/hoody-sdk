// botNames.ts: a suggested name for a new Bot, one single word ("Dylan", "Xbot", "Rocket"). A computer keeps its three
// words (names.ts), so a name alone tells a Bot from a computer. No DOM, no network.
//
// The words: 3 to 9 letters, A to Z only, the first one large; a Bot's id is the same word in small letters. No film figure,
// brand or other assistant, no word that is rude in a language of the Hub, none that names a task, none of the sample Bots
// and computers, none of the words of a computer's name. The same in every language: a name is not translated.

import { pick, secure, type Rand } from './names';

const words = (s: string): string[] => s.trim().split(/\s+/);

/** First names from many countries. */
const PEOPLE = words(`
  Dylan Mila Kenji Noor Otto Zara Hugo Nina Omar Yuki Lars Ingrid Mateo Lucia Bruno Priya Arjun Rohan Kavya Ravi Emre Elif
  Deniz Selin Kerem Layla Samir Karim Yasmin Tariq Nadia Farid Salma Idris Zayn Dewi Budi Bayu Indra Haru Aiko Hana Mei Jun
  Minho Freya Astrid Soren Nils Sven Diego Carmen Pablo Elena Sofia Rafael Thiago Caio Livia Renata Marta Paolo Chiara Enzo
  Luca Giulia Matteo Margot Lucien Elodie Greta Frida Emil Felix Oscar Hazel Holly Owen Riley Casey Quinn Avery Toby Miles
  Wesley Nolan Tessa Naomi Phoebe Stella Edgar Arthur Henry Oliver Ruben Simon Adrian Kwame Zuri Amani Thabo Imani Ayo Nia
  Olga Katya Mira Milan Zoran Jana Pavel Tomas Marek Kasia Kaya Talia Nayeli Leilani Koa Theo Milo Kai Maya Juno Kofi Femi
  Anika Sasha Misha Tolga Ines Clara Elio Ezra Yara Joana Aaron Megan Finn Maeve Nora Aksel Alma Vera Marco Silvia Teresa
  Camila
  Aliya Amos Andrei Angus Anouk Aram Arno Axel Ayaan Ayla Bastian Beatrix Bence Bianca Birna Caleb Callum Carys
  Cecilia Cedric Cillian Connor Cyrus Daria Dariush Delia Derya Diana Dimitri Dohyun Edwin Einar Eitan Eleni Elias
  Emma Emrys Erik Esma Esteban Ethan Eugene Ewan Fabio Farah Fergus Fiona Flora Florian Gabriel Georgia Gianni Goran Gwen
  Hanako Harriet Helena Henrik Hiro Iker Imran Ioana Irina Isla Itzel Jacob Jamal Janek Jesper Jiahao Jiwoo Joel Jonas
  Kamau Karin Keiko Khalil Khoa Kian Kirsten Kwesi Lara Laszlo Leif Lena Leonie Lerato Levan Liam Lihua Linh Lorenzo Lydia
  Magnus Makena Malia Malik Marcel Marius Mathilda Mayra Meilin Mikael Minh Mirko Moritz Murat Nahuel Nalani Naoki Narek
  Natalia Ngozi Niran Olivia Orhan Orla Parisa Pedro Petra Rachel Ramiro Rosalie Rowan Sabine Salim Santiago Sarah Seojun
  Sergio Shirin Shreya Sigrid Sipho Somchai Sonja Stavros Stefan Suresh Tadeo Takoda Takumi Tamar Tanvi Teodor Tilda Timur
  Tobias Tunde Ulrik Valentin Vasco Victor Vikram Vincent Willem Xavier Ximena Yannick Yifan Yuna Yusuf Zanele Zeynep Zola
  Zoltan`);

/** Invented names for a robot. */
const ROBOTS = words(`
  Xbot Bitsy Sparky Bolty Zappy Botto Cogwin Blip Zigbot Robix Botsy Mecho Servo Gyro Dynamo Volty Quanta
  Zetabot Tinbot Sprocket Cogster Cogbot Gearbot Boltbot Zoomy Jolty Cosmobot Lunabot Starbot Skybot Zenbot Rexbot
  Hexbot Octobot Dexbot Ziggy Zippy Fizzy Whizbot Rivet Piston Zorbo Orby Bipbop
  Beepster Bitbop Blipper Boltwin Boxy Buzzle Chirpy Chugger Clicky Clinker Cogsley Doodle Duobot Dynabot Fidget Flicker
  Flipbot Fusebot Geary Gizbot Glowbot Grippy Hopbot Jinglebot Joybot Jumpy Lugnut Magbot Minibot Moonbot Neonbot
  Pingbot Plugsy Primo Pulsebot Quipbot Radbot Ringbot Robina Robotto Rollbot Sparkbot Spinbot Springy Steambot Sunbot
  Tapbot Techno Tocky Twisty Voltbot Wattbot Wheely Whirlbot Wingbot Wobble Zapbot Zingbot Zingy Zipbot`);

/** Single words with a good or a funny sound. */
const STRONG = words(`
  Rocket Ranger Pixel Meteor Quasar Pulsar Cosmos Nebula Zenith Apex Summit Everest Titan Thunder Storm Blaze Flint Onyx
  Basalt Quartz Topaz Canyon River Glacier Tundra Vortex Phoenix Dragon Viking Samurai Ninja Knight Voyager Pioneer Nomad
  Archer Lightning Compass Anchor Beacon Lantern Magnet Radar Rover Racer Drifter Glider Orbit Apollo Zeus Odin Hera Athena
  Artemis Vega Sirius Rigel Altair Polaris Castor Cygnus Lyra Andromeda Oberon Kepler Galileo Newton Domino Puzzle Tango
  Rumba Samba Disco Jazz Banjo Bongo Cello Maestro Mango Waffle Pickle Noodle Biscuit Mochi Truffle Pretzel Peanut Popcorn
  Cashew Toffee
  Acorn Aurora Avocado Bagel Bamboo Banana Bingo Bonfire Boomerang Breeze Brownie Burrito Cactus Caramel Cascade Champion
  Churro Cinnamon Clover Coconut Copper Crouton Crumble Crystal Cupcake Daybreak Donut Dumpling Eclair Equinox Falafel
  Feather Fiddle Flute Fortune Galleon Geyser Gravity Guitar Gumbo Gumdrop Hazelnut Hickory Horizon Iceberg Icicle Igloo
  Javelin Jellybean Jubilee Jungle Kazoo Ketchup Kiwi Lagoon Lasagna Legend Lemonade Limerick Lotus Macaron Mambo Mammoth
  Marble Marimba Marzipan Meadow Melody Midnight Moonbeam Mosaic Mountain Mustard Nectar Nugget Nutmeg Oatmeal Oboe Odyssey
  Omelet Opal Orchid Origami Paladin Pancake Paprika Parsley Pebble Pesto Picnic Pistachio Pixie Plasma Polka Potato
  Pudding Pumpkin Pyramid Radish Rainbow Ravioli Riddle Saffron Sapphire Satellite Saturn Savanna Sequoia Shadow Shamrock
  Skipper Snowball Sonata Spaghetti Sprout Stardust Strudel Sunbeam Sunrise Sushi Taco Teapot Telescope Tempo Thimble
  Thistle Tofu Tomato Treasure Tulip Turbo Turnip Tuxedo Ukulele Vanilla Velvet Venus Violin Volcano Waltz Wasabi Windmill
  Wonder Yodel Yonder Zigzag Zinnia Zodiac Zucchini`);

export const BOT_NAMES: readonly string[] = Object.freeze([...PEOPLE, ...ROBOTS, ...STRONG]);

/** Only once every single name is taken: "Dylan Two". Words, never digits. */
const SECOND = ['Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'] as const;

const idOf = (name: string): string => name.toLowerCase().replace(' ', '-');

/**
 * A name for a new Bot. `takenIds`: the ids of the Bots it must not share its id with; `last`: the name shown now, which
 * is not offered again. '' without a secure random source (as suggestName) or when nothing is free.
 */
export function suggestBotName(takenIds: readonly string[] = [], last = '', rand: Rand = secure): string {
  const taken = new Set(takenIds);
  const free = (names: readonly string[]): string[] => names.filter((n) => n !== last && !taken.has(idOf(n)));
  const single = free(BOT_NAMES);
  if (single.length > 0) return pick(single, rand) ?? '';
  for (const word of SECOND) {
    const two = free(BOT_NAMES.map((n) => `${n} ${word}`));
    if (two.length > 0) return pick(two, rand) ?? '';
  }
  return '';
}
