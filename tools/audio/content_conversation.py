"""Conversation exchanges (plan 1.1 D7; CONTRACTS-v1.1 §10): original scripted everyday exchanges of 3-5 turns, one
sentence each, between two or three talkers, with 2-3 gist questions each. Written for this app (CC BY-SA 4.0 with
the other texts); nothing is copied. No personal names, no Lab matrix word, no call-sign or cast name.

Each exchange: (id, topic, roles, turns, questions)
  roles      one letter per turn: who says it (A, B, C); talkers = number of distinct letters
  questions  (question, answer, wrong, turn): `answer` is one word of turn `turn` (0-based) and the typed keyword;
             `wrong` are the written wrong options (at least three; ruling R17): things of the same kind as the answer
             that fit the question, said elsewhere in the exchange where the script allows (so a listener who caught
             any word still has to know which one answers), else sound-alikes of the answer or other things of its kind
Rules (check() below; R17, reviews S11-01, S11-10, FRESH-A H1/M2/M6, RV11-science L10): the turns name each question's
kind at least three times across the talkers; the answer is said in a statement (not a question) by one talker only,
so "Who said it?" has one answer, the talker who stated the fact; no option is a word of the question, a homophone or
other form of the answer; the question has one true answer among its options. R17 amended (isolated blind readers,
who see only the question and its options): the wording is neutral (no hint word such as 'already', 'finally',
'must', 'really'; check() lists them in HINTS), every option fits the question's grammar, and the wrong options are at
least as typical an answer to the question as the right one, so neither the stock answer nor the one odd option is a
safe guess; where the stated fact was itself the stock answer, the question asks about another detail of the turns.
PRACTICE: questions retired from scoring (R17 amended: both of two fresh sets of isolated blind readers got them
right from the question and options alone); they carry `practice: true`, and the generator never asks them.
TUTORIAL: the exchanges played only in the two-minute tutorial (FRESH-A M1: never scored, never back as a scored
trial); their questions carry `tutorial: true`, and the example's question also has a sound-alike and an unsaid
option so that it shows every kind of option.
Vocab entries (registry.py): vocab.conversations = [{id, topic, talkers, pair, f0gap, voices, turns: [{role, text,
words, clip}], questions: [{id, q, answer, keys, foils, alike, turn, role, tutorial?, practice?}]}] for the exchanges whose every
turn was voiced and recognised (render_conversation.py); `foils` are the written wrong options and `alike` those of
them that sound like the answer (vocab11.sound_alike).
"""
import re

EXCHANGES = [
    ('conv-001', 'moving house', 'ABAB', [
        'Are you still free to help me move on Saturday?',
        "Yes, from nine until noon, then I'm at work.",
        'Fine, the van comes at eight and leaves at ten.',
        "Then I'll bring tape, and you've got the boxes."], [
        ('When is the van coming?', 'eight', ['nine', 'noon', 'ten'], 2),
        ('Until when can the helper stay?', 'noon', ['nine', 'eight', 'ten'], 1),
        ('What will the helper bring?', 'tape', ['boxes', 'van', 'scissors'], 3)]),
    ('conv-002', 'ordering coffee', 'ABAB', [
        'What can I get you this morning?',
        'A large latte with oat or almond milk.',
        'Sorry, we only have soy milk today.',
        "That's fine, and a lemon muffin, please."], [
        ('Which milk is there today?', 'soy', ['oat', 'almond', 'goat'], 2),
        ('What kind of muffin is wanted?', 'lemon', ['oat', 'almond', 'chocolate'], 3)]),
    ('conv-003', 'lost keys', 'ABCA', [
        'Has anyone seen my car keys?',
        'I saw them in the kitchen this morning.',
        'No, I put them in the hall last night.',
        'Found them, they were in my coat.'], [
        ('Where did someone put the keys?', 'hall', ['kitchen', 'coat', 'bag'], 2),
        ('Where did someone see the keys?', 'kitchen', ['hall', 'coat', 'car'], 1)]),
    ('conv-004', 'a late train', 'ABAB', [
        "Our train is late, so we'll miss the play.",
        'Not if we get a taxi or the bus.',
        "The bus stops right outside, let's take that.",
        "Fine, and I'll grab us some soup."], [
        ('What is late?', 'train', ['bus', 'taxi', 'flight'], 0),
        ('What might they miss?', 'play', ['bus', 'train', 'taxi'], 0)]),
    ('conv-005', 'dinner plans', 'ABAB', [
        'Shall we cook tonight or order a pizza?',
        "Let's cook, there's fresh fish in the fridge.",
        "Then I'll make rice and a salad, not pasta.",
        "Perfect, I'll open some wine, there's no beer left."], [
        ('What is in the fridge?', 'fish', ['beer', 'salad', 'pizza'], 1),
        ('What will be made to go with the salad?', 'rice', ['pasta', 'pizza', 'chips'], 2)]),
    ('conv-006', 'a birthday present', 'ABCAB', [
        'What should we get Dad, a radio or a wallet?',
        'He keeps saying his old watch is broken.',
        'Or we could book him a boat trip for Sunday.',
        'That sounds like more fun than a radio.',
        "Fine, I'll call them on Friday, not Monday."], [
        ('What is broken?', 'watch', ['radio', 'wallet', 'phone'], 1),
        ('On which day will someone call?', 'friday', ['monday', 'sunday', 'thursday'], 4),
        ('For which day would the booking be?', 'sunday', ['friday', 'monday', 'saturday'], 2)]),
    ('conv-007', 'a sore knee', 'ABAB', [
        'Did you go to spin class on Monday?',
        'No, my knee was too sore until Tuesday.',
        "Try swimming, it's easier on the back than yoga.",
        'Maybe, but the pool is shut until Friday.'], [
        ('What does one of them suggest?', 'swimming', ['yoga', 'spin', 'stretching'], 2),
        ('Until what day is the pool shut?', 'friday', ['monday', 'tuesday', 'sunday'], 3)]),
    ('conv-008', 'a hike on Sunday', 'ABAB', [
        'Are we still going hiking on Sunday?',
        "Only if the rain stops, the wind doesn't matter.",
        'The forecast says fog until ten, then sun.',
        'Then bring a coat, and we can leave after lunch.'], [
        ('What does not matter, according to one of them?', 'wind', ['rain', 'fog', 'ice'], 1),
        ('What is forecast until ten?', 'fog', ['rain', 'wind', 'mist'], 2)]),
    ('conv-009', 'a cracked phone', 'ABAB', [
        'I dropped my phone on the stairs this morning.',
        'Not in the kitchen or the garden?',
        'No, and now the screen is cracked.',
        'The shop by the bank can fix it.'], [
        ('Where was the phone dropped?', 'stairs', ['kitchen', 'garden', 'bank', 'chairs', 'street'], 0),
        ('What is the repair shop by?', 'bank', ['garden', 'church', 'park'], 3)]),
    ('conv-010', 'walking the dog', 'ABCA', [
        'Whose turn is it to walk the dog tonight?',
        'Not mine, I took him out this morning.',
        "I'll go at nine, I think the leash is by the door.",
        "No, it's in the car, not on the hook."], [
        ('Where is the leash?', 'car', ['door', 'hook', 'shelf'], 3),
        ('Where does one of them think the leash is?', 'door', ['car', 'hook', 'mat'], 2)]),
    ('conv-011', 'choosing a film', 'ABAB', [
        'What do you want to see tonight?',
        'The thriller, not the comedy or the musical.',
        "Then let's sit at the back, not the front.",
        'Fine, the middle is always too crowded.'], [
        ('Which film will they see?', 'thriller', ['comedy', 'musical', 'horror'], 1),
        ('Where will they sit?', 'back', ['front', 'middle', 'aisle'], 2)]),
    ('conv-012', 'noise upstairs', 'ABCA', [
        'Did you hear the party upstairs, it started at ten?',
        'Yes, and the music went on until three.',
        'I nearly knocked on their door at midnight.',
        "I couldn't sleep until two, so let's leave a note."], [
        ('Until what time did the music go on?', 'three', ['ten', 'four', 'two'], 1),
        ('Until when could someone not sleep?', 'two', ['three', 'midnight', 'ten'], 3)]),
    ('conv-013', 'a slow queue', 'ABAB', [
        'This queue at the back is barely moving.',
        'The card machine at the front is broken.',
        'And I only came in for milk.',
        'Try the checkout by the exit, past the bread and eggs.'], [
        ('Where is the slow queue?', 'back', ['front', 'exit', 'door'], 0),
        ('What does one of them want to buy?', 'milk', ['bread', 'eggs', 'butter'], 2),
        ('Where is the other checkout?', 'exit', ['front', 'back', 'door'], 3)]),
    ('conv-014', 'tomatoes', 'ABAB', [
        'My tomatoes are finally turning red.',
        'Mine are still green, the slugs keep eating them.',
        'The birds and snails leave mine alone.',
        "Then I'll try yellow ones next year."], [
        ('What is eating some of the tomatoes?', 'slugs', ['birds', 'snails', 'squirrels'], 1),
        ('Which colour will someone try next year?', 'yellow', ['red', 'green', 'orange'], 3)]),
    ('conv-015', 'a power cut', 'ABCA', [
        'The lights just went out again.',
        "I've got a torch in the car.",
        "I'll find the candles under the sink.",
        'The matches are in the drawer, not the cupboard.'], [
        ('Where are the candles?', 'sink', ['drawer', 'cupboard', 'car'], 2),
        ('What is in the drawer?', 'matches', ['candles', 'torch', 'batteries'], 3),
        ('Where is the torch?', 'car', ['drawer', 'sink', 'kitchen'], 1)]),
    ('conv-016', 'the dentist', 'ABAB', [
        'I have to book a checkup with the dentist.',
        'They had a free slot on Thursday afternoon.',
        "I can only do Friday, I'm working the rest of the week.",
        'Then ask about Monday, they open early.'], [
        ('On which day was there a free slot?', 'thursday', ['friday', 'monday', 'wednesday'], 1),
        ('Which day can one of them do?', 'friday', ['thursday', 'monday', 'saturday'], 2),
        ('Which day should be asked about?', 'monday', ['thursday', 'friday', 'sunday'], 3)]),
    ('conv-017', 'a borrowed book', 'ABAB', [
        'Have you finished the book my brother lent you?',
        'Almost, my mother had it until Monday.',
        'No rush, but my sister wants it by Sunday.',
        "Then I'll bring it back on Friday."], [
        ('Who wants the book?', 'sister', ['mother', 'brother', 'cousin'], 2),
        ('On which day will the book come back?', 'friday', ['monday', 'sunday', 'tuesday'], 3),
        ('Until which day did another person have the book?', 'monday', ['sunday', 'friday', 'tuesday'], 1)]),
    ('conv-018', 'the bus stop', 'ABCA', [
        'Does the number nine bus still stop here?',
        'No, the nine stops by the library now.',
        'And the seven stops outside the bank.',
        "Thanks, I'd have waited by this church all day."], [
        ('Where does the nine stop now?', 'library', ['bank', 'church', 'school'], 1),
        ('Where does the number seven stop?', 'bank', ['library', 'church', 'bridge'], 2),
        ('Where would someone have waited all day?', 'church', ['library', 'bank', 'bridge'], 3)]),
    ('conv-019', 'holiday photos', 'ABAB', [
        'Did you take many photos on your trip?',
        'Hundreds, mostly of the harbour at sunset.',
        "I thought you'd love the castle and the cliffs.",
        'The castle was shut, and the market was packed.'], [
        ('What were most of the photos of?', 'harbour', ['castle', 'market', 'beach'], 1),
        ('What was packed?', 'market', ['castle', 'harbour', 'beach'], 3)]),
    ('conv-020', "a car that won't start", 'ABCA', [
        "My car won't start, but the lights work.",
        "It's probably the fuel, not the battery.",
        "I've got cables in the garage, not the shed.",
        "Thanks, I'll push it out of the drive first."], [
        ('What is probably the problem?', 'fuel', ['battery', 'lights', 'engine'], 1),
        ('Where will the car be pushed out of?', 'drive', ['garage', 'shed', 'road'], 3)]),
    ('conv-021', 'the puppy', 'ABAB', [
        'How is the puppy settling in?',
        "She's lovely, but she chews my shoes.",
        'Mine only ever chewed old slippers.',
        'Oddly, she never touches the cushions or cables.'], [
        ('What does the puppy chew?', 'shoes', ['slippers', 'cushions', 'cables'], 1),
        ('What did the other dog chew?', 'slippers', ['shoes', 'cushions', 'cables'], 2)]),
    ('conv-022', 'the cat next door', 'ABCA', [
        'Has anyone seen the grey cat from next door?',
        'I saw it sitting on the wall this morning.',
        'It was sleeping under my car at lunchtime.',
        'Good, the owners have checked the shed and the roof.'], [
        ('Where was the cat this morning?', 'wall', ['car', 'roof', 'shed'], 1),
        ('Where was the cat sleeping?', 'car', ['wall', 'shed', 'roof'], 2)]),
    ('conv-023', 'the bake sale', 'ABAB', [
        'Are you making anything for the bake sale?',
        'Lemon cookies, the chocolate ones burned last time.',
        "I'm doing a ginger cake and some brownies.",
        "Good, and this time I'll use a timer."], [
        ('What kind of cookies will be made?', 'lemon', ['chocolate', 'ginger', 'orange'], 1),
        ('Which cookies burned last time?', 'chocolate', ['lemon', 'ginger', 'orange'], 1),
        ('What kind of cake is being made?', 'ginger', ['lemon', 'chocolate', 'carrot'], 2)]),
    ('conv-024', 'the school play', 'ABCA', [
        'Our daughter got a part in the school play.',
        "That's lovely, I bet she's the witch, not the princess.",
        "Neither, she's the queen, and my son is the king.",
        "We've been going over her lines every evening."], [
        ('Which part is the daughter playing?', 'queen', ['witch', 'princess', 'king'], 2),
        ('Which part did one of them guess?', 'witch', ['princess', 'queen', 'king'], 1)]),
    ('conv-025', 'a bike for work', 'ABAB', [
        'I want a bike to ride to work.',
        'Try the shop by the station, not the market.',
        'Do they sell lights and locks there?',
        'Yes, and the helmets are half price.'], [
        ('Where will the bike be ridden?', 'work', ['station', 'market', 'school', 'park'], 0),
        ('Where is the shop to try?', 'station', ['market', 'work', 'park'], 1),
        ('What is half price?', 'helmets', ['lights', 'locks', 'bike'], 3)]),
    ('conv-026', 'the gas bill', 'ABCA', [
        'The gas bill arrived this morning.',
        'The water and phone bills are on the table.',
        "So we each owe a third, that's not too bad.",
        "I'll stick the totals on the fridge, not the board."], [
        ('Which bill arrived this morning?', 'gas', ['water', 'phone', 'electricity'], 0),
        ('Where will the totals go?', 'fridge', ['table', 'board', 'desk'], 3)]),
    ('conv-027', 'a haircut', 'ABAB', [
        'Your hair looks great, did you get it cut?',
        'Yes, at the place near the market, not the station.',
        'Mine is by the bank, they only offer tea or water.',
        'Mine gave me a free coffee.'], [
        ('Near which place did someone get a haircut?', 'market', ['station', 'bank', 'bridge'], 1),
        ('What did someone get for free?', 'coffee', ['tea', 'water', 'champagne'], 3),
        ('By which place is the other hairdresser?', 'bank', ['market', 'station', 'park'], 2)]),
    ('conv-028', 'a wedding in June', 'ABCA', [
        'Are you both going to the wedding in June?',
        'Yes, but I still need a dress.',
        "I've got a hat and shoes you could borrow.",
        'And I can give you both a lift.'], [
        ('What does one of them need?', 'dress', ['hat', 'shoes', 'lift'], 1),
        ('What could be borrowed with the shoes?', 'hat', ['dress', 'bag', 'coat'], 2)]),
    ('conv-029', 'packing for camping', 'ABAB', [
        'Did you remember to pack the tent?',
        'Yes, and the stove, but not the torch.',
        "We'll need the matches for the campfire too.",
        "Oh no, they're still on the shelf."], [
        ('What else was packed besides the tent?', 'stove', ['torch', 'matches', 'kettle'], 1),
        ('Where are the matches?', 'shelf', ['tent', 'stove', 'bag'], 3)]),
    ('conv-030', 'the library', 'ABAB', [
        'The library is open late on Wednesdays now.',
        'Good, I work late on Mondays and Fridays.',
        'Is the fine for your books two pounds or five?',
        "Just one, they're only three days late."], [
        ('On which day is the library open late?', 'wednesdays', ['mondays', 'fridays', 'tuesdays'], 0),
        ('How many pounds is the fine?', 'one', ['two', 'five', 'three'], 3)]),
    ('conv-031', 'a picnic', 'ABCA', [
        'Is it still sunny enough for a picnic by the river?',
        'The clouds look dark over the hills.',
        'We could eat under the bridge if it rains.',
        "Let's risk it, and bring an umbrella."], [
        ('Where could they eat if it rains?', 'bridge', ['river', 'hills', 'trees'], 2),
        ('Where does it look dark?', 'hills', ['river', 'bridge', 'fields'], 1)]),
    ('conv-032', 'a job interview', 'ABAB', [
        'How did your interview go yesterday?',
        'Better than I thought, but the room was freezing.',
        "Mine told me I'd hear on Monday or Tuesday.",
        "I hear on Friday, they're seeing others until Thursday."], [
        ('When will the one interviewed yesterday get an answer?', 'friday', ['monday', 'tuesday', 'thursday'], 3),
        ('Until which day are other people being seen?', 'thursday', ['friday', 'monday', 'tuesday'], 3)]),
    ('conv-033', 'recycling day', 'ABCA', [
        'Is it recycling day tomorrow or Friday?',
        'Tomorrow, so the blue bin goes out tonight.',
        'The green one is already full of cans.',
        'Then put the bottles and boxes in the black one.'], [
        ('What is one of the bins full of?', 'cans', ['bottles', 'boxes', 'newspapers'], 2),
        ('Which bin is full?', 'green', ['blue', 'black', 'grey'], 2),
        ('Which bin will the bottles go in?', 'black', ['green', 'blue', 'grey'], 3)]),
    ('conv-034', 'a Spanish class', 'ABAB', [
        "How's your Spanish class going?",
        'The speaking and listening are fine, the grammar is hard.',
        'I practiced with a tutor, never with friends.',
        'My neighbour helps on Mondays, my teacher on Fridays.'], [
        ('What is hard?', 'grammar', ['speaking', 'listening', 'spelling'], 1),
        ('Who helps on Mondays?', 'neighbour', ['teacher', 'tutor', 'friend'], 3)]),
    ('conv-035', 'a muddy car', 'ABAB', [
        'The car is covered in mud after the trip.',
        "There's a car wash at the petrol station.",
        "It costs too much, I'll use a hose at home.",
        "Then I'll help, if you buy me lunch at the market."], [
        ('Where is the car wash?', 'station', ['home', 'market', 'garage'], 1),
        ('Where will the car be washed?', 'home', ['station', 'market', 'garage'], 2)]),
    ('conv-036', 'strawberries at the market', 'ABCA', [
        'These strawberries look amazing today.',
        "They're from a farm, and there are four boxes left.",
        "I'll take two boxes, and some honey too.",
        "Make that three, they won't last long."], [
        ('How many boxes does someone want, along with honey?', 'two', ['three', 'four', 'one'], 2),
        ('What number does someone change the order to?', 'three', ['two', 'four', 'eight'], 3),
        ('How many boxes are left?', 'four', ['two', 'three', 'five'], 1)]),
    ('conv-037', 'piano lessons', 'ABAB', [
        'How long have you been learning the piano?',
        'Nearly a year, since I gave up the guitar.',
        'I still play the cello every week.',
        'Next I want to try the drums.'], [
        ('Which instrument does one of them want to try?', 'drums', ['guitar', 'cello', 'harp'], 3),
        ('Which instrument was given up?', 'guitar', ['piano', 'cello', 'drums'], 1),
        ('Which instrument is played every week?', 'cello', ['piano', 'guitar', 'drums'], 2)]),
    ('conv-038', 'a parking ticket', 'ABCA', [
        'I got a parking ticket outside the gym.',
        'The signs by the library are just as confusing.',
        'You can appeal it at the town hall.',
        'I only stopped for a minute, not an hour.'], [
        ('Where did someone get a parking ticket?', 'gym', ['library', 'hall', 'station'], 0),
        ('Where can the ticket be appealed?', 'hall', ['gym', 'library', 'office'], 2),
        ('Where else are the signs confusing?', 'library', ['gym', 'hall', 'office'], 1)]),
    ('conv-039', 'swimming lessons', 'ABAB', [
        'The kids start swimming lessons on Tuesday.',
        'Mine go on Thursday, not Monday.',
        'They only need goggles, not floats or hats.',
        'Mine wore floats for the first month.'], [
        ('On which day do the lessons start?', 'tuesday', ['monday', 'thursday', 'wednesday'], 0),
        ('What do some of the kids need for their lessons?', 'goggles', ['floats', 'hats', 'caps'], 2),
        ('On which day do the other kids go?', 'thursday', ['tuesday', 'monday', 'friday'], 1)]),
    ('conv-040', 'a snow day', 'ABCA', [
        'The school is closed because of the snow.',
        "Let's build a snowman in the garden, not the park.",
        "I'll find a scarf, and some stones for the eyes.",
        'And a red pepper for the nose, there are no carrots.'], [
        ('What will be used for the eyes?', 'stones', ['carrots', 'coal', 'pepper'], 2),
        ('What will be used for the nose?', 'pepper', ['carrots', 'onion', 'stones'], 3),
        ('Where will the snowman be built?', 'garden', ['park', 'school', 'field'], 1)]),
    ('conv-041', 'a book left behind', 'ABAB', [
        'I left my book on the tram again.',
        'Ring the station, not the bus depot.',
        'Will they still have it next week?',
        'Yes, then it goes to the main office.'], [
        ('Where was the book left?', 'tram', ['bus', 'station', 'office', 'track', 'taxi'], 0),
        ('Which place should be called?', 'station', ['depot', 'office', 'police'], 1),
        ('Where do lost things go after a while?', 'office', ['depot', 'station', 'police'], 3)]),
    ('conv-042', 'meeting at a cafe', 'ABAB', [
        "Sorry I'm late, the traffic was awful.",
        'No problem, the rain made my train late too.',
        'Have you ordered coffee or juice?',
        'Just a pot of tea for both of us.'], [
        ('What did someone order?', 'tea', ['coffee', 'juice', 'chocolate'], 3),
        ('What was awful?', 'traffic', ['rain', 'train', 'weather'], 0)]),
    ('conv-043', 'house plants', 'ABAB', [
        'My plants are wilting by noon in this heat.',
        'Move them from the window to the shelf.',
        "Or by the door, where it's shady?",
        'The shelf, and water them at night, not in the morning.'], [
        ('Where should the plants go?', 'shelf', ['window', 'door', 'floor'], 1),
        ('When should the plants be watered?', 'night', ['morning', 'noon', 'eight'], 3)]),
    ('conv-044', 'a missing parcel', 'ABCA', [
        "My parcel says delivered, but it's not on the porch.",
        'Maybe your sister took it in, or a neighbour.',
        'They often leave things at the shop next door.',
        "I'll ask there, it's a present for my mum."], [
        ('Where are parcels often left?', 'shop', ['porch', 'door', 'garage'], 2),
        ('Who is the parcel for?', 'mum', ['sister', 'neighbour', 'brother'], 3)]),
    ('conv-045', 'concert seats', 'ABAB', [
        'Did you manage to get the concert tickets?',
        'Only for the balcony, the floor was sold out.',
        "Fine, I hate the front, it's too loud.",
        "Let's meet at the bar, not the main door."], [
        ('Which part was sold out?', 'floor', ['balcony', 'front', 'circle'], 1),
        ('Which part does one of them hate?', 'front', ['balcony', 'floor', 'bar'], 2),
        ('Where will they meet?', 'bar', ['door', 'front', 'balcony'], 3)]),
    ('conv-046', 'science homework', 'ABCA', [
        'Can someone help me with my science homework?',
        "I bet it's about the stars again, or the sun.",
        'I did the moon last year, it was easy.',
        'This week I have to draw Saturn.'], [
        ('What does someone have to draw?', 'saturn', ['stars', 'moon', 'jupiter'], 3),
        ('What did someone do last year?', 'moon', ['stars', 'sun', 'saturn'], 2)]),
    ('conv-047', 'babysitting', 'ABAB', [
        'Could you watch the kids from seven on Friday?',
        'Sure, do they still go to bed at eight?',
        'At nine now, after a bath and a story.',
        "Then I'll bring a puzzle, not a game."], [
        ('When do the kids go to bed now?', 'nine', ['eight', 'seven', 'ten'], 2),
        ('What will someone bring?', 'puzzle', ['game', 'story', 'book'], 3)]),
    ('conv-048', 'a charity race', 'ABCA', [
        'Are you running the charity race on Sunday?',
        'Yes, wait for me at the bridge, not the start.',
        "I'll be at the finish with a big sign.",
        "And I'll bring a flag to wave."], [
        ('Where should someone wait for the runner?', 'bridge', ['start', 'finish', 'bank'], 1),
        ('Where will someone stand with a sign?', 'finish', ['bridge', 'start', 'park'], 2)]),
    ('conv-049', 'the museum', 'ABAB', [
        'The museum has a whale skeleton on show.',
        'The kids loved the shark and the dinosaur last time.',
        "It's free on Sundays, and shut on Mondays.",
        "Then let's go early, Saturdays are always busy."], [
        ('What skeleton is on show?', 'whale', ['shark', 'dinosaur', 'lion'], 0),
        ('Which day is busy?', 'saturdays', ['sundays', 'mondays', 'fridays'], 3)]),
    ('conv-050', 'games night', 'ABCA', [
        'Shall we play chess or darts tonight?',
        'Cards, chess goes on for hours.',
        'Only because you think so hard about every move.',
        "Fine, I'll get crisps, there's no popcorn or chocolate."], [
        ('Which game will they play?', 'cards', ['chess', 'darts', 'pool'], 1),
        ('What will someone get to eat?', 'crisps', ['popcorn', 'chocolate', 'sweets'], 3)]),
    ('conv-051', 'a leaking ceiling', 'ABAB', [
        "There's water dripping into the bathroom again.",
        'It must be the roof, not the pipes.',
        'The kitchen and the hall are still dry.',
        "Then I'll call a builder in the morning."], [
        ('Which room has water dripping into it?', 'bathroom', ['kitchen', 'hall', 'basement'], 0),
        ('Where is the water coming from, according to one of them?', 'roof', ['pipes', 'kitchen', 'drain'], 1)]),
    ('conv-052', 'a jacket that is too small', 'ABCA', [
        "I ordered a jacket online but it's too small.",
        'My coat was too big, and I had a year to return it.',
        'Most shops give you a month, some only a week.',
        "Then I'll swap it for a jumper instead."], [
        ('What is too small?', 'jacket', ['coat', 'jumper', 'scarf'], 0),
        ('How long did someone have to return something?', 'year', ['month', 'week', 'fortnight'], 1)]),
    ('conv-053', 'the corner cafe', 'ABAB', [
        'Have you tried the cafe that opened on the corner?',
        'Yes, their scones are wonderful, the soup less so.',
        'I heard the tea is a bit bitter.',
        'Maybe, but the cakes make up for it.'], [
        ('What does one of them say is wonderful?', 'scones', ['soup', 'tea', 'muffins'], 1),
        ('What is said to be a bit bitter?', 'tea', ['soup', 'coffee', 'scones'], 2)]),
    ('conv-054', 'a podcast', 'ABAB', [
        "I've been listening to a great podcast about rockets.",
        'The one about planets, or the one about oceans?',
        'Neither, I play it at the gym and on the bus.',
        'Send me the link, I need something for the train.'], [
        ('What is the great podcast about?', 'rockets', ['planets', 'oceans', 'space'], 0),
        ('What does one of them need something for?', 'train', ['gym', 'bus', 'car'], 3)]),
    ('conv-055', 'something burning', 'ABCA', [
        'Is that toast burning, or the bread?',
        "Oh no, it's the pie, I forgot the timer.",
        'Open the windows before the alarm goes off.',
        "Too late, it's already louder than the kettle."], [
        ('What is burning?', 'pie', ['toast', 'bread', 'chicken'], 1),
        ('What did someone forget?', 'timer', ['alarm', 'kettle', 'phone'], 1)]),
    ('conv-056', 'a surprise party', 'ABAB', [
        "Don't mention the surprise party in front of her.",
        'Of course not, are we hiding in the garden?',
        "No, in the garage, she'll be home at six.",
        "Then I'll leave the balloons in the kitchen."], [
        ('Where will everyone hide?', 'garage', ['garden', 'kitchen', 'shed'], 2),
        ('Where will the balloons be left?', 'kitchen', ['garage', 'garden', 'shed'], 3)]),
    ('conv-057', 'a delayed flight', 'ABCA', [
        'Our flight is delayed by four hours.',
        'We should get a free meal at the desk.',
        'They give vouchers out after three hours.',
        "Then let's sit in the cafe for two hours."], [
        ('After how many hours are vouchers handed out?', 'three', ['four', 'two', 'nine'], 2),
        ('By how many hours is the flight delayed?', 'four', ['three', 'two', 'eight'], 0)]),
    ('conv-058', "the neighbour's tree", 'ABCA', [
        'The tree next door is blocking all our light.',
        "I thought they'd cut it back this summer.",
        'They said in the spring, after the winter storms.',
        "That's months away, I'll ask again in the autumn."], [
        ('When will the tree be cut back?', 'spring', ['summer', 'winter', 'autumn'], 2),
        ('When will someone ask again?', 'autumn', ['spring', 'summer', 'winter'], 3)]),
    ('conv-059', 'the match', 'ABAB', [
        'Did you watch the match last night?',
        'Only the second half, I was stuck at work.',
        'I watched it at the pub, not at home.',
        "I'll watch the goals on my phone later."], [
        ('Where was someone during the first half?', 'work', ['pub', 'home', 'school'], 1),
        ('Where did someone say they watched it?', 'pub', ['home', 'work', 'bar'], 2)]),
    ('conv-060', 'a phone plan', 'ABCA', [
        'My phone bill has gone up by a third.',
        'You should switch, mine is a quarter cheaper.',
        'Mine has unlimited data for half the price.',
        'Do the calls and texts come free as well?'], [
        ('By how much has a phone bill gone up?', 'third', ['quarter', 'half', 'fifth'], 0),
        ('How much cheaper is the plan of the one who says to switch?', 'quarter', ['third', 'half', 'tenth'], 1)]),
    ('conv-061', 'a barbecue', 'ABAB', [
        'Are we still having the barbecue on Sunday?',
        "Yes, I've already bought the corn.",
        "I'll make a big plate of salad then.",
        "Great, bring some chairs, I've got a cake."], [
        ('What has been bought?', 'corn', ['salad', 'chairs', 'burgers'], 1),
        ('What will one of them make?', 'salad', ['corn', 'cake', 'bread'], 2)]),
    ('conv-062', 'a lost earring', 'ABCA', [
        "I've lost one of my earrings somewhere in the house.",
        'It might be under the bed.',
        'Check the sofa, things always fall behind the cushions.',
        'Found it, it was in my shoe.'], [
        ('Where was the earring found?', 'shoe', ['bed', 'sofa', 'cushions'], 3),
        ('What do things always fall behind?', 'cushions', ['bed', 'shoe', 'shelf'], 2)]),
    ('conv-063', 'chickens next door', 'ABAB', [
        'The family next door keeps ducks in the yard.',
        'I heard chickens or goats there on Sunday.',
        'Just ducks, they give us eggs every Monday.',
        'Lucky you, I buy mine at the shop on Friday.'], [
        ('On which day are eggs given?', 'monday', ['sunday', 'friday', 'thursday'], 2),
        ('What does the family next door keep?', 'ducks', ['chickens', 'goats', 'pigs'], 0)]),
    ('conv-064', 'chores', 'ABCA', [
        'Whose turn is it to clean the bathroom?',
        'Not mine, I did the laundry yesterday.',
        "Fine, I'll do it if someone does the dishes.",
        "Deal, I'll wash up after dinner."], [
        ('What does someone want done in return?', 'dishes', ['laundry', 'bathroom', 'cooking'], 2),
        ('What did someone do yesterday?', 'laundry', ['dishes', 'bathroom', 'shopping'], 1)]),
    ('conv-065', 'a blocked road', 'ABAB', [
        'The main road is blocked near the bridge.',
        'Was it a crash, or did a van or bus break down?',
        'A tractor lost its load, apparently.',
        "Let's go through the village, past the school."], [
        ('What will they go through?', 'village', ['bridge', 'school', 'town'], 3),
        ('What lost its load?', 'tractor', ['van', 'bus', 'lorry'], 2)]),
    ('conv-066', 'tomato soup', 'ABCA', [
        "What's the secret to your tomato soup, is it basil?",
        'Roasting the tomatoes first with garlic.',
        'And a pinch of salt, not pepper, at the end.',
        "I'll try that tonight, it smells amazing."], [
        ('What are the tomatoes roasted with?', 'garlic', ['salt', 'basil', 'oil'], 1),
        ('What goes in at the end?', 'salt', ['pepper', 'garlic', 'oil'], 2)]),
    ('conv-067', 'winter boots', 'ABAB', [
        'I need some winter boots before it gets colder.',
        'The shop on the high street has coats and hats on sale.',
        'Do they have boots with a fur or wool lining?',
        'I saw some with fleece in the window.'], [
        ('What does one of them need?', 'boots', ['coats', 'hats', 'scarf'], 0),
        ('Which lining was in the window?', 'fleece', ['fur', 'wool', 'silk'], 3)]),
    ('conv-068', 'a pen for the rabbit', 'ABCA', [
        'The vet says the rabbit should run around more.',
        'We could build a bigger pen in the garden.',
        "I've got spare wood in the shed, not the garage.",
        "Perfect, let's start on Saturday."], [
        ('Where could the new pen go?', 'garden', ['shed', 'garage', 'yard'], 1),
        ('Where is the wood?', 'shed', ['garage', 'garden', 'loft'], 2)]),
    ('conv-069', 'a laptop problem', 'ABAB', [
        'My laptop keeps crashing every morning.',
        'Is it the battery, or the screen again?',
        'No, the fan is really loud now.',
        "Bring it over, I'll look at it tonight, not tomorrow."], [
        ('Which part is the problem?', 'fan', ['battery', 'screen', 'speaker'], 2),
        ('When will someone look at the laptop?', 'tonight', ['tomorrow', 'morning', 'monday'], 3)]),
]
# 1.2 (backlog B-04): more exchanges, same rules (content_conversation12.py)
if __import__('os').path.dirname(__file__) not in __import__('sys').path:
    __import__('sys').path.insert(0, __import__('os').path.dirname(__file__))
from content_conversation12 import EXCHANGES12, PRACTICE as PRACTICE12  # noqa: E402
EXCHANGES = EXCHANGES + EXCHANGES12

# words a conversation never uses: Lab matrix words (and their singular forms), call-sign, Echo caller and cast names
NAMES_EXTRA = {'dad', 'mum'}       # kinship words are fine; listed so the name check does not flag them

# the two-minute tutorial's exchanges (short, a woman and a man): played only there, never scored (FRESH-A M1); the
# tutorial plays an example and one practice step of up to two tries, so three exchanges cover it
TUTORIAL = {'conv-009', 'conv-025', 'conv-041'}

# questions whose kind the fixed turns name only twice (the answer and one said option); the other wrong options are
# things of the same kind that fit the question; the sim's caught-any-word bound covers the whole set
ONE_SAID = {'conv-028-q2'}

# words that hint at which option is right without hearing it (R17 amended: isolated blind readers won on them)
HINTS = {'already', 'finally', 'must', 'really', 'still', 'just', 'both', 'actually', 'instead', 'even', 'only'}

# R17 amended: the questions that both of two fresh sets of isolated blind readers (question and options only) got
# right, retired from scoring (2026-12-04; 25): practice only. They carry `practice: true`; the generator never asks them,
# and an exchange left with no other question plays only in listen-only blocks (js/engine/items/conversation-pick.js)
PRACTICE = {
    'conv-003-q2', 'conv-004-q1', 'conv-008-q2', 'conv-014-q1', 'conv-014-q2', 'conv-018-q1', 'conv-023-q2',
    'conv-031-q2', 'conv-037-q1', 'conv-040-q3', 'conv-045-q3', 'conv-048-q2', 'conv-049-q2', 'conv-051-q2',
    'conv-059-q1', 'conv-059-q2', 'conv-060-q1', 'conv-061-q2', 'conv-064-q1', 'conv-065-q1', 'conv-066-q1',
    'conv-067-q1', 'conv-067-q2', 'conv-068-q1', 'conv-068-q2',
    # and two of the same3 class (each right for one of the two reader sets): without the four retired questions of
    # its second talkers, the class's parts heard can no longer give each voice, the last, the longest and the busiest
    # talker 1/3 of the answers (R13); without these two (third-talker answers in the last turn) they can again
    'conv-012-q2', 'conv-026-q2'}


def _banned():
    import content_cast as CC
    import content_echo as CE
    import content_probe as CP
    import content_words as CW
    mx = {w for k, v in CP.vocab('matrix').items() if k != 'slots' for w in v}
    mx |= {'cup', 'glove', 'towel', 'shirt', 'coin', 'button', 'bowl', 'brick', 'doll', 'knife'}
    names = {n.lower() for n in CW.NAMES} | {n.lower() for n in CC.FEMALE + CC.MALE}
    names |= {n.lower() for n in CE.values().get('name', [])}
    return mx, names - NAMES_EXTRA


def items():
    """Exchanges as dicts (talkers, turns with role index and words, questions with ids, written wrong options and
    which of them sound like the answer)."""
    from common import norm_words
    from vocab11 import sound_alike
    out = []
    for cid, topic, roles, turns, qs in EXCHANGES:
        letters = sorted(set(roles))
        tt = [{'role': letters.index(r), 'text': t, 'words': norm_words(t)} for r, t in zip(roles, turns)]
        qq = []
        for k, (q, ans, wrong, ti) in enumerate(qs):
            e = {'id': f'{cid}-q{k + 1}', 'q': q, 'answer': ans, 'keys': [ans], 'foils': list(wrong),
                 'alike': [w for w in wrong if sound_alike(w, ans)], 'turn': ti, 'role': tt[ti]['role']}
            if cid in TUTORIAL:
                e['tutorial'] = True
            if e['id'] in PRACTICE or e['id'] in PRACTICE12:     # 1.2: retired by the blind readers (R17, 2026-12-11)
                e['practice'] = True
            qq.append(e)
        out.append({'id': cid, 'topic': topic, 'talkers': len(letters), 'turns': tt, 'questions': qq})
    return out


def said_options(c, q, played=None):
    """The question's written wrong options said somewhere in the exchange (or in the turns `played`)."""
    turns = c['turns'] if played is None else played
    said = {w for t in turns for w in t['words']}
    return [w for w in q['foils'] if w in said]


def check():
    """Content problems (R17): shape, banned words, the who rule (the answer said in a statement by its own talker
    only), the written wrong options (at least three; not the answer, a word of the question, a homophone or other form
    of the answer or of each other; real common words), the kind named at least three times (answer and two said
    options), the tutorial set."""
    import lexicon
    import phon
    from common import norm_words
    mx, names = _banned()
    errs = []
    seen = set()
    its = items()
    for c in its:
        cid = c['id']
        if cid in seen:
            errs.append(f'{cid}: duplicate id')
        seen.add(cid)
        if not 3 <= len(c['turns']) <= 5:
            errs.append(f'{cid}: {len(c["turns"])} turns')
        if c['talkers'] not in (2, 3) or len({t['role'] for t in c['turns']}) != c['talkers']:
            errs.append(f'{cid}: talkers')
        if any(a['role'] == b['role'] for a, b in zip(c['turns'], c['turns'][1:])):
            errs.append(f'{cid}: the same talker speaks twice in a row')
        # every talker states something: a voice that only asks questions could be ruled out of "Who said it?" by its
        # intonation alone (the generator also plays only parts in which every talker makes a statement)
        if len({t['role'] for t in c['turns'] if not t['text'].rstrip().endswith('?')}) != c['talkers']:
            errs.append(f'{cid}: a talker only asks questions')
        for i, t in enumerate(c['turns']):
            if len(re.findall(r'[.!?]', t['text'].rstrip('.!?'))) or not t['text'][-1] in '.?!':
                errs.append(f'{cid} t{i}: not one sentence')
            if not 3 <= len(t['words']) <= 14:
                errs.append(f'{cid} t{i}: {len(t["words"])} words')
            if re.search(r'\d', t['text']):
                errs.append(f'{cid} t{i}: digits')
            for w in t['words']:
                if w in mx:
                    errs.append(f'{cid} t{i}: Lab matrix word "{w}"')
                if w in names:
                    errs.append(f'{cid} t{i}: name "{w}"')
                if "'" not in w and not lexicon.known(w) and w not in ('lunchtime', 'campfire'):
                    errs.append(f'{cid} t{i}: "{w}" not in CMUdict')
        if not 2 <= len(c['questions']) <= 3:
            errs.append(f'{cid}: {len(c["questions"])} questions')
        for q in c['questions']:
            a, qid, t = q['answer'], q['id'], c['turns'][q['turn']]
            qw = set(norm_words(q['q']))
            if a not in t['words']:
                errs.append(f"{qid}: answer {a} not in turn {q['turn']}")
            if a in mx or a in names:
                errs.append(f"{qid}: answer {a} is a matrix word or a name")
            if a in qw:
                errs.append(f"{qid}: the question gives the answer away")
            if qw & HINTS:
                errs.append(f"{qid}: hint word(s) {sorted(qw & HINTS)} in the question")
            # who said it: a statement by the answer's own talker, and no other talker says the word or a form of it
            if t['text'].rstrip().endswith('?'):
                errs.append(f"{qid}: answer {a} is said inside a question (turn {q['turn']})")
            for j, o in enumerate(c['turns']):
                if o['role'] != q['role'] and any(w == a or lexicon.same_word(w, a) or phon.stems(w) & phon.stems(a)
                                                  for w in o['words']):
                    errs.append(f"{qid}: answer {a} is also said by another talker (turn {j})")
            wrong = q['foils']
            if len(wrong) < 3 or len(set(wrong)) != len(wrong):
                errs.append(f"{qid}: fewer than 3 written wrong options or duplicates")
            for k, f in enumerate(wrong):
                if f == a or lexicon.same_word(f, a):
                    errs.append(f"{qid}: option {f} sounds the same as the answer")
                elif phon.stems(f) & phon.stems(a):
                    errs.append(f"{qid}: option {f} is another form of {a}")
                if f in qw:
                    errs.append(f"{qid}: option {f} is a word of the question")
                if f in mx or f in names or f in phon.FUNCTION or f in phon.BLOCK or f in phon.NOT_OPTIONS:
                    errs.append(f"{qid}: option {f} is a matrix, name, function or blocked word")
                if not re.fullmatch(r"[a-z]+", f) or not lexicon.known(f):
                    errs.append(f"{qid}: option {f} is not one word in CMUdict")
                for g in wrong[k + 1:]:
                    if lexicon.same_word(f, g) or phon.stems(f) & phon.stems(g):
                        errs.append(f"{qid}: options {f} and {g} sound the same or are forms of one word")
            # R17: the question's kind is named at least three times (the answer and two said options)
            if c['id'] not in TUTORIAL and len(said_options(c, q)) < (1 if qid in ONE_SAID else 2):
                errs.append(f"{qid}: only {len(said_options(c, q))} written option(s) said in the exchange")
    ids = {q['id'] for c in its for q in c['questions']}
    if (PRACTICE | PRACTICE12) - ids:
        errs.append(f'PRACTICE: unknown question ids {sorted((PRACTICE | PRACTICE12) - ids)}')
    if any(q.get('tutorial') and q.get('practice') for c in its for q in c['questions']):
        errs.append('PRACTICE: a tutorial question is marked practice (the tutorial is never scored anyway)')
    tut = [c for c in its if c['id'] in TUTORIAL]
    if len(tut) != len(TUTORIAL) or any(c['talkers'] != 2 for c in tut):
        errs.append('TUTORIAL: unknown ids or not two talkers')
    for role in (0, 1):
        if not any(q['role'] == role for c in tut for q in c['questions']):
            errs.append(f'TUTORIAL: no question for role {role}')
    # the example (role 0) needs one option of each kind: said, sound-alike, neither
    def kinds(c, q):
        s = set(said_options(c, q))
        return {'said': bool(s), 'alike': any(w in q['alike'] and w not in s for w in q['foils']),
                'other': any(w not in s and w not in q['alike'] for w in q['foils'])}
    if not any(all(kinds(c, q).values()) for c in tut for q in c['questions'] if q['role'] == 0):
        errs.append('TUTORIAL: no role-0 question with a said, a sound-alike and another option (the example)')
    return errs


if __name__ == '__main__':
    import sys
    sys.path.insert(0, __import__('os').path.dirname(__file__))
    its = items()
    print(len(its), 'exchanges,', sum(len(c['turns']) for c in its), 'turns,', sum(len(c['questions']) for c in its),
          'questions,', sum(1 for c in its if c['talkers'] == 3), 'with three talkers')
    sc = [c for c in its if c['id'] not in TUTORIAL]
    scored = [[q for q in c['questions'] if not q.get('practice')] for c in sc]
    print(sum(map(len, scored)), 'scored questions in', sum(1 for x in scored if x), 'exchanges;',
          sum(1 for c in sc for q in c['questions'] if q.get('practice')), 'practice questions;',
          sum(1 for x in scored if not x), 'practice-only exchanges;', len(TUTORIAL), 'tutorial exchanges')
    for e in check():
        print(e)
