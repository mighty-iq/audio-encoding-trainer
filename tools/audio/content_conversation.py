"""Conversation exchanges (plan 1.1 D7; CONTRACTS-v1.1 §10): original scripted everyday exchanges of 3-5 turns, one
sentence each, between two or three talkers, with 2-3 gist questions each. Written for this app (CC BY-SA 4.0 with
the other texts); nothing is copied. No personal names, no Lab matrix word, no call-sign or cast name.

Each exchange: (id, topic, roles, turns, questions)
  roles      one letter per turn: who says it (A, B, C); talkers = number of distinct letters
  questions  (question, answer, foils, turn): `answer` is one word of turn `turn` (0-based) and the typed keyword;
             `foils` are sound-alikes of the answer (checked against CMUdict below; phon.py adds more for the engine)
Vocab entries (registry.py): vocab.conversations = [{id, topic, talkers, pair, f0gap, voices, turns: [{role, text,
words, clip}], questions: [{id, q, answer, keys, foils, turn, role}]}] for the exchanges whose every turn was voiced
and recognised (render_conversation.py).
"""
import re

EXCHANGES = [
    ('conv-001', 'moving house', 'ABAB', [
        'Are you still free to help me move on Saturday?',
        'Yes, but I have to leave by lunchtime.',
        "That's fine, the van comes at eight.",
        "Then I'll bring tape and some spare boxes."], [
        ('What comes at eight?', 'van', ['man', 'fan', 'pan', 'ban'], 2),
        ('What will they bring with the boxes?', 'tape', ['cape', 'type', 'tap', 'take'], 3)]),
    ('conv-002', 'ordering coffee', 'ABAB', [
        'What can I get you this morning?',
        'A large latte with oat milk, please.',
        'Would you like something to eat with that?',
        'Just one of those lemon muffins.'], [
        ('Which milk was asked for?', 'oat', ['goat', 'coat', 'boat', 'note'], 1),
        ('What kind of muffin?', 'lemon', ['melon', 'lesson', 'demon', 'level'], 3)]),
    ('conv-003', 'lost keys', 'ABCA', [
        'Has anyone seen my car keys?',
        'I think you left them by the kettle.',
        'No, they were hanging next to the door.',
        'Found them, they were in my coat pocket.'], [
        ('Where did one friend think the keys were?', 'kettle', ['metal', 'petal', 'pedal', 'cattle'], 1),
        ('Where were the keys in the end?', 'coat', ['boat', 'goat', 'note', 'vote'], 3)]),
    ('conv-004', 'a late train', 'ABAB', [
        'The train is running about ten minutes late.',
        "Then we'll miss the start of the play.",
        "Let's grab some soup while we wait.",
        'Good idea, I skipped lunch today.'], [
        ('What might they miss the start of?', 'play', ['tray', 'clay', 'pay', 'plate'], 1),
        ('What will they grab while they wait?', 'soup', ['soap', 'suit', 'scoop', 'group'], 2)]),
    ('conv-005', 'dinner plans', 'ABAB', [
        'Shall we cook tonight or order something in?',
        "Let's cook, there's fresh fish in the fridge.",
        "Then I'll make rice and a green salad.",
        "Perfect, and I'll open a bottle of wine."], [
        ('What is in the fridge?', 'fish', ['dish', 'wish', 'fizz', 'fix'], 1),
        ('What will go with the salad?', 'rice', ['ice', 'race', 'rise', 'price'], 2),
        ('What will be opened?', 'wine', ['line', 'vine', 'mine', 'wire'], 3)]),
    ('conv-006', 'a birthday present', 'ABCAB', [
        'What should we get Dad for his birthday?',
        'He keeps saying his old watch is broken.',
        'Or we could book him a boat trip.',
        'The boat trip sounds like more fun.',
        "Fine, I'll call about it tomorrow."], [
        ('What is broken?', 'watch', ['wash', 'match', 'watt', 'notch'], 1),
        ('What kind of trip came up?', 'boat', ['goat', 'vote', 'coat', 'bought'], 2)]),
    ('conv-007', 'a sore knee', 'ABAB', [
        'Did you go to the spin class yesterday?',
        'No, my knee was still too sore.',
        'You should try the swimming pool instead.',
        'Maybe, the water is easier on my joints.'], [
        ('What was too sore?', 'knee', ['key', 'need', 'neat', 'tea'], 1),
        ('What should be tried instead?', 'pool', ['tool', 'fool', 'pole', 'pull'], 2)]),
    ('conv-008', 'a hike on Sunday', 'ABAB', [
        'Are we still going hiking on Sunday?',
        'Only if the rain stops by morning.',
        'The forecast says it should clear up early.',
        'Then pack a flask and some snacks.'], [
        ('What has to stop by morning?', 'rain', ['train', 'lane', 'chain', 'grain'], 1),
        ('What should be packed with the snacks?', 'flask', ['mask', 'task', 'flash', 'flag'], 3)]),
    ('conv-009', 'a cracked phone', 'ABAB', [
        'I dropped my phone and the screen cracked.',
        "There's a repair shop next to the bank.",
        'Do they fix it while you wait?',
        'Yes, it took them about an hour last time.'], [
        ('What cracked?', 'screen', ['cream', 'green', 'scene', 'scream'], 0),
        ('What is the repair shop next to?', 'bank', ['tank', 'bunk', 'bark', 'back'], 1)]),
    ('conv-010', 'walking the dog', 'ABCA', [
        'Whose turn is it to walk the dog tonight?',
        'Not mine, I did it this morning.',
        "I'll take him, I could do with some fresh air.",
        "Don't forget the leash, it's on the hook."], [
        ('What could the walker do with?', 'air', ['hair', 'care', 'chair', 'ear'], 2),
        ('Where is the leash?', 'hook', ['book', 'hood', 'hoop', 'cook'], 3)]),
    ('conv-011', 'choosing a film', 'ABAB', [
        'Do you want to see the comedy or the thriller?',
        'The thriller, I hear the ending is great.',
        "Then let's sit near the back this time.",
        "Fine, but I'm getting the snacks."], [
        ('Where will they sit?', 'back', ['pack', 'bag', 'black', 'deck'], 2),
        ('What is the second talker getting?', 'snacks', ['snakes', 'snaps', 'stacks', 'tracks'], 3)]),
    ('conv-012', 'noise upstairs', 'ABCA', [
        'Did you hear the party upstairs last night?',
        'Yes, the music went on until three.',
        'I nearly knocked on their door at midnight.',
        "Let's leave them a polite note."], [
        ('What did someone nearly knock on?', 'door', ['floor', 'store', 'war', 'bore'], 2),
        ('What will they leave?', 'note', ['boat', 'coat', 'vote', 'nut'], 3)]),
    ('conv-013', 'a slow queue', 'ABAB', [
        'This queue is barely moving at all.',
        'The card machine at the front is broken.',
        'I only came in for milk and bread.',
        'Try the self checkout by the exit.'], [
        ('Which machine is broken?', 'card', ['cart', 'guard', 'yard', 'hard'], 1),
        ('What was needed besides milk?', 'bread', ['bed', 'thread', 'red', 'braid'], 2)]),
    ('conv-014', 'tomatoes', 'ABAB', [
        'The tomatoes are finally turning red.',
        'Have you been feeding them every week?',
        'Only water and some coffee grounds.',
        'Mine never grow, the slugs eat everything.'], [
        ('What went into the water?', 'grounds', ['pounds', 'sounds', 'hounds', 'crowns'], 2),
        ('What eats everything?', 'slugs', ['bugs', 'plugs', 'rugs', 'mugs'], 3)]),
    ('conv-015', 'a power cut', 'ABCA', [
        'The lights just went out again.',
        "It's the whole street, not just us.",
        "I'll find the candles under the sink.",
        "And I'll make sure the freezer stays shut."], [
        ('Who else lost power?', 'street', ['straight', 'treat', 'sweet', 'stream'], 1),
        ('Where are the candles?', 'sink', ['link', 'wink', 'pink', 'think'], 2)]),
    ('conv-016', 'the dentist', 'ABAB', [
        'I have to book a checkup with the dentist.',
        'They had a free slot on Thursday afternoon.',
        "Thursday is bad, I'm at work until five.",
        'Then ask about the early morning ones.'], [
        ('Which day had a free slot?', 'thursday', ['tuesday', 'thirsty', 'birthday', 'jersey'], 1),
        ('Where is the first talker until five?', 'work', ['walk', 'word', 'worm', 'perk'], 2)]),
    ('conv-017', 'a borrowed book', 'ABAB', [
        'Have you finished the book I lent you?',
        "Almost, I'm on the very last page.",
        'No rush, but my sister wants it next.',
        "I'll bring it back on Friday."], [
        ('Where is the reader?', 'page', ['cage', 'wage', 'pain', 'pace'], 1),
        ('Who wants the book next?', 'sister', ['mister', 'blister', 'twister', 'sitter'], 2)]),
    ('conv-018', 'the bus stop', 'ABCA', [
        'Does the number nine bus still stop here?',
        'Not anymore, the stop is on the corner now.',
        "It's outside the post office, across the road.",
        "Thanks, I'd have waited here all day."], [
        ('Which office is the stop outside?', 'post', ['most', 'toast', 'host', 'coast'], 2),
        ('Where is the stop now?', 'corner', ['border', 'quarter', 'porter', 'order'], 1)]),
    ('conv-019', 'holiday photos', 'ABAB', [
        'Did you take many photos on your trip?',
        'Hundreds, mostly of the beach and the cliffs.',
        'Was the sea calm enough to swim in?',
        'Only in the mornings, the waves got big later.'], [
        ('What were most photos of, besides the cliffs?', 'beach', ['peach', 'speech', 'reach', 'bench'], 1),
        ('What got big later?', 'waves', ['caves', 'saves', 'wakes', 'weighs'], 3)]),
    ('conv-020', "a car that won't start", 'ABCA', [
        "My car won't start again this morning.",
        "It's probably the battery, it's been so cold.",
        "I've got cables in the boot if you need them.",
        'Thanks, can you give me a jump before work?'], [
        ('What is probably the problem?', 'battery', ['gallery', 'pottery', 'lottery', 'flattery'], 1),
        ('Where are the cables?', 'boot', ['boat', 'root', 'suit', 'foot'], 2)]),
    ('conv-021', 'the puppy', 'ABAB', [
        'How is the puppy settling in?',
        "She's lovely, but she chews everything.",
        'Mine loved chewing old slippers.',
        'Ours prefers the legs of the kitchen table.'], [
        ('What did the other dog love chewing?', 'slippers', ['zippers', 'clippers', 'flippers', 'sleepers'], 2),
        ('What does the puppy chew?', 'table', ['cable', 'label', 'stable', 'fable'], 3)]),
    ('conv-022', 'the cat next door', 'ABCA', [
        'Has anyone seen the grey cat from next door?',
        'I saw it sitting on the wall this morning.',
        'It was sleeping under my car an hour ago.',
        'Good, the owners were getting worried.'], [
        ('Where was the cat sitting?', 'wall', ['ball', 'hall', 'fall', 'mall'], 1),
        ('Where was it sleeping?', 'car', ['bar', 'jar', 'star', 'cart'], 2),
        ('What colour is the cat?', 'grey', ['clay', 'tray', 'great', 'grave'], 0)]),
    ('conv-023', 'the bake sale', 'ABAB', [
        'Are you making anything for the bake sale?',
        "I thought I'd try those chocolate cookies again.",
        'The ones that burned last time?',
        "Yes, but this time I'll use a timer."], [
        ('What happened last time?', 'burned', ['turned', 'learned', 'earned', 'burst'], 2),
        ('What will be used this time?', 'timer', ['tiger', 'timber', 'climber', 'liner'], 3)]),
    ('conv-024', 'the school play', 'ABCA', [
        'Our daughter got a part in the school play.',
        "That's wonderful, which part is she playing?",
        "She's the queen, so she has the most lines.",
        "We've been going over them every evening."], [
        ('Which part is she playing?', 'queen', ['keen', 'green', 'cream', 'clean'], 2),
        ('What does she have the most of?', 'lines', ['mines', 'signs', 'vines', 'limes'], 2)]),
    ('conv-025', 'a bike for work', 'ABAB', [
        "I'm thinking of buying a bike for work.",
        'A second hand one would be much cheaper.',
        'True, but I want good lights and a lock.',
        'Then try the shop by the station.'], [
        ('What is wanted besides lights?', 'lock', ['rock', 'clock', 'log', 'lack'], 2),
        ('Where is the shop?', 'station', ['nation', 'ration', 'section', 'session'], 3)]),
    ('conv-026', 'the gas bill', 'ABCA', [
        'The gas bill arrived this morning.',
        'How much do we each owe this month?',
        'About a third of it, so not too bad.',
        "I'll put the total on the fridge door."], [
        ('Which bill arrived?', 'gas', ['cash', 'glass', 'gap', 'mass'], 0),
        ('Where will the total go?', 'fridge', ['bridge', 'ridge', 'fudge', 'fringe'], 3)]),
    ('conv-027', 'a haircut', 'ABAB', [
        'Your hair looks great, did you get it cut?',
        'Yes, at the little place near the market.',
        'Was it expensive?',
        'Not at all, and they gave me free coffee.'], [
        ('Where is the place?', 'market', ['target', 'carpet', 'marker', 'parking'], 1),
        ('What did they give away?', 'coffee', ['toffee', 'copy', 'coffin', 'cookie'], 3)]),
    ('conv-028', 'a wedding in June', 'ABCA', [
        'Are you going to the wedding in June?',
        'Yes, but I still need a dress.',
        "I've got one you could borrow if you like.",
        'And I can give you both a lift.'], [
        ('When is the wedding?', 'june', ['moon', 'tune', 'dune', 'soon'], 0),
        ('What is still needed?', 'dress', ['press', 'chess', 'mess', 'desk'], 1),
        ('What is offered at the end?', 'lift', ['gift', 'list', 'left', 'lip'], 3)]),
    ('conv-029', 'packing for camping', 'ABAB', [
        'Did you remember to pack the tent?',
        'Yes, and the sleeping bags and the stove.',
        'What about matches for the campfire?',
        "Oh no, they're still on the kitchen shelf."], [
        ('What was packed besides the bags?', 'stove', ['stone', 'drove', 'grove', 'stoke'], 1),
        ('Where are the matches?', 'shelf', ['self', 'shell', 'chef', 'elf'], 3)]),
    ('conv-030', 'the library', 'ABAB', [
        'The library is open late on Wednesdays now.',
        'Good, I can return these books after work.',
        'Do you have to pay a fine?',
        "Only a small one, they're three days late."], [
        ('What will be returned?', 'books', ['hooks', 'cooks', 'looks', 'box'], 1),
        ('What might have to be paid?', 'fine', ['line', 'vine', 'sign', 'mine'], 2)]),
    ('conv-031', 'a picnic', 'ABCA', [
        'Is it still sunny enough for a picnic?',
        'The clouds look dark over the hills.',
        'We could eat under the bridge if it rains.',
        "Let's risk it and bring an umbrella."], [
        ('What looks dark?', 'clouds', ['crowds', 'clowns', 'crowns', 'cows'], 1),
        ('Where are the clouds?', 'hills', ['pills', 'bills', 'mills', 'heels'], 1),
        ('Where could they eat if it rains?', 'bridge', ['ridge', 'fridge', 'bride', 'grid'], 2)]),
    ('conv-032', 'a job interview', 'ABAB', [
        'How did your interview go yesterday?',
        'Better than I thought, but the room was freezing.',
        "Did they say when you'd hear back?",
        'By the end of the week, I hope.'], [
        ('What was the room like?', 'freezing', ['sneezing', 'pleasing', 'seizing', 'teasing'], 1),
        ('When is the answer coming?', 'week', ['peak', 'cheek', 'wake', 'leak'], 3)]),
    ('conv-033', 'recycling day', 'ABCA', [
        'Is it recycling day tomorrow or Friday?',
        'Tomorrow, so the bins go out tonight.',
        'The green one is already full of bottles.',
        'Then squash the boxes before you add more.'], [
        ('What goes out tonight?', 'bins', ['pins', 'tins', 'beans', 'wins'], 1),
        ('What is the green one full of?', 'bottles', ['battles', 'models', 'beetles', 'bubbles'], 2),
        ('What should be squashed?', 'boxes', ['foxes', 'taxes', 'boxers', 'buses'], 3)]),
    ('conv-034', 'a Spanish class', 'ABAB', [
        "How's your Spanish class going?",
        'Slowly, the grammar is really hard for me.',
        'Do you ever practice with anyone?',
        'My neighbour helps me every Monday.'], [
        ('What is hard?', 'grammar', ['hammer', 'glamour', 'drummer', 'gamer'], 1),
        ('When does the neighbour help?', 'monday', ['sunday', 'someday', 'money', 'muddy'], 3)]),
    ('conv-035', 'a muddy car', 'ABAB', [
        'The car is covered in mud after the trip.',
        "There's a car wash at the petrol station.",
        "It costs too much, I'll use a hose at home.",
        "Then I'll help, if you buy me lunch."], [
        ('What is the car covered in?', 'mud', ['bud', 'mad', 'mug', 'nut'], 0),
        ('What will be used at home?', 'hose', ['nose', 'rose', 'hold', 'house'], 2),
        ('What is the price of the help?', 'lunch', ['bunch', 'punch', 'launch', 'munch'], 3)]),
    ('conv-036', 'strawberries at the market', 'ABCA', [
        'These strawberries look amazing today.',
        "They're from a farm just up the road.",
        "I'll take two boxes, and some honey too.",
        "Make that three, they won't last long."], [
        ('Where are the strawberries from?', 'farm', ['charm', 'arm', 'form', 'harm'], 1),
        ('What else will be taken?', 'honey', ['money', 'bunny', 'funny', 'sunny'], 2)]),
    ('conv-037', 'piano lessons', 'ABAB', [
        'How long have you been learning the piano?',
        'Nearly a year, but I only practice at weekends.',
        'Can you play anything yet?',
        'A few easy songs and one slow waltz.'], [
        ('What can be played, besides the waltz?', 'songs', ['sons', 'gongs', 'sings', 'tongs'], 3),
        ('What slow piece can be played?', 'waltz', ['vaults', 'faults', 'salts', 'walls'], 3)]),
    ('conv-038', 'a parking ticket', 'ABCA', [
        'I got a parking ticket outside the gym.',
        'The signs there are really confusing.',
        'You can appeal it online within two weeks.',
        'I will, I only stopped for a minute.'], [
        ('What did someone get?', 'ticket', ['pocket', 'picket', 'wicket', 'thicket'], 0),
        ('Where was the car parked?', 'gym', ['jam', 'gem', 'gin', 'dim'], 0)]),
    ('conv-039', 'swimming lessons', 'ABAB', [
        'The kids start swimming lessons next week.',
        'At the leisure centre or the school pool?',
        'The leisure centre, it has a shallow end.',
        'Good, mine were scared of deep water.'], [
        ('What kind of end does the pool have?', 'shallow', ['shadow', 'hollow', 'fellow', 'yellow'], 2),
        ('What kind of water scared the kids?', 'deep', ['cheap', 'keep', 'dip', 'beep'], 3)]),
    ('conv-040', 'a snow day', 'ABCA', [
        'The school is closed because of the snow.',
        "Then let's build a snowman in the garden.",
        "I'll find a scarf and an old hat for him.",
        'And use a carrot for the nose.'], [
        ('What will go on the snowman with the hat?', 'scarf', ['carve', 'scar', 'scarce', 'starve'], 2),
        ('What is the nose?', 'carrot', ['parrot', 'merit', 'ferret', 'carol'], 3)]),
    ('conv-041', 'an umbrella left behind', 'ABAB', [
        'I left my umbrella on the bus again.',
        'Call the depot, they keep things for a week.',
        'Do you know their number?',
        "It's on the receipt in my wallet."], [
        ('Where was the umbrella left?', 'bus', ['boss', 'buzz', 'fuss', 'bath'], 0),
        ('Where is the receipt?', 'wallet', ['ballot', 'pallet', 'walnut', 'bullet'], 3)]),
    ('conv-042', 'meeting at a cafe', 'ABAB', [
        "Sorry I'm late, the traffic was awful.",
        'No problem, I only just got here myself.',
        'Have you ordered yet?',
        'Just a pot of tea for both of us.'], [
        ('What made the first talker late?', 'traffic', ['graphic', 'tragic', 'tracking', 'trapping'], 0),
        ('What did the other talker order?', 'tea', ['key', 'pea', 'sea', 'tree'], 3)]),
    ('conv-043', 'house plants', 'ABAB', [
        'All my plants are wilting in this heat.',
        'Try moving them away from the window.',
        'And water them more often?',
        "Only at night, when it's cooler."], [
        ('What is wilting?', 'plants', ['plans', 'pants', 'planks', 'chants'], 0),
        ('When should they be watered?', 'night', ['light', 'kite', 'bite', 'nice'], 3)]),
    ('conv-044', 'a missing parcel', 'ABCA', [
        "My parcel says delivered, but it isn't here.",
        'Did you check under the porch?',
        'They sometimes leave things at the shop next door.',
        "I'll ask them, it's a present for my mum."], [
        ('Where should the first talker check?', 'porch', ['torch', 'perch', 'pouch', 'scorch'], 1),
        ('What is in the parcel?', 'present', ['pleasant', 'peasant', 'prevent', 'percent'], 3)]),
    ('conv-045', 'concert seats', 'ABAB', [
        'Did you manage to get the concert tickets?',
        'Only for the balcony, the floor was sold out.',
        'The balcony is fine, the sound is better up there.',
        "Let's meet at the bar before it starts."], [
        ('What was sold out?', 'floor', ['door', 'four', 'store', 'flaw'], 1),
        ('Where will they meet?', 'bar', ['car', 'jar', 'star', 'bark'], 3)]),
    ('conv-046', 'science homework', 'ABCA', [
        'Can someone help me with my science homework?',
        'What is it about this week?',
        "It's about the moon, isn't it?",
        'Yes, and I have to draw the rings of Saturn.'], [
        ('What is the homework about?', 'moon', ['spoon', 'noon', 'tune', 'soon'], 2),
        ('What has to be drawn?', 'rings', ['wings', 'kings', 'things', 'strings'], 3)]),
    ('conv-047', 'babysitting', 'ABAB', [
        'Could you watch the kids on Friday evening?',
        'Sure, do they still go to bed at eight?',
        'Yes, after a bath and a story.',
        "Then I'll bring a puzzle for them."], [
        ('What comes before the story?', 'bath', ['path', 'math', 'bat', 'both'], 2),
        ('What will the sitter bring?', 'puzzle', ['puddle', 'muzzle', 'muscle', 'puppet'], 3)]),
    ('conv-048', 'a charity race', 'ABCA', [
        'Are you running the charity race this year?',
        "Yes, I've been training every morning.",
        "I'll be at the finish line with a sign.",
        'Make it big, so we can see it.'], [
        ('What kind of race?', 'charity', ['clarity', 'parity', 'rarity'], 0),
        ('What will be held up at the finish?', 'sign', ['mine', 'fine', 'shine', 'spine'], 2)]),
    ('conv-049', 'the museum', 'ABAB', [
        'The museum has a whale skeleton on show.',
        'The kids would love that, is it expensive?',
        "It's free on the first Sunday.",
        "Then let's go early, before the crowds."], [
        ('What skeleton is on show?', 'whale', ['sail', 'snail', 'wheel', 'mail'], 0),
        ('What do they want to beat?', 'crowds', ['clouds', 'crowns', 'cows', 'crows'], 3)]),
    ('conv-050', 'games night', 'ABCA', [
        'Shall we play cards or a board game tonight?',
        'Cards, the board games always take too long.',
        'Only because you think so hard about every move.',
        "Fine, cards it is, I'll get the snacks."], [
        ('What will they play?', 'cards', ['guards', 'yards', 'carts', 'cords'], 3),
        ('What do the board games take?', 'long', ['song', 'wrong', 'lung', 'lawn'], 1)]),
    ('conv-051', 'a leaking ceiling', 'ABAB', [
        "There's water dripping from the bathroom ceiling.",
        'It might be a loose tile on the roof.',
        'Can you climb up and have a look?',
        "Not in this storm, I'll call a builder tomorrow."], [
        ('What might be loose?', 'tile', ['pile', 'file', 'tail', 'mile'], 1),
        ('What stops the climb today?', 'storm', ['form', 'swarm', 'store', 'sport'], 3)]),
    ('conv-052', 'a jacket that is too small', 'ABCA', [
        "I ordered a jacket online but it's too small.",
        'Can you send it back for free?',
        'Most shops let you return things within a month.',
        "I'll swap it for a bigger size."], [
        ('What was ordered?', 'jacket', ['racket', 'packet', 'bracket', 'jagged'], 0),
        ('Within how long can things go back?', 'month', ['mouth', 'munch', 'mint', 'moth'], 2)]),
    ('conv-053', 'the corner cafe', 'ABAB', [
        'Have you tried the cafe that opened on the corner?',
        'Yes, their cheese scones are wonderful.',
        'I heard the coffee is a bit bitter.',
        'Maybe, but the cakes make up for it.'], [
        ('Which scones are wonderful?', 'cheese', ['chess', 'peas', 'keys', 'tease'], 1),
        ('How is the coffee?', 'bitter', ['butter', 'better', 'litter', 'sitter'], 2)]),
    ('conv-054', 'a podcast', 'ABAB', [
        "I've been listening to a great podcast about space.",
        'Is it the one with the astronaut interviews?',
        'No, this one is about the history of rockets.',
        'Send me the link, I need something for the bus.'], [
        ('What is the podcast about?', 'space', ['spice', 'pace', 'place', 'spade'], 0),
        ('The history of what?', 'rockets', ['pockets', 'sockets', 'lockets', 'rackets'], 2)]),
    ('conv-055', 'something burning', 'ABCA', [
        "Something smells like it's burning in the kitchen.",
        'Oh no, I forgot the pie in the oven.',
        'Open the windows before the alarm goes off.',
        'Too late, I can already hear it beeping.'], [
        ('What is in the oven?', 'pie', ['buy', 'tie', 'pay', 'pine'], 1),
        ('What can be heard already?', 'beeping', ['keeping', 'sleeping', 'peeping', 'weeping'], 3)]),
    ('conv-056', 'a surprise party', 'ABAB', [
        "Don't mention the surprise party in front of her.",
        'Of course not, is everyone hiding in the garage?',
        "Yes, and we'll switch the lights off at six.",
        "I'll bring the balloons and some candles."], [
        ('What will be switched off?', 'lights', ['kites', 'bites', 'nights', 'likes'], 2),
        ('What will be brought with the candles?', 'balloons', ['baboons', 'lagoons', 'saloons'], 3)]),
    ('conv-057', 'a delayed flight', 'ABCA', [
        'Our flight is delayed until this evening.',
        'Can we get a free meal at the desk?',
        'The airline gives them out after three hours.',
        "Then let's find a quiet corner and wait."], [
        ('What might they get for free?', 'meal', ['deal', 'mail', 'mill', 'seal'], 1),
        ('Where would they get it?', 'desk', ['disk', 'dusk', 'deck', 'mask'], 1)]),
    ('conv-058', "the neighbour's tree", 'ABCA', [
        'The tree next door is blocking all our light.',
        'Have you asked them to cut it back?',
        "They said they'd do it in the spring.",
        "That's months away, I'll ask again."], [
        ('What is blocking the light?', 'tree', ['three', 'free', 'tea', 'true'], 0),
        ('When will it be cut?', 'spring', ['string', 'sprint', 'sing', 'spin'], 2)]),
    ('conv-059', 'the match', 'ABAB', [
        'Did you watch the match last night?',
        'Only the second half, I was stuck at work.',
        'You missed a brilliant goal in the first minute.',
        "I'll watch the highlights on my phone later."], [
        ('What was missed in the first minute?', 'goal', ['coal', 'hole', 'gold', 'goat'], 2),
        ('Where was the other talker stuck?', 'work', ['walk', 'word', 'worm', 'perk'], 1)]),
    ('conv-060', 'a phone plan', 'ABCA', [
        'My phone bill has gone up again.',
        'You should switch to a cheaper plan.',
        'Mine has unlimited data for half the price.',
        "Send me the details and I'll compare them."], [
        ('What should be switched?', 'plan', ['plane', 'pan', 'plant', 'clan'], 1),
        ('Half the what?', 'price', ['prize', 'rice', 'pride', 'slice'], 2)]),
    ('conv-061', 'a barbecue', 'ABAB', [
        'Are we still having the barbecue on Sunday?',
        "Yes, I've already bought the corn.",
        "I'll make a big plate of salad then.",
        'Great, and bring some chairs if you can.'], [
        ('What has been bought?', 'corn', ['horn', 'torn', 'born', 'cone'], 1),
        ('What should be brought?', 'chairs', ['shares', 'cheers', 'stairs', 'hairs'], 3)]),
    ('conv-062', 'a lost earring', 'ABCA', [
        "I've lost one of my earrings somewhere in the house.",
        'Did you look under the bed?',
        'Check the sofa, things always fall behind the cushions.',
        'Found it, it was in my shoe.'], [
        ('Where was the first place to look?', 'bed', ['bad', 'head', 'red', 'bid'], 1),
        ('Where was the earring?', 'shoe', ['show', 'chew', 'shy', 'two'], 3)]),
    ('conv-063', 'chickens next door', 'ABAB', [
        'The family next door keeps chickens in the yard.',
        'Do they ever give you any eggs?',
        'Every Monday, a whole box of them.',
        'Lucky you, I have to buy mine at the shop.'], [
        ('What do they keep?', 'chickens', ['kitchens', 'kittens', 'thickens', 'pickles'], 0),
        ('What do they give away?', 'eggs', ['legs', 'pegs', 'kegs', 'ex'], 1),
        ('Where are the others bought?', 'shop', ['chop', 'ship', 'shot', 'top'], 3)]),
    ('conv-064', 'chores', 'ABCA', [
        'Whose turn is it to clean the bathroom?',
        'I did it last week, so not mine.',
        "Fine, I'll do it if someone else does the dishes.",
        "Deal, I'll wash up after dinner."], [
        ('What must someone else do?', 'dishes', ['wishes', 'fishes', 'ditches', 'misses'], 2),
        ('When will the washing up happen?', 'dinner', ['winner', 'thinner', 'sinner', 'inner'], 3)]),
    ('conv-065', 'a blocked road', 'ABAB', [
        'The main road is blocked near the bridge.',
        'Is there an accident or just road works?',
        'A lorry lost its load, apparently.',
        "Let's take the back road through the village."], [
        ('What lost its load?', 'lorry', ['sorry', 'quarry', 'glory', 'story'], 2),
        ('Where is the road blocked?', 'bridge', ['ridge', 'fridge', 'bride', 'bring'], 0)]),
    ('conv-066', 'tomato soup', 'ABCA', [
        "What's the secret to your tomato soup?",
        'Roasting the tomatoes first with garlic.',
        'And a pinch of salt at the end.',
        "I'll try that tonight, it smells amazing."], [
        ('What kind of soup?', 'tomato', ['potato', 'tomorrow', 'automate'], 0),
        ('A pinch of what?', 'salt', ['fault', 'vault', 'halt', 'sold'], 2)]),
    ('conv-067', 'winter boots', 'ABAB', [
        'I need some winter boots before it gets colder.',
        'The shop on the high street has a sale on.',
        'Do they have tall ones with a fur lining?',
        'I think so, I saw some in the window.'], [
        ('What is needed before it gets colder?', 'boots', ['boats', 'roots', 'suits', 'bouts'], 0),
        ('What does the shop have on?', 'sale', ['tail', 'mail', 'seal', 'sell'], 1),
        ('What lining?', 'fur', ['far', 'fun', 'firm', 'fern'], 2)]),
    ('conv-068', 'a pen for the rabbit', 'ABCA', [
        'The vet says the rabbit should run around more.',
        'We could build a bigger pen in the garden.',
        "I've got some spare wood in the shed.",
        "Perfect, let's start on Saturday."], [
        ('Who said the rabbit should run more?', 'vet', ['bet', 'jet', 'net', 'vat'], 0),
        ('What could they build?', 'pen', ['hen', 'den', 'pin', 'pan'], 1),
        ('Where is the wood?', 'shed', ['bed', 'red', 'shade', 'head'], 2)]),
    ('conv-069', 'a laptop problem', 'ABAB', [
        'My laptop keeps crashing every few minutes.',
        'Have you tried turning it off and on again?',
        'Twice, and now the fan is really loud.',
        "Bring it over, I'll take a look tonight."], [
        ('What does the laptop keep doing?', 'crashing', ['crushing', 'clashing', 'trashing', 'cashing'], 0),
        ('What is really loud?', 'fan', ['van', 'man', 'pan', 'fin'], 2)]),
]

# words a conversation never uses: Lab matrix words (and their singular forms), call-sign, Echo caller and cast names
NAMES_EXTRA = {'dad', 'mum'}       # kinship words are fine; listed so the name check does not flag them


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
    """Exchanges as dicts (talkers, turns with role index and words, questions with ids)."""
    from common import norm_words
    out = []
    for cid, topic, roles, turns, qs in EXCHANGES:
        letters = sorted(set(roles))
        tt = [{'role': letters.index(r), 'text': t, 'words': norm_words(t)} for r, t in zip(roles, turns)]
        qq = []
        for k, (q, ans, foils, ti) in enumerate(qs):
            qq.append({'id': f'{cid}-q{k + 1}', 'q': q, 'answer': ans, 'keys': [ans], 'foils': list(foils), 'turn': ti,
                       'role': tt[ti]['role']})
        out.append({'id': cid, 'topic': topic, 'talkers': len(letters), 'turns': tt, 'questions': qq})
    return out


def check():
    """Content problems: shape, banned words, answers in their turn, foils that do not sound like the answer."""
    import lexicon
    import phon
    from common import norm_words
    mx, names = _banned()
    errs = []
    seen = set()
    for c in items():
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
        allw = set()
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
            allw |= set(t['words'])
        if not 2 <= len(c['questions']) <= 3:
            errs.append(f'{cid}: {len(c["questions"])} questions')
        for q in c['questions']:
            a = q['answer']
            if a not in c['turns'][q['turn']]['words']:
                errs.append(f"{q['id']}: answer {a} not in turn {q['turn']}")
            if a in mx or a in names:
                errs.append(f"{q['id']}: answer {a} is a matrix word or a name")
            if any(a == w for w in norm_words(q['q'])):
                errs.append(f"{q['id']}: the question gives the answer away")
            if len(q['foils']) < 3 or len(set(q['foils'])) != len(q['foils']):
                errs.append(f"{q['id']}: fewer than 3 foils or duplicates")
            for f in q['foils']:
                if f == a or lexicon.same_word(f, a):
                    errs.append(f"{q['id']}: foil {f} sounds the same as the answer")
                elif phon.stems(f) & phon.stems(a):
                    errs.append(f"{q['id']}: foil {f} is another form of {a}")
                elif f in allw:
                    errs.append(f"{q['id']}: foil {f} is said in the exchange")
                elif f in mx:
                    errs.append(f"{q['id']}: foil {f} is a matrix word")
                elif not lexicon.known(f):
                    errs.append(f"{q['id']}: foil {f} not in CMUdict")
                elif lexicon.phon_distance(f, a) > 2 or lexicon.syllables(f) != lexicon.syllables(a):
                    errs.append(f"{q['id']}: foil {f} is not a sound-alike of {a} "
                                f"(distance {lexicon.phon_distance(f, a)}, syllables {lexicon.syllables(f)}/"
                                f"{lexicon.syllables(a)})")
    return errs


if __name__ == '__main__':
    import sys
    sys.path.insert(0, __import__('os').path.dirname(__file__))
    its = items()
    print(len(its), 'exchanges,', sum(len(c['turns']) for c in its), 'turns,', sum(len(c['questions']) for c in its),
          'questions,', sum(1 for c in its if c['talkers'] == 3), 'with three talkers')
    for e in check():
        print(e)
