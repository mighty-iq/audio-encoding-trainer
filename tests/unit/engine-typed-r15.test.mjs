// R15 (CONTRACTS-v1.1 §7; RV11-science H1, M2, M3, M7, L1–L5): typed answers commit to one guess per slot. New
// hand-scored cases written from the app's real items (call-sign phrases, Far phrases, Strange sentences, Repair
// keywords, Echo facts, Conversation questions, cast names, Lab sentences; their pools as fixed lists below, so the
// verdicts stay put when the content changes), each judged as a careful person would
// before running the scorer: a second candidate for a word (another option, a word of the slot's pool, another voice's
// word, another number or time, a real sound-alike) is wrong ("two answers: pick one"); harmless extras (function words,
// the question's and the sentence's own words, a repeated word, another detail) are free. Plus the hedging check on
// real generated trials. Run: node tests/unit/run.mjs engine-typed-r15
import { loadEngine } from '../sim/load.mjs';

function real() { const ES = loadEngine({ realData: true }); return ES.data.__fixture ? null : ES; }

// slot builders from the app's real data
function crowdSlots(word, num, mWord = [], mNum = [], V) {
  const wf = {}, nf = {};
  mWord.forEach((w) => { wf[w] = 'masker'; }); mNum.forEach((n) => { nf[n] = 'masker'; });
  const wOpt = [word, ...mWord], nOpt = [num, ...mNum];
  for (const f of ['key', 'lamp', 'shoe']) if (wOpt.length < 4 && !wOpt.includes(f)) { wOpt.push(f); wf[f] = 'random'; }
  for (const f of ['seven', 'three', 'eight']) if (nOpt.length < 4 && !nOpt.includes(f)) { nOpt.push(f); nf[f] = 'number'; }
  return [{ label: 'Word', answer: word, options: wOpt, foils: wf, pool: V.nouns }, { label: 'Number', answer: num, options: nOpt, foils: nf, pool: V.numbers }];
}
const one = (answer, extra = {}) => Object.assign({ answer }, extra);

// Fixed word lists (the build's pools as of 1.1's first content; the R14 data replaces those, so the verdicts here do
// not follow the data): Far and Strange keywords, Repair lost words, Echo's values, Crowd's nouns and numbers.
const FAR_POOL = ['nail', 'cab', 'cap', 'mail', 'grass', 'cone', 'bag', 'fig', 'pig', 'stool', 'school', 'gate', 'lip', 'cake', 'shoe', 'gum', 'rug',
  'hat', 'cat', 'chain', 'train', 'sock', 'floor', 'ring', 'box', 'key', 'lamp', 'cup', 'pen', 'map', 'bell', 'coin'];
const SUS_POOL = ['castle', 'turtle', 'tunnel', 'pencil', 'river', 'wagon', 'dragon', 'garden', 'saddle', 'forest', 'tiger', 'island', 'blanket', 'engine',
  'carpet', 'hammer', 'kettle', 'bottle', 'pumpkin', 'needle', 'candle', 'button', 'ladder', 'mirror'];
const REP_POOL = ['oven', 'stove', 'salt', 'pepper', 'violin', 'mustard', 'ketchup', 'bicycle', 'honey', 'danger', 'sky', 'cake', 'soup', 'chalk',
  'butter', 'apron', 'ocean', 'bucket', 'wedding', 'kite'];
const ECHO_VALUES = {
  name: ['Alex', 'Jamie', 'Sam', 'Charlie', 'Morgan', 'Taylor', 'Casey', 'Jordan', 'Riley', 'Quinn', 'Avery', 'Drew', 'Robin', 'Jesse', 'Ashley', 'Rowan', 'Dana', 'Kerry'],
  place: ['the north gate', 'the side entrance', 'the main hall', 'the old bridge', 'the library steps', 'the corner cafe', 'the bus shelter', 'the car park',
    'the fountain', 'the ticket office', 'the back door', 'the clock tower', 'the bike racks', 'the food court', 'the east exit', 'the boat house', 'the bakery',
    'the post office', 'the market square', 'the river path', 'Ashby', 'Millbrook', 'Fernhill', 'Riverside', 'Elmstead', 'Kingsford', 'Westbury', 'Oakham',
    'Hollybrook', 'Northgate', 'Thornbury', 'Lakeside', 'Elm Road', 'Mill Lane', 'Station Road', 'Park Street', 'Church Walk', 'Hill Avenue', 'Brook Street',
    'Oak Drive', 'Garden Row', 'Bridge Street', 'Market Lane', 'Willow Close'],
  time: ['half past six', 'a quarter to eight', 'ten fifteen', 'seven thirty', 'noon', "nine o'clock", 'twenty past five', 'a quarter past four', "eight o'clock",
    'half past nine', 'ten to three', 'six fifteen', 'two thirty', "five o'clock", 'eleven thirty', 'a quarter to one', 'half past two', 'ten past seven',
    "four o'clock", 'a quarter past nine', 'midnight', 'five to six', 'half past eight', "seven o'clock"],
  day: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
  item: ['the blue folder', 'a torch', 'two folding chairs', 'the spare keys', 'an extension cable', 'the canvas bag', 'some cash', 'your library card',
    'a warm jumper', 'the guest list', 'a phone charger', 'three bottles of water', 'the spiral notebook', 'a picnic blanket', 'the vegetable soup',
    'a cheese sandwich', 'the fish stew', 'a lemon tart', 'the chicken salad', 'a mushroom pizza', 'the pancakes', 'a portion of chips', 'the bean burger',
    'a fruit salad', 'an umbrella', 'the red scarf', 'a sleeping bag', 'the toolbox', 'some snacks', 'the tomato soup', 'a chicken pie', 'the lentil curry',
    'a jacket potato'],
  number: ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'fourteen', 'fifteen', 'sixteen', 'eighteen', 'twenty',
    'twenty-one', 'twenty-four']
};
const NOUNS = ['cat', 'hat', 'bat', 'rat', 'boat', 'coat', 'goat', 'cake', 'lake', 'snake', 'rake', 'mug', 'rug', 'bug', 'jug', 'chair', 'bear', 'pear', 'hair',
  'sock', 'rock', 'lock', 'clock', 'bee', 'tree', 'key', 'knee', 'plane', 'train', 'chain', 'crane', 'car', 'jar', 'star', 'fan', 'pan', 'van', 'can', 'drum',
  'plum', 'fish', 'dish', 'mouse', 'house', 'lamp', 'shoe'];
const NUMBERS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];

export const CASES = () => {
  const V = { nouns: NOUNS, numbers: NUMBERS };
  const farPool = FAR_POOL, susPool = SUS_POOL, repPool = REP_POOL, EV = ECHO_VALUES;
  const far = (a, b, text) => [one(a, { label: 'First word', pool: farPool }), one(b, { label: 'Second word', pool: farPool })];
  const sus = (a, b) => [one(a, { label: 'First word', pool: susPool }), one(b, { label: 'Second word', pool: susPool })];
  const rep = (k, opts) => [one(k, { label: 'Lost word', pool: repPool, options: opts })];
  const echo = (cat, value, q) => [one(value, { label: q, pool: EV[cat], options: [value].concat(EV[cat].filter((x) => x !== value).slice(0, 3)) })];
  const conv = (answer, foils, q) => [one(answer, { label: q, options: [answer, ...foils] })];
  return [
    // ---- Crowd: "Ruby, fish, six." with other voices saying rake/two and mouse/five
    ['crowd', 'fish six', crowdSlots('fish', 'six', ['rake', 'mouse'], ['two', 'five'], V), { sentence: 'Ruby, fish, six.' }, [true, true], 'committed'],
    ['crowd', 'Ruby fish 6', crowdSlots('fish', 'six', ['rake', 'mouse'], ['two', 'five'], V), { sentence: 'Ruby, fish, six.' }, [true, true], 'call sign and digit'],
    ['crowd', 'ruby, fish, six.', crowdSlots('fish', 'six', ['rake', 'mouse'], ['two', 'five'], V), { sentence: 'Ruby, fish, six.' }, [true, true], 'the phrase as said'],
    ['crowd', 'fish rake six', crowdSlots('fish', 'six', ['rake', 'mouse'], ['two', 'five'], V), { sentence: 'Ruby, fish, six.' }, [false, true], 'two words for the word: hedge'],
    ['crowd', 'fish 6 5', crowdSlots('fish', 'six', ['rake', 'mouse'], ['two', 'five'], V), { sentence: 'Ruby, fish, six.' }, [true, false], 'two numbers: hedge'],
    ['crowd', 'fish or mouse, 6 or 2', crowdSlots('fish', 'six', ['rake', 'mouse'], ['two', 'five'], V), { sentence: 'Ruby, fish, six.' }, [false, false], 'hedge on both'],
    ['crowd', 'fish cat six', crowdSlots('fish', 'six', ['rake', 'mouse'], ['two', 'five'], V), { sentence: 'Ruby, fish, six.' }, [false, true], 'a pool word nobody said is a second guess too'],
    ['crowd', 'rake six', crowdSlots('fish', 'six', ['rake', 'mouse'], ['two', 'five'], V), { sentence: 'Ruby, fish, six.' }, [false, true], 'the other voice\'s word'],
    ['crowd', 'fish fish six', crowdSlots('fish', 'six', ['rake', 'mouse'], ['two', 'five'], V), { sentence: 'Ruby, fish, six.' }, [true, true], 'a repeated word'],
    ['crowd', 'fsh six', crowdSlots('fish', 'six', ['rake', 'mouse'], ['two', 'five'], V), { sentence: 'Ruby, fish, six.' }, [true, true], 'one letter out of a 4-letter word'],
    ['crowd', 'fihs six', crowdSlots('fish', 'six', ['rake', 'mouse'], ['two', 'five'], V), { sentence: 'Ruby, fish, six.' }, [true, true], 'swap'],
    ['crowd', 'crane5', crowdSlots('crane', 'five', ['train', 'chain'], ['one', 'nine'], V), { sentence: 'Daisy, crane, five.' }, [true, true], 'word and digit typed together'],
    ['crowd', 'crane train 5', crowdSlots('crane', 'five', ['train', 'chain'], ['one', 'nine'], V), { sentence: 'Daisy, crane, five.' }, [false, true], 'the other voice\'s rhyme'],
    ['crowd', 'crane brain 5', crowdSlots('crane', 'five', ['train', 'chain'], ['one', 'nine'], V), { sentence: 'Daisy, crane, five.' }, [false, true], 'a rhyme nobody said'],
    ['crowd', 'ifsh six', crowdSlots('fish', 'six', ['rake', 'mouse'], ['two', 'five'], V), { sentence: 'Ruby, fish, six.' }, [true, true], 'adjacent swap'],
    ['crowd', 'hat seven', crowdSlots('hat', 'seven', ['cat', 'bat', 'rat'], ['one', 'nine', 'four'], V), { sentence: 'Molly, hat, seven.' }, [true, true], 'committed with three others'],
    ['crowd', 'hat cat bat seven', crowdSlots('hat', 'seven', ['cat', 'bat', 'rat'], ['one', 'nine', 'four'], V), { sentence: 'Molly, hat, seven.' }, [false, true], 'every word heard'],
    ['crowd', 'molly hat seven sasha cat nine', crowdSlots('hat', 'seven', ['cat', 'bat', 'rat'], ['one', 'nine', 'four'], V), { sentence: 'Molly, hat, seven.' }, [false, false], 'two voices typed'],
    ['crowd', 'hats 7', crowdSlots('hat', 'seven', ['cat', 'bat', 'rat'], ['one', 'nine', 'four'], V), { sentence: 'Molly, hat, seven.' }, [true, true], 'plural and digit'],
    ['crowd', 'hat sevn', crowdSlots('hat', 'seven', ['cat', 'bat', 'rat'], ['one', 'nine', 'four'], V), { sentence: 'Molly, hat, seven.' }, [true, true], 'number word typo'],
    ['crowd', 'hat 17', crowdSlots('hat', 'seven', ['cat', 'bat', 'rat'], ['one', 'nine', 'four'], V), { sentence: 'Molly, hat, seven.' }, [true, false], 'another number'],
    ['crowd', 'hatt seven', crowdSlots('hat', 'seven', ['cat', 'bat', 'rat'], ['one', 'nine', 'four'], V), { sentence: 'Molly, hat, seven.' }, [true, true], 'doubled letter'],
    ['crowd', 'het seven', crowdSlots('hat', 'seven', ['cat', 'bat', 'rat'], ['one', 'nine', 'four'], V), { sentence: 'Molly, hat, seven.' }, [false, true], 'another vowel in a short word'],
    // ---- Far: two keywords of a phrase
    ['far', 'nail cab', far('nail', 'cab'), { sentence: 'I left the nail right next to the cab.' }, [true, true], 'committed'],
    ['far', 'i left the nail right next to the cab', far('nail', 'cab'), { sentence: 'I left the nail right next to the cab.' }, [true, true], 'whole sentence'],
    ['far', 'nail cab cap', far('nail', 'cab'), { sentence: 'I left the nail right next to the cab.' }, [true, false], 'second guess for the second word'],
    ['far', 'nail nails cab', far('nail', 'cab'), { sentence: 'I left the nail right next to the cab.' }, [true, true], 'a word and its plural'],
    ['far', 'nail mail cab', far('nail', 'cab'), { sentence: 'I left the nail right next to the cab.' }, [false, true], 'sound-alike beside the first word'],
    ['far', 'nale cab', far('nail', 'cab'), { sentence: 'I left the nail right next to the cab.' }, [true, true], 'spelt as it sounds'],
    ['far', 'stool gate', far('stool', 'gate'), { sentence: 'I think the stool fell behind the gate.' }, [true, true], 'committed'],
    ['far', 'stool fell behind the gate', far('stool', 'gate'), { sentence: 'I think the stool fell behind the gate.' }, [true, true], 'part of the sentence'],
    ['far', 'stool school gate', far('stool', 'gate'), { sentence: 'I think the stool fell behind the gate.' }, [false, true], 'hedge on the first'],
    ['far', 'tool gate', far('stool', 'gate'), { sentence: 'I think the stool fell behind the gate.' }, [false, true], 'a different real word'],
    ['far', 'bag fig', far('bag', 'fig'), { sentence: 'Put the bag on top of the fig, please.' }, [true, true], 'committed'],
    ['far', 'bagg figg', far('bag', 'fig'), { sentence: 'Put the bag on top of the fig, please.' }, [true, true], 'doubled letters'],
    ['far', 'bag pig fig', far('bag', 'fig'), { sentence: 'Put the bag on top of the fig, please.' }, [true, false], 'hedge on the second'],
    ['far', 'shoe gum', far('shoe', 'gum'), { sentence: 'Turn around, the shoe is just behind the gum.' }, [true, true], 'committed'],
    ['far', 'shoe gun', far('shoe', 'gum'), { sentence: 'Turn around, the shoe is just behind the gum.' }, [true, false], 'a different real word'],
    // ---- Strange voices: two content words of a sentence
    ['strange', 'castle turtle', sus('castle', 'turtle'), { sentence: 'The castle drops the turtle.' }, [true, true], 'committed'],
    ['strange', 'the castle drops the turtle', sus('castle', 'turtle'), { sentence: 'The castle drops the turtle.' }, [true, true], 'whole sentence'],
    ['strange', 'castel turtel', sus('castle', 'turtle'), { sentence: 'The castle drops the turtle.' }, [true, true], 'typos'],
    ['strange', 'castle turtle tunnel', sus('castle', 'turtle'), { sentence: 'The castle drops the turtle.' }, [true, false], 'a second guess'],
    ['strange', 'pencil river', sus('pencil', 'river'), { sentence: 'The pencil reads the river.' }, [true, true], 'committed'],
    ['strange', 'pencil liver', sus('pencil', 'river'), { sentence: 'The pencil reads the river.' }, [true, false], 'a different real word'],
    ['strange', 'pencil river or liver', sus('pencil', 'river'), { sentence: 'The pencil reads the river.' }, [true, false], 'two answers'],
    ['strange', 'garden saddle', sus('garden', 'saddle'), { sentence: 'The garden washes the saddle.' }, [true, true], 'committed'],
    ['strange', 'pardon saddle', sus('garden', 'saddle'), { sentence: 'The garden washes the saddle.' }, [false, true], 'pardon is a real word (M2)'],
    ['strange', 'gardn sadle', sus('garden', 'saddle'), { sentence: 'The garden washes the saddle.' }, [true, true], 'one letter out each'],
    ['strange', 'forest tiger', sus('forest', 'tiger'), { sentence: 'The forest crosses the tiger.' }, [true, true], 'committed'],
    ['strange', 'honest tiger', sus('forest', 'tiger'), { sentence: 'The forest crosses the tiger.' }, [false, true], 'honest is a real word (M2)'],
    ['strange', 'wagon dragon', sus('wagon', 'dragon'), { sentence: 'The wagon paints the dragon.' }, [true, true], 'committed (the two keys rhyme)'],
    ['strange', 'dragon wagon', sus('wagon', 'dragon'), { sentence: 'The wagon paints the dragon.' }, [true, true], 'any order'],
    // ---- Repair: the lost word
    ['repair', 'oven', rep('oven', ['oven', 'ocean', 'apron', 'bucket']), { sentence: 'She baked the cake for an hour in the oven.' }, [true], 'committed'],
    ['repair', 'in the oven', rep('oven', ['oven', 'ocean', 'apron', 'bucket']), { sentence: 'She baked the cake for an hour in the oven.' }, [true], 'with its preposition'],
    ['repair', 'oven or ocean', rep('oven', ['oven', 'ocean', 'apron', 'bucket']), { sentence: 'She baked the cake for an hour in the oven.' }, [false], 'two options'],
    ['repair', 'oven stove', rep('oven', ['oven', 'ocean', 'apron', 'bucket']), { sentence: 'She baked the cake for an hour in the oven.' }, [false], 'a sensible second guess'],
    ['repair', 'cake oven', rep('oven', ['oven', 'ocean', 'apron', 'bucket']), { sentence: 'She baked the cake for an hour in the oven.' }, [true], 'another word of the sentence'],
    ['repair', 'salt', rep('salt', ['salt', 'saw', 'chalk', 'coffee']), { sentence: 'The soup needs a little pepper and salt.' }, [true], 'committed'],
    ['repair', 'pepper and salt', rep('salt', ['salt', 'saw', 'chalk', 'coffee']), { sentence: 'The soup needs a little pepper and salt.' }, [true], 'the sentence\'s own words'],
    ['repair', 'salt chalk', rep('salt', ['salt', 'saw', 'chalk', 'coffee']), { sentence: 'The soup needs a little pepper and salt.' }, [false], 'two answers'],
    ['repair', 'violin', rep('violin', ['violin', 'balloons', 'bucket', 'lawn']), { sentence: 'She played the melody with a bow on her violin.' }, [true], 'committed'],
    ['repair', 'vilin', rep('violin', ['violin', 'balloons', 'bucket', 'lawn']), { sentence: 'She played the melody with a bow on her violin.' }, [true], 'typo in a 6-letter word'],
    ['repair', 'mustard', rep('mustard', ['mustard', 'butter', 'cupboard', 'toaster']), { sentence: 'On his hot dog he put ketchup and mustard.' }, [true], 'committed'],
    ['repair', 'mustard or butter', rep('mustard', ['mustard', 'butter', 'cupboard', 'toaster']), { sentence: 'On his hot dog he put ketchup and mustard.' }, [false], 'two options'],
    ['repair', 'mustard, mayo', rep('mustard', ['mustard', 'butter', 'cupboard', 'toaster']), { sentence: 'On his hot dog he put ketchup and mustard.' }, [true], 'a word that is no candidate here'],
    ['repair', 'bicycle', rep('bicycle', ['bicycle', 'bucket', 'cereal', 'brakes']), { sentence: 'They made a list that included the bicycle.' }, [true], 'committed'],
    ['repair', 'bycicle', rep('bicycle', ['bicycle', 'bucket', 'cereal', 'brakes']), { sentence: 'They made a list that included the bicycle.' }, [true], 'common misspelling'],
    ['repair', 'bike', rep('bicycle', ['bicycle', 'bucket', 'cereal', 'brakes']), { sentence: 'They made a list that included the bicycle.' }, [false], 'another word'],
    ['repair', 'honey or money', rep('honey', ['honey', 'bunny', 'tea', 'jam']), { sentence: 'She stirred the honey into her tea.' }, [false], 'two sound-alikes'],
    ['repair', 'hunny', rep('honey', ['honey', 'bunny', 'tea', 'jam']), { sentence: 'She stirred the honey into her tea.' }, [true], 'spelt as it sounds'],
    ['repair', 'danger', rep('danger', ['danger', 'stranger', 'anger', 'manger']), { sentence: 'The sign warned of danger.' }, [true], 'committed'],
    ['repair', 'manager', rep('danger', ['danger', 'stranger', 'anger', 'manger']), { sentence: 'The sign warned of danger.' }, [false], 'a real word two letters off (M2)'],
    // ---- Echo: one line per question
    ['echo', 'Jamie', echo('name', 'Jamie', 'Who left the message?'), {}, [true], 'committed'],
    ['echo', 'Jamey', echo('name', 'Jamie', 'Who left the message?'), {}, [true], 'the name spelt another way'],
    ['echo', 'Jamie or Jesse', echo('name', 'Jamie', 'Who left the message?'), {}, [false], 'two names'],
    ['echo', 'it was jamie', echo('name', 'Jamie', 'Who left the message?'), {}, [true], 'filler words'],
    ['echo', 'the library steps', echo('place', 'the library steps', 'Where?'), {}, [true], 'committed'],
    ['echo', 'library steps', echo('place', 'the library steps', 'Where?'), {}, [true], 'without the article'],
    ['echo', 'library steps or the bus shelter', echo('place', 'the library steps', 'Where?'), {}, [false], 'two places'],
    ['echo', 'at the library steps at ten to three', echo('place', 'the library steps', 'Where?'), {}, [true], 'another detail of the message'],
    ['echo', 'ten to three', echo('time', 'ten to three', 'At what time?'), {}, [true], 'committed'],
    ['echo', '2:50', echo('time', 'ten to three', 'At what time?'), {}, [true], 'digits'],
    ['echo', '2:50pm', echo('time', 'ten to three', 'At what time?'), {}, [true], 'pm attached'],
    ['echo', '14:50', echo('time', 'ten to three', 'At what time?'), {}, [true], '24-hour clock'],
    ['echo', '2:50 or 3:10', echo('time', 'ten to three', 'At what time?'), {}, [false], 'two times'],
    ['echo', 'three', echo('time', 'ten to three', 'At what time?'), {}, [false], 'the hour is not the time'],
    ['echo', 'seven thirty', echo('time', 'seven thirty', 'At what time?'), {}, [true], 'committed'],
    ['echo', 'half past seven', echo('time', 'seven thirty', 'At what time?'), {}, [true], 'another wording'],
    ['echo', 'half seven', echo('time', 'seven thirty', 'At what time?'), {}, [true], 'British half seven'],
    ['echo', '7.30pm', echo('time', 'seven thirty', 'At what time?'), {}, [true], 'dot and pm'],
    ['echo', '7:30 p.m.', echo('time', 'seven thirty', 'At what time?'), {}, [true], 'p.m. with dots'],
    ['echo', "four o'clock", echo('time', "four o'clock", 'At what time?'), {}, [true], 'committed'],
    ['echo', '4pm', echo('time', "four o'clock", 'At what time?'), {}, [true], 'hour with pm'],
    ['echo', '4', echo('time', "four o'clock", 'At what time?'), {}, [true], 'the hour alone, on the hour'],
    ['echo', '4 or 5', echo('time', "four o'clock", 'At what time?'), {}, [false], 'two hours'],
    ['echo', 'five to six', echo('time', 'five to six', 'At what time?'), {}, [true], 'committed'],
    ['echo', '5:55', echo('time', 'five to six', 'At what time?'), {}, [true], 'digits'],
    ['echo', 'noon', echo('time', 'noon', 'At what time?'), {}, [true], 'committed'],
    ['echo', 'midday', echo('time', 'noon', 'At what time?'), {}, [true], 'midday'],
    ['echo', '12pm', echo('time', 'noon', 'At what time?'), {}, [true], '12pm'],
    ['echo', '12', echo('time', 'noon', 'At what time?'), {}, [true], 'twelve alone'],
    ['echo', '12am', echo('time', 'noon', 'At what time?'), {}, [false], 'midnight is not noon'],
    ['echo', 'midnight', echo('time', 'midnight', 'At what time?'), {}, [true], 'committed'],
    ['echo', '12am', echo('time', 'midnight', 'At what time?'), {}, [true], '12am'],
    ['echo', 'a quater to one', echo('time', 'a quarter to one', 'At what time?'), {}, [true], 'typo in quarter'],
    ['echo', '12:45', echo('time', 'a quarter to one', 'At what time?'), {}, [true], 'digits'],
    ['echo', 'Monday', echo('day', 'Monday', 'Which day?'), {}, [true], 'committed'],
    ['echo', 'monday tuesday', echo('day', 'Monday', 'Which day?'), {}, [false], 'two days'],
    ['echo', 'on monday', echo('day', 'Monday', 'Which day?'), {}, [true], 'with a preposition'],
    ['echo', 'mon', echo('day', 'Monday', 'Which day?'), {}, [true], 'weekday abbreviation'],
    ['echo', 'thurs', echo('day', 'Thursday', 'Which day?'), {}, [true], 'weekday abbreviation'],
    ['echo', 'elm rd', echo('place', 'Elm Road', 'Which street?'), {}, [true], 'street abbreviation'],
    ['echo', 'hill ave', echo('place', 'Hill Avenue', 'Which street?'), {}, [true], 'street abbreviation'],
    ['echo', 'brook st', echo('place', 'Brook Street', 'Which street?'), {}, [true], 'street abbreviation'],
    ['echo', 'park st', echo('place', 'Brook Street', 'Which street?'), {}, [false], 'another street'],
    ['echo', 'three bottles of water', echo('item', 'three bottles of water', 'What should you bring?'), {}, [true], 'committed'],
    ['echo', '3 bottles of water', echo('item', 'three bottles of water', 'What should you bring?'), {}, [true], 'digit for the number'],
    ['echo', 'water', echo('item', 'three bottles of water', 'What should you bring?'), {}, [true], 'the word that names it in the pool'],
    ['echo', 'two bottles of water', echo('item', 'three bottles of water', 'What should you bring?'), {}, [false], 'another number of bottles'],
    ['echo', 'the toolbox', echo('item', 'the toolbox', 'What should you bring?'), {}, [true], 'committed'],
    ['echo', 'tool box', echo('item', 'the toolbox', 'What should you bring?'), {}, [true], 'compound split'],
    ['echo', 'the guestlist', echo('item', 'the guest list', 'What should you bring?'), {}, [true], 'compound joined'],
    ['echo', 'a fruit salad', echo('item', 'a fruit salad', 'What should you bring?'), {}, [true], 'committed'],
    ['echo', 'salad', echo('item', 'a fruit salad', 'What should you bring?'), {}, [false], 'salad alone names two values of the pool'],
    ['echo', 'fruit salad or lemon tart', echo('item', 'a fruit salad', 'What should you bring?'), {}, [false], 'two items'],
    ['echo', 'north gate', echo('place', 'the north gate', 'Where?'), {}, [true], 'committed'],
    ['echo', 'the northgate', echo('place', 'the north gate', 'Where?'), {}, [true], 'compound joined'],
    ['echo', 'lake side', echo('place', 'Lakeside', 'Where?'), {}, [true], 'compound split'],
    ['echo', 'number two', echo('number', 'two', 'Which house number?'), {}, [true], 'with its noun'],
    ['echo', '2', echo('number', 'two', 'Which house number?'), {}, [true], 'digit'],
    ['echo', '2 or 3', echo('number', 'two', 'Which house number?'), {}, [false], 'two numbers'],
    ['echo', '21', echo('number', 'twenty-one', 'Which house number?'), {}, [true], 'two-word number as digits'],
    ['echo', 'twenty one', echo('number', 'twenty-one', 'Which house number?'), {}, [true], 'spaced'],
    ['echo', 'twentyone', echo('number', 'twenty-one', 'Which house number?'), {}, [true], 'joined'],
    ['echo', '20', echo('number', 'twenty-one', 'Which house number?'), {}, [false], 'part of the number'],
    // ---- Conversation: one line per question
    ['conversation', 'van', conv('van', ['man', 'fan', 'pan'], 'What comes at eight?'), {}, [true], 'committed'],
    ['conversation', 'the van comes at eight', conv('van', ['man', 'fan', 'pan'], 'What comes at eight?'), {}, [true], 'the question\'s words'],
    ['conversation', 'van or man', conv('van', ['man', 'fan', 'pan'], 'What comes at eight?'), {}, [false], 'two options'],
    // B-10 (RV11b-science L1): a number slot's word option beside the number; a function word that is itself a value;
    // a value one edit from a frame word typed alone beside the keyword (inside the sentence's words it stays excused)
    ['conversation', 'two midnight', conv('two', ['midnight', 'ten', 'six'], 'When does it open?'), {}, [false], 'B-10: a word option beside a number'],
    ['conversation', 'two', conv('two', ['midnight', 'ten', 'six'], 'When does it open?'), {}, [true], 'B-10: the number alone'],
    ['crowd', 'pan can six', crowdSlots('pan', 'six', ['rake', 'mouse'], ['two', 'five'], { nouns: NOUNS.concat(['pan', 'can']), numbers: NUMBERS }), { sentence: 'Ruby, pan, six.' }, [false, true], 'B-10: a function word that is a Crowd word'],
    ['crowd', 'the pan six', crowdSlots('pan', 'six', ['rake', 'mouse'], ['two', 'five'], { nouns: NOUNS.concat(['pan', 'can']), numbers: NUMBERS }), { sentence: 'Ruby, pan, six.' }, [true, true], 'B-10: a function word as filler'],
    ['far', 'cat nest vest', [one('cat', { label: 'First word', pool: FAR_POOL.concat(['nest', 'vest']) }), one('vest', { label: 'Second word', pool: FAR_POOL.concat(['nest', 'vest']) })], { sentence: 'Is the cat still next to the vest?' }, [true, false], 'B-10: a value one edit from a frame word, alone beside the keyword'],
    ['far', 'cat still nest to the vest', [one('cat', { label: 'First word', pool: FAR_POOL.concat(['nest', 'vest']) }), one('vest', { label: 'Second word', pool: FAR_POOL.concat(['nest', 'vest']) })], { sentence: 'Is the cat still next to the vest?' }, [true, true], 'B-10: the same typo inside the sentence\'s words'],
    ['conversation', 'oat', conv('oat', ['goat', 'coat', 'boat'], 'Which milk was asked for?'), {}, [true], 'committed'],
    ['conversation', 'oat milk', conv('oat', ['goat', 'coat', 'boat'], 'Which milk was asked for?'), {}, [true], 'the question\'s word as an extra'],
    ['conversation', 'oat or goat', conv('oat', ['goat', 'coat', 'boat'], 'Which milk was asked for?'), {}, [false], 'two options'],
    ['conversation', 'slugs', conv('slugs', ['bugs', 'plugs', 'rugs'], 'What eats everything?'), {}, [true], 'committed'],
    ['conversation', 'slug', conv('slugs', ['bugs', 'plugs', 'rugs'], 'What eats everything?'), {}, [true], 'singular'],
    ['conversation', 'slugs bugs', conv('slugs', ['bugs', 'plugs', 'rugs'], 'What eats everything?'), {}, [false], 'two options'],
    ['conversation', 'carrot', conv('carrot', ['parrot', 'merit', 'ferret'], 'What is the nose?'), {}, [true], 'committed'],
    ['conversation', 'carot', conv('carrot', ['parrot', 'merit', 'ferret'], 'What is the nose?'), {}, [true], 'one letter out'],
    ['conversation', 'a carrot for the nose', conv('carrot', ['parrot', 'merit', 'ferret'], 'What is the nose?'), {}, [true], 'question words'],
    ['conversation', 'coffee', conv('coffee', ['toffee', 'copy', 'coffin'], 'What did they give away?'), {}, [true], 'committed'],
    ['conversation', 'toffee', conv('coffee', ['toffee', 'copy', 'coffin'], 'What did they give away?'), {}, [false], 'the sound-alike'],
    ['conversation', 'free coffee', conv('coffee', ['toffee', 'copy', 'coffin'], 'What did they give away?'), {}, [true], 'a detail from the exchange'],
    // ---- Voices: names of the cast
    ['voices', 'Samir', [one('Samir', { pool: ['Samir', 'Rosa', 'Ivan', 'Tess', 'Zoe', 'Theo'] })], {}, [true], 'committed'],
    ['voices', 'sameer', [one('Samir', { pool: ['Samir', 'Rosa', 'Ivan', 'Tess', 'Zoe', 'Theo'] })], {}, [true], 'spelt as it sounds'],
    ['voices', 'Samir or Theo', [one('Samir', { pool: ['Samir', 'Rosa', 'Ivan', 'Tess', 'Zoe', 'Theo'] })], {}, [false], 'two names'],
    ['voices', 'Zoë', [one('Zoe', { pool: ['Samir', 'Rosa', 'Ivan', 'Tess', 'Zoe', 'Theo'] })], {}, [true], 'accent folded'],
    ['voices', 'Evan', [one('Ivan', { pool: ['Samir', 'Rosa', 'Ivan', 'Tess', 'Zoe', 'Theo'] })], {}, [false], 'another name (L3)'],
    ['voices', 'rose', [one('Rosa', { pool: ['Samir', 'Rosa', 'Ivan', 'Tess', 'Zoe', 'Theo'] })], {}, [false], 'a real word (L3)'],
    ['voices', 'jess', [one('Tess', { pool: ['Samir', 'Rosa', 'Ivan', 'Tess', 'Zoe', 'Theo'] })], {}, [false], 'another name (L3)'],
    ['voices', 'Zoey', [one('Zoe', { pool: ['Samir', 'Rosa', 'Ivan', 'Tess', 'Zoe', 'Theo'] })], {}, [true], 'a spelling of the name'],
    ['voices', 'Tes', [one('Tess', { pool: ['Samir', 'Rosa', 'Ivan', 'Tess', 'Zoe', 'Theo'] })], {}, [true], 'one letter out of a name'],
    ['voices', 'Theo', [one('Theo', { pool: ['Samir', 'Rosa', 'Ivan', 'Tess', 'Zoe', 'Theo'] })], {}, [true], 'committed'],
    // ---- Lab sentences: every keyword of a sentence, no options
    ['lab', 'one method for obtaining the necessary temperature was known by nineteen forty five', ['one', 'method', 'obtaining', 'necessary', 'temperature', 'known', 'nineteen', 'forty', 'five'],
      { sentence: 'one method for obtaining the necessary temperature was known by nineteen forty five' }, [true, true, true, true, true, true, true, true, true], 'typed exactly (M3)'],
    ['lab', 'One method for obtaining the necessary temperature was known by 1945.', ['one', 'method', 'obtaining', 'necessary', 'temperature', 'known', 'nineteen', 'forty', 'five'],
      { sentence: 'one method for obtaining the necessary temperature was known by nineteen forty five' }, [true, true, true, true, true, true, true, true, true], 'the year in digits'],
    ['lab', '1 method for obtaining the necessary temperature was known by nineteen forty-five', ['one', 'method', 'obtaining', 'necessary', 'temperature', 'known', 'nineteen', 'forty', 'five'],
      { sentence: 'one method for obtaining the necessary temperature was known by nineteen forty five' }, [true, true, true, true, true, true, true, true, true], 'hyphenated year, digit one'],
    ['lab', 'one method for obtaining the necessary temperature was known by 1954', ['one', 'method', 'obtaining', 'necessary', 'temperature', 'known', 'nineteen', 'forty', 'five'],
      { sentence: 'one method for obtaining the necessary temperature was known by nineteen forty five' }, [true, true, true, true, true, true, false, false, false], 'another year'],
    ['lab', 'the captain of the guard threw himself at the feet of the king', ['captain', 'guard', 'threw', 'himself', 'feet', 'king'],
      { sentence: 'The captain of the guard threw himself at the feet of the king.' }, [true, true, true, true, true, true], 'typed exactly'],
    ['lab', 'the captain of the guard through himself at the feet of the king', ['captain', 'guard', 'threw', 'himself', 'feet', 'king'],
      { sentence: 'The captain of the guard threw himself at the feet of the king.' }, [true, true, true, true, true, true], 'homophone'],
    ['lab', 'the captain of the card threw himself at the feet of the king', ['captain', 'guard', 'threw', 'himself', 'feet', 'king'],
      { sentence: 'The captain of the guard threw himself at the feet of the king.' }, [true, false, true, true, true, true], 'a misheard keyword'],
    ['lab', 'the captain of the guard threw himself at the feet of the kink', ['captain', 'guard', 'threw', 'himself', 'feet', 'king'],
      { sentence: 'The captain of the guard threw himself at the feet of the king.' }, [true, true, true, true, true, false], 'a real word one letter off', 'kink'],
    ['lab', 'they then attacked each other sword in hand', ['attacked', 'each', 'other', 'sword', 'hand'],
      { sentence: 'They then attacked each other, sword in hand.' }, [true, true, true, true, true], 'typed exactly'],
    ['lab', 'they then attacked each other, sword/word in hand', ['attacked', 'each', 'other', 'sword', 'hand'],
      { sentence: 'They then attacked each other, sword in hand.' }, [true, true, true, false, true], 'two guesses for one word'],
    ['lab', 'its so good of him and he always talks about you', ["it's", 'good', 'always', 'talks', 'about'],
      { sentence: "It's so good of him, and he always talks about you." }, [true, true, true, true, true], 'apostrophe left out'],
    ['lab', 'it is so good of him and he always talks about you', ["it's", 'good', 'always', 'talks', 'about'],
      { sentence: "It's so good of him, and he always talks about you." }, [true, true, true, true, true], 'contraction spelt out'],
    ['lab', 'there are three hydrogen isotopes known to exist', ['three', 'hydrogen', 'isotopes', 'known', 'exist'],
      { sentence: 'There are three hydrogen isotopes known to exist.' }, [true, true, true, true, true], 'typed exactly'],
    ['lab', 'there are 3 hydrogen isotopes known to exist', ['three', 'hydrogen', 'isotopes', 'known', 'exist'],
      { sentence: 'There are three hydrogen isotopes known to exist.' }, [true, true, true, true, true], 'digit'],
    ['lab', 'there are 3 or 4 hydrogen isotopes known to exist', ['three', 'hydrogen', 'isotopes', 'known', 'exist'],
      { sentence: 'There are three hydrogen isotopes known to exist.' }, [false, true, true, true, true], 'two numbers']
  ];
};

export const tests = [
  { name: 'R15 hand-scored cases from real items: every case agrees', fn(ES0, assert) {
    const ES = real() || ES0, T = ES.engine.typed;
    if (ES.data.__fixture) { console.log('    skipped: no data as built (the scorer reads data/phon.js)'); return; }
    const cases = CASES(), bad = [];
    let n = 0, ok = 0;
    let pending = 0;
    for (const [ex, line, slots, opts, want, note, needs] of cases) {
      // a case that needs a rarer real word in data/phon.js (RV11 M2: Z_REAL 1.5) waits for that build
      if (needs && !T.isWord(needs)) { pending++; continue; }
      const r = T.scoreLine(line, slots.map((s) => (typeof s === 'string' ? { answer: s } : s)), opts);
      r.forEach((x, i) => { n++; if (x.correct === want[i]) ok++; else bad.push(ex + ': ' + JSON.stringify(line) + ' slot ' + i + ' (' + note + ') → ' + x.kind + (x.hedge ? ' ' + x.hedge.join('/') : '')); });
    }
    console.log('    R15 cases: ' + ok + '/' + n + ' keyword decisions over ' + cases.length + ' lines' + (pending ? ' (' + pending + ' waiting for the phon.js rebuild)' : '') + (bad.length ? '; disagreements: ' + bad.join('; ') : ''));
    assert.ok(cases.length >= 150, 'lines: ' + cases.length);
    assert.equal(bad.length, 0, bad.join('\n'));
  } },
  { name: 'R15 hedge result: kind, note, the other words, intrusion by value', fn(ES0, assert) {
    const ES = real() || ES0, T = ES.engine.typed, E = ES.engine;
    const r = T.typed('oven or ocean', { answer: 'oven', options: ['oven', 'ocean', 'apron', 'bucket'] });
    assert.equal(r.correct, false); assert.equal(r.kind, 'hedge'); assert.equal(r.note, 'two answers: pick one'); assert.deepEqual(r.hedge, ['ocean']);
    // a Crowd trial typed with the other voice's number in digits: an intrusion, scored by value
    const trial = { ex: 'crowd', meta: { text: 'Ruby, fish, six.' }, question: { mode: 'type', slots: [
      { label: 'Word', answer: 'fish', options: ['fish', 'rake', 'key', 'lamp'], foils: { rake: 'masker', key: 'random', lamp: 'random' } },
      { label: 'Number', answer: 'six', options: ['six', 'two', 'seven', 'eight'], foils: { two: 'masker', seven: 'number', eight: 'number' } }] } };
    const s1 = E.score(trial, { typed: 'fish 2', mode: 'type' });
    assert.deepEqual(s1.slots.map((x) => x.correct), [true, false]); assert.equal(s1.slots[1].foil, 'masker'); assert.equal(s1.intrusions, 1);
    const s2 = E.score(trial, { typed: 'fish rake 6', mode: 'type' });
    assert.deepEqual(s2.slots.map((x) => [x.correct, x.foil, x.kind]), [[false, 'hedge', 'hedge'], [true, null, 'number']]);
    assert.equal(s2.slots[0].note, 'two answers: pick one'); assert.equal(s2.intrusions, 1, 'the second guess was the other voice\'s word');
    // 'each' lines are read with their own question: its words are free
    const echoT = { ex: 'echo', meta: {}, question: { mode: 'type', typeLayout: 'each', slots: [{ label: 'Which milk was asked for?', answer: 'oat', options: ['oat', 'goat', 'coat', 'boat'] }] } };
    assert.equal(E.score(echoT, { typed: ['oat milk'], mode: 'type' }).slots[0].correct, true);
  } },
  { name: 'R15 on real generated trials: typing two or three candidates never beats committing to one', fn(ES0, assert) {
    const ES = real() || ES0, E = ES.engine;
    if (ES.data.__fixture) { console.log('    skipped: no data as built'); return; }
    const rr = ES.core.rng('r15-hedge'), out = {};
    for (const ex of ['crowd', 'far', 'strange', 'repair', 'echo', 'voices', 'conversation']) {
      if (!E.items[ex] || (E.items[ex].ready && !E.items[ex].ready())) continue;
      let n = 0, commit = 0, two = 0, three = 0;
      for (let s = 0; s < 120; s++) {
        const rng = ES.core.rng('r15:' + ex + ':' + s), dl = {};
        (E.dials[ex] || []).forEach((d) => { if (!d.live && !d.family) dl[d.id] = d.kind === 'ord' ? Math.floor(rng.next() * (d.max + 1)) : d.min + rng.next() * (d.max - d.min); });
        if (ex === 'strange') { const fam = E.dials.strange.find((d) => d.family); dl[fam.id] = 0; }
        let sp;
        try { sp = E.items[ex].make(rng.fork('m'), { dials: dl, focus: Object.keys(dl)[0], answer: { mode: 'type' } }, { breadth: 0.6, playerSeed: 'h', task: ex === 'voices' ? 'find' : undefined, met: ex === 'voices' ? E.items.voices.cast().slice(0, 8) : undefined, packs: 'all' }); } catch (e) { continue; }
        const slots = sp.question.slots.filter((sl) => sl.kind !== 'locate' && sl.options && sl.options.length > 2);
        if (!slots.length) continue;
        sp.question.slots = slots; sp.question.mode = 'type'; const each = ex === 'echo' || ex === 'conversation';
        if (each) sp.question.typeLayout = 'each';
        // a listener who narrowed each slot to the answer and one or two of its options, in random order
        const pick = (sl, k) => { const o = sl.options.filter((x) => x !== sl.answer).sort(() => rr.next() - 0.5).slice(0, k); return [sl.answer].concat(o).sort(() => rr.next() - 0.5); };
        const line = (f) => (each ? { typed: slots.map(f), mode: 'type' } : { typed: slots.map(f).join(' '), mode: 'type' });
        const rc = E.score(sp, line((sl) => (rr.next() < 0.5 ? sl.answer : pick(sl, 1).find((x) => x !== sl.answer))));
        const r2 = E.score(sp, line((sl) => pick(sl, 1).join(' ')));
        const r3 = E.score(sp, line((sl) => pick(sl, 2).join(' ')));
        slots.forEach((sl, i) => { n++; commit += rc.slots[i].correct ? 1 : 0; two += r2.slots[i].correct ? 1 : 0; three += r3.slots[i].correct ? 1 : 0; });
      }
      out[ex] = { n, commit: +(commit / n).toFixed(3), two: +(two / n).toFixed(3), three: +(three / n).toFixed(3) };
      assert.ok(out[ex].two <= out[ex].commit && out[ex].three <= out[ex].commit, ex + ': ' + JSON.stringify(out[ex]));
    }
    console.log('    hedging vs committing (share right): ' + JSON.stringify(out));
  } }
];
