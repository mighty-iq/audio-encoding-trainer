"""Conversation exchanges added in 1.2 (backlog B-04: a daily player ran through the 69 of 1.1 in weeks). Written for
this app (CC BY-SA 4.0 with the other texts), nothing copied; same format and rules as content_conversation.py, whose
items() and check() take these too (R17 amended: neutral questions, wrong options at least as typical as the answer,
at least two of them said in the exchange; the answer stated by one talker only). The lead's isolated blind readers
check every new question (tools/audio/conv_blind.py writes their set) before it is scored. Verdict (requests.md
2026-12-11 01:51 UTC): two sets of isolated fresh readers scored 0.381 and 0.373 against chance 0.250; the 44 questions
that both sets got right are PRACTICE here (content_conversation.items() marks them `practice: true`: never asked), the
other 90 are scored, and an exchange left without a scored question plays only in listen-only blocks, as in 1.1.
"""

EXCHANGES12 = [
    ('conv-070', 'buying a sofa', 'ABAB', [
        'I saw a grey sofa in the sale for half price.',
        'That shade shows every mark, the green or the blue is better.',
        'The blue one is too long for our living room.',
        "Then let's measure the wall by the window tonight."], [
        ('Which color was the sofa in the sale?', 'grey', ['green', 'blue', 'black'], 0),
        ('What will they measure?', 'wall', ['window', 'room', 'door'], 3)]),
    ('conv-071', 'the gym timetable', 'ABCA', [
        'The yoga class is on Thursday evenings now.',
        'I prefer the boxing class on Tuesday mornings.',
        'The dance class is cancelled, and the pool shuts on Wednesday.',
        "Then let's meet in the gym cafe on Friday."], [
        ('On which day is the yoga class?', 'thursday', ['tuesday', 'wednesday', 'friday'], 0),
        ('Which class does someone prefer?', 'boxing', ['yoga', 'dance', 'spinning'], 1),
        ('What shuts on Wednesday?', 'pool', ['gym', 'cafe', 'sauna'], 2)]),
    ('conv-072', 'a lift to work', 'ABAB', [
        'My car is at the garage, can you drive me to the office?',
        'Sure, but I leave at seven, not eight.',
        "That's fine, I start at ten today.",
        "Then I'll pick you up outside the bakery."], [
        ('At what time does the driver leave?', 'seven', ['eight', 'ten', 'six'], 1),
        ('Where will someone be picked up?', 'bakery', ['garage', 'office', 'station'], 3),
        ('At what time does someone start work?', 'ten', ['seven', 'eight', 'six'], 2)]),
    ('conv-073', 'a dinner booking', 'ABCA', [
        'I chose the Italian place for dinner tonight.',
        'I thought we said the Thai restaurant by the canal.',
        'The Thai place is shut on Mondays, and the Indian is full.',
        'Fine, after dinner we can walk to the river, not the park.'], [
        ('Which restaurant did someone choose?', 'italian', ['thai', 'indian', 'french'], 0),
        ('Which restaurant is full?', 'indian', ['italian', 'thai', 'french'], 2),
        ('Where will they walk after dinner?', 'river', ['canal', 'park', 'harbor'], 3)]),
    ('conv-074', 'the farmers market', 'ABAB', [
        'The farmers market has moved from the square to the park.',
        'Is the honey stall still there, by the church?',
        'Yes, and the cheese stall is twice as big now.',
        "Good, I'll get some bread and a bag of plums."], [
        ('Where is the market now?', 'park', ['square', 'church', 'harbor'], 0),
        ('Which stall is twice as big?', 'cheese', ['honey', 'bread', 'fruit'], 2)]),
    ('conv-075', 'a broken washing machine', 'ABCB', [
        "The washing machine hasn't spun since Saturday, the drum just sits there.",
        'Check the filter at the bottom, mine was full of fluff.',
        'It could be the belt, mine went last Friday.',
        "I'll call the repair man on Monday if it's not the filter."], [
        ('What does someone say to check?', 'filter', ['belt', 'drum', 'hose'], 1),
        ('On which day will someone call the repair man?', 'monday', ['saturday', 'friday', 'tuesday'], 3)]),
    ('conv-076', 'driving lessons', 'ABAB', [
        'How are the driving lessons going?',
        'Parking is fine, but the hills scare me, not the traffic.',
        'Practice on the quiet lanes near the farm in March or May.',
        "My test is in April, so I'll start next week."], [
        ('What scares the learner driver?', 'hills', ['parking', 'traffic', 'bridges'], 1),
        ('In which month is the test?', 'april', ['march', 'may', 'october'], 3)]),
    ('conv-077', 'a quiz night', 'ABCA', [
        'We came third in the quiz at the pub last night.',
        'We lost points on music and sport, as usual.',
        "Last month we came second, so we're slipping.",
        'Next week the prize is a meal, not a trophy or a voucher.'], [
        ('Where did their team finish in the quiz?', 'third', ['second', 'first', 'last'], 0),
        ('What is the prize next week?', 'meal', ['trophy', 'voucher', 'bottle'], 3)]),
    ('conv-078', 'the allotment', 'ABAB', [
        "The beans on the allotment are ready, but the peas aren't.",
        'Did the slugs or the rabbits get the lettuce again?',
        'No, the pigeons ate the cabbages this time.',
        "I'll bring some netting over on Sunday."], [
        ('What is ready on the allotment?', 'beans', ['peas', 'lettuce', 'carrots'], 0),
        ('What ate the cabbages?', 'pigeons', ['slugs', 'rabbits', 'squirrels'], 2)]),
    ('conv-079', 'a school trip', 'ABCA', [
        'The school trip is to the castle, not the zoo.',
        'The coach leaves at eight from the church, not the school gate.',
        'Last year they went to the farm and it rained all day.',
        "I'll pack a raincoat and sandwiches for her."], [
        ('Where is the school trip going?', 'castle', ['zoo', 'farm', 'aquarium'], 0),
        ('Where does the coach leave from?', 'church', ['gate', 'castle', 'library'], 1)]),
    ('conv-080', 'painting the bedroom', 'ABAB', [
        "Let's paint the bedroom yellow, it gets so little light.",
        "That's too loud for me, I prefer pale green or cream.",
        'Cream it is, and the ceiling can stay as it is.',
        "Then I'll buy two tins tomorrow and paint the door as well."], [
        ('Which color did someone want first for the bedroom?', 'yellow', ['green', 'cream', 'blue'], 0),
        ('What can stay as it is?', 'ceiling', ['bedroom', 'door', 'floor'], 2)]),
    ('conv-081', 'a wedding speech', 'ABCB', [
        "I'm giving the speech when my brother gets married, and I'm nervous.",
        'Keep it short, my sister talked far too long at hers.',
        'And tell the story about camping with your cousin, not the boat.',
        'End with a toast, and skip the school stories.'], [
        ('Who is getting married?', 'brother', ['sister', 'cousin', 'neighbor'], 0),
        ('Which story should be told?', 'camping', ['boat', 'school', 'skiing'], 2)]),
    ('conv-082', 'the ice cream van', 'ABAB', [
        'The ice cream van comes by at four on Saturdays.',
        "I'll have strawberry, the kids always want mint or chocolate.",
        'Last week it came at three, before we got there.',
        "Then let's be at the corner by two, just in case."], [
        ('At what time does the van come by on Saturdays?', 'four', ['three', 'two', 'five'], 0),
        ('Which flavor does one of them want?', 'strawberry', ['mint', 'chocolate', 'banana'], 1)]),
    ('conv-083', 'the book club', 'ABCA', [
        "This month's book club pick is a mystery set in Venice.",
        'I preferred the spy novel set in Paris that we read in autumn.',
        'The poetry one about Rome was the worst, I gave up.',
        'We meet at the pub this time, not the cafe or the library.'], [
        ('Where is the mystery set?', 'venice', ['paris', 'rome', 'vienna'], 0),
        ('Which book did someone prefer?', 'spy', ['poetry', 'mystery', 'romance'], 1),
        ('Where do they meet this time?', 'pub', ['cafe', 'library', 'school'], 3)]),
    ('conv-084', 'fixing a bike', 'ABAB', [
        'My bike chain keeps slipping when I go up hills.',
        'It might be the gears, or the cable.',
        "The pedals are squeaking too, so I'll take it to the shop.",
        'The shop by the station fixed my wheels cheaper than the one in town.'], [
        ('What keeps slipping?', 'chain', ['gears', 'cable', 'brakes'], 0),
        ('What is squeaking?', 'pedals', ['chain', 'gears', 'wheels'], 2)]),
    ('conv-085', 'a bad cold', 'ABCA', [
        "I've had this cold since Tuesday and I can't stop sneezing.",
        'Honey and lemon helped me more than anything from the chemist.',
        'Ginger tea works better, I was fine again by Sunday.',
        "I'll try the tea and stay home on Friday."], [
        ('Since which day has someone had the cold?', 'tuesday', ['friday', 'sunday', 'monday'], 0),
        ('What works better, according to one of them?', 'ginger', ['honey', 'lemon', 'mint'], 2)]),
    ('conv-086', 'a day at the beach', 'ABAB', [
        "Let's go to the beach on Saturday and hire a boat if it's dry.",
        'The forecast says clouds in the morning, sun after lunch, and no rain.',
        "Then we'll leave at ten and take the kite, it might be windy.",
        "I'll bring the umbrella and a ball, you bring the food."], [
        ('What does the forecast say for the morning?', 'clouds', ['sun', 'rain', 'thunder'], 1),
        ('What will they take with them?', 'kite', ['ball', 'boat', 'tent'], 2)]),
    ('conv-087', 'a hotel booking', 'ABCA', [
        'I booked the hotel by the harbor for three nights.',
        "I hope it's the one near the beach with the sea view.",
        'The one by the station was cheaper, but it had no parking.',
        'Ours has a balcony and breakfast, but no pool.'], [
        ('Where is the booked hotel?', 'harbor', ['station', 'beach', 'square'], 0),
        ('What does their room not have?', 'pool', ['balcony', 'parking', 'breakfast'], 3),
        ('What did the cheaper hotel not have?', 'parking', ['pool', 'balcony', 'breakfast'], 2)]),
    ('conv-088', 'a lost scarf', 'ABAB', [
        'I left my red scarf on the bus this morning.',
        'Call the depot, they keep lost things for a week.',
        'I rang them, they only found a hat and an umbrella.',
        'Try the cafe where you had breakfast, or the bank.'], [
        ('Where was the scarf left?', 'bus', ['cafe', 'bank', 'train'], 0),
        ('What did the depot find?', 'hat', ['umbrella', 'scarf', 'bag'], 2)]),
    ('conv-089', 'the night bus', 'ABCA', [
        'The last train from the station has gone, so we need the night bus.',
        'The night bus leaves from the square every half hour.',
        'A taxi from the bridge would be quicker than waiting in the cold.',
        "Let's share a taxi, it's cheaper than two tickets."], [
        ('Where does the night bus leave from?', 'square', ['station', 'bridge', 'market'], 1),
        ('Where would a taxi come from, according to one of them?', 'bridge', ['square', 'station', 'market'], 2)]),
    ('conv-090', 'people moving in', 'ABCA', [
        'A family moved into the empty house across the road on Monday.',
        'I saw a piano and a fridge going in.',
        'They have two cats and a huge sofa, apparently.',
        'We could take them a cake on Saturday, not Sunday.'], [
        ('What did someone see going in?', 'piano', ['fridge', 'sofa', 'bed'], 1),
        ('On which day will they take a cake?', 'saturday', ['sunday', 'monday', 'wednesday'], 3)]),
    ('conv-091', 'a humming fridge', 'ABAB', [
        'The freezer has started humming loudly at night.',
        'Ours did that, the fan at the back was full of dust.',
        "I cleaned the vents, but it's louder than the fridge now.",
        "Then call the shop, it's under warranty for a year."], [
        ('What was full of dust?', 'fan', ['vents', 'freezer', 'motor'], 1),
        ('What has started humming?', 'freezer', ['fridge', 'fan', 'dishwasher'], 0)]),
    ('conv-092', 'the choir', 'ABCA', [
        'The choir is singing at the town hall on Friday.',
        'I thought it was the church on Saturday.',
        "That's the carol concert at the school, this one is the spring show.",
        "Rehearsal is on Wednesday, so bring the songs you've learned."], [
        ('Where is the choir singing on Friday?', 'hall', ['church', 'school', 'theater'], 0),
        ('On which day is rehearsal?', 'wednesday', ['friday', 'saturday', 'tuesday'], 3)]),
    ('conv-093', 'a garden party', 'ABAB', [
        "For the garden party I'll make lemonade and a fruit salad.",
        "Then I'll bring sausages and some bread rolls.",
        "We're short of chairs, the bench only seats three.",
        'My uncle can lend us his folding tables.'], [
        ('What will someone make?', 'lemonade', ['sausages', 'rolls', 'cake'], 0),
        ("What can someone's uncle lend them?", 'tables', ['chairs', 'bench', 'umbrella'], 3)]),
    ('conv-094', 'cinema snacks', 'ABCB', [
        "I'll get toffee popcorn before the film starts.",
        'Get the sweet one, the salted popcorn is too dry.',
        "I'd like water, the soda here is always too cold.",
        "Then I'll have lemonade, the juice is never cold."], [
        ('Which popcorn is too dry?', 'salted', ['sweet', 'toffee', 'caramel'], 1),
        ('Which drink is always too cold?', 'soda', ['lemonade', 'juice', 'water'], 2)]),
    ('conv-095', 'a ferry crossing', 'ABAB', [
        'The ferry sails at noon, so be at the port by ten.',
        'The crossing lasts four hours, not three like last time.',
        "I'll book a cabin, the deck gets cold at sea.",
        'Then bring cards, the seats on deck are hard.'], [
        ('How many hours does the crossing last?', 'four', ['three', 'ten', 'six'], 1),
        ('What will someone book?', 'cabin', ['deck', 'seats', 'lounge'], 2)]),
    ('conv-096', 'a wedding cake', 'ABCA', [
        'The wedding cake will be lemon, with three tiers.',
        'I thought they wanted chocolate or carrot.',
        'The bakery delivers it on Friday, not on Thursday.',
        'Good, we can keep it in the cold room until Saturday.'], [
        ('What flavor will the cake be?', 'lemon', ['chocolate', 'carrot', 'vanilla'], 0),
        ('On which day will the bakery deliver the cake?', 'friday', ['thursday', 'saturday', 'sunday'], 2)]),
    ('conv-097', 'the window cleaner', 'ABAB', [
        'The window cleaner comes on Tuesday, so leave the gate open.',
        "I'm at work Monday to Friday, but the side gate is unlocked.",
        "He charges more for the back windows, they're hard to reach.",
        'Then just the front this month, and the back in spring.'], [
        ('On which day does the window cleaner come?', 'tuesday', ['monday', 'friday', 'sunday'], 0),
        ('Which windows will be cleaned this month?', 'front', ['back', 'side', 'top'], 3)]),
    ('conv-098', 'an eye test', 'ABCA', [
        'My eye test is on Thursday at the shop in town.',
        'Mine said I need glasses for driving, not reading.',
        "I got contact lenses last year, they're easier for sport.",
        "I'd rather have frames, I'd lose anything that small."], [
        ('What does someone need glasses for?', 'driving', ['reading', 'sport', 'computers'], 1),
        ('What did someone get last year?', 'lenses', ['glasses', 'frames', 'case'], 2)]),
    ('conv-099', 'the tennis club', 'ABAB', [
        'The tennis club has courts free on Wednesday from five.',
        "I can't do six, but seven is fine.",
        "Done, I'll bring the balls and some water.",
        'Great, see you at the club gates.'], [
        ('At what time can someone play?', 'seven', ['six', 'five', 'eight'], 1),
        ('From what time are courts free?', 'five', ['six', 'seven', 'four'], 0)]),
    ('conv-100', 'a car wash', 'ABAB', [
        'The car is filthy after a week parked by the station.',
        'The car wash by the garage costs less than the one by the bridge.',
        'Last time they scratched the door, and I have no hose or sponge here.',
        "Then wash it by hand on Sunday, I'll lend you a bucket."], [
        ('Where is the cheaper car wash?', 'garage', ['bridge', 'station', 'market'], 1),
        ('What will someone lend?', 'bucket', ['hose', 'sponge', 'brush'], 3)]),
    ('conv-101', 'a fishing trip', 'ABCB', [
        "We're going fishing at the lake on Saturday at dawn.",
        'Last time we caught nothing but weeds and an old boot.',
        'Bring worms, the trout in the river ignored the bread.',
        'And sandwiches, the cafe by the reservoir is closed in winter.'], [
        ('Where are they going fishing?', 'lake', ['reservoir', 'river', 'sea'], 0),
        ('What did the fish ignore?', 'bread', ['worms', 'sandwiches', 'cheese'], 2)]),
    ('conv-102', 'sharing a taxi', 'ABCA', [
        "Let's share a taxi home, the trains stopped at midnight.",
        "I'll get out first, by the hospital, it's on the way.",
        'My street is past the library, near the bridge.',
        "Mine is last, by the stadium, so I'll pay the most."], [
        ('Where will the first person get out?', 'hospital', ['library', 'bridge', 'stadium'], 1),
        ('Where is the last stop?', 'stadium', ['library', 'bridge', 'hospital'], 3)]),
    ('conv-103', 'the art class', 'ABAB', [
        'The art class is doing portraits this term, not landscapes.',
        'I liked the pottery course better than painting.',
        'The teacher wants us to use charcoal this time.',
        "I'll buy some charcoal at the shop by the museum."], [
        ('What is the art class doing this term?', 'portraits', ['landscapes', 'pottery', 'sculpture'], 0),
        ('What did someone like better?', 'pottery', ['painting', 'portraits', 'drawing'], 1)]),
    ('conv-104', 'a pizza order', 'ABCB', [
        "Let's order pizza, I'll have mushroom with extra olives.",
        'Ham and pineapple for me, and garlic bread.',
        "I'll share a pepperoni with anyone who wants some.",
        'The place on the corner delivers in half an hour.'], [
        ('Which pizza will someone share?', 'pepperoni', ['mushroom', 'pineapple', 'vegetable'], 2),
        ('What does someone want extra of on their pizza?', 'olives', ['garlic', 'ham', 'mushrooms'], 0)]),
    ('conv-105', 'a broken lamp', 'ABAB', [
        'The lamp in the hall flickers and then goes off.',
        'The one in the kitchen did that, it was the switch.',
        "I replaced the plug, so it's the bulb or the wire.",
        "Don't touch it, a friend who fixes them comes on Monday."], [
        ('What was the problem with the kitchen lamp?', 'switch', ['bulb', 'plug', 'wire'], 1),
        ('What did someone replace?', 'plug', ['switch', 'bulb', 'wire'], 2)]),
    ('conv-106', 'the post office', 'ABCA', [
        'I need to post this parcel to my aunt, not my cousin.',
        'The post office in the village closes at noon on Saturdays.',
        'The one in town is open until five, or six on Fridays.',
        "I'll ask my uncle to take it before work."], [
        ('Who is the parcel for?', 'aunt', ['cousin', 'uncle', 'sister'], 0),
        ('When does the village post office close on Saturdays?', 'noon', ['five', 'six', 'four'], 1)]),
    ('conv-107', 'a camping stove', 'ABAB', [
        "The stove won't light, so the soup and the pasta are off.",
        'Check the dial and the burner, they get clogged.',
        "It's not the burner, the valve is stuck.",
        "Then we'll eat sandwiches by the fire tonight."], [
        ('What is stuck?', 'valve', ['dial', 'burner', 'pipe'], 2),
        ('What will they eat?', 'sandwiches', ['soup', 'pasta', 'sausages'], 3)]),
    ('conv-108', 'the zoo', 'ABCA', [
        'At the zoo the kids loved the penguins more than the lions.',
        'The giraffes were asleep, and the monkeys were noisy.',
        'I liked the reptile house best, the snakes were huge.',
        "Next time we'll see the bears, they were closed today."], [
        ('What did the kids love most?', 'penguins', ['lions', 'giraffes', 'monkeys'], 0),
        ('What were asleep?', 'giraffes', ['penguins', 'lions', 'bears'], 1)]),
    ('conv-109', 'feeding the fish', 'ABAB', [
        "We're away for a week, so could you feed the fish?",
        "Sure, I'm home in the evenings, not the mornings.",
        'Then feed them at night, and bring the post in on Friday.',
        "I'll look at your plants on Monday and Wednesday as well."], [
        ('When will the fish be fed?', 'night', ['evenings', 'mornings', 'noon'], 2),
        ('On which day should the post be brought in?', 'friday', ['monday', 'wednesday', 'sunday'], 2)]),
    ('conv-110', 'the street party', 'ABCA', [
        'The street party is in June this year, not July.',
        'Last year in May it rained, so reserve the church hall as well.',
        'I can lend a gazebo, and the school has tables.',
        'Great, and the band from the pub has offered to play.'], [
        ('In which month is the street party?', 'june', ['july', 'may', 'august'], 0),
        ('What should be reserved as well?', 'hall', ['gazebo', 'school', 'pub'], 1)]),
    ('conv-111', 'a cooking contest', 'ABAB', [
        'I entered the cooking contest at the fair with my apple pie.',
        'Last year a lemon tart won, and a plum crumble came second.',
        'I use sugar and cream, nothing fancy.',
        'Then add cinnamon, the judges love it.'], [
        ('What did someone enter in the contest?', 'pie', ['tart', 'crumble', 'cake'], 0),
        ('What should be added?', 'cinnamon', ['sugar', 'cream', 'nutmeg'], 3)]),
    ('conv-112', 'a yard sale', 'ABCA', [
        "We're selling old toys and books at the yard sale on Sunday.",
        "I'll bring the mirror, the lamp is too old to sell.",
        'Put a price on everything, and keep the change in a tin.',
        'The records sold best last time, then the puzzles.'], [
        ('What sold best last time?', 'records', ['puzzles', 'toys', 'books'], 3),
        ('What will someone bring to sell?', 'mirror', ['lamp', 'records', 'rug'], 1)]),
    ('conv-113', 'a sleepover', 'ABAB', [
        'Our daughter would love to sleep over at yours on Friday.',
        "Friday is fine, but we leave for swimming at ten on Saturday.",
        "Then I'll pick her up at nine, not at eight.",
        'Tell her to bring a sleeping bag, we have pillows and blankets.'], [
        ('At what time will she be picked up?', 'nine', ['eight', 'ten', 'noon'], 2),
        ('What should she bring?', 'bag', ['pillows', 'blankets', 'torch'], 3)]),
    ('conv-114', 'the bakery', 'ABCB', [
        'The bakery on the corner has started making bagels.',
        'Their pretzels are the best, the rye is too dense.',
        "I go for the croissants, but they're gone by eight or nine.",
        'Get there early on Saturday, they open at seven.'], [
        ('What has the bakery started making?', 'bagels', ['pretzels', 'rye', 'croissants'], 0),
        ('At what time do they open on Saturday?', 'seven', ['eight', 'nine', 'six'], 3)]),
    ('conv-115', 'a ski trip', 'ABAB', [
        "We're going skiing in March, so bring your boots and helmet.",
        "I'd rather go when it's quieter, like in January.",
        'February is too cold, and the lifts close early then.',
        "Fine, but I'm renting goggles, not buying them."], [
        ('In which month are they going skiing?', 'march', ['january', 'february', 'april'], 0),
        ('What will someone rent?', 'goggles', ['boots', 'helmet', 'poles'], 3)]),
    ('conv-116', 'the flower show', 'ABCA', [
        'My roses won second prize at the flower show.',
        'The tulips won first, they were enormous.',
        'I entered my poppies, but the rain ruined them.',
        "Next year I'll try lilies, they last longer."], [
        ('Which flowers won second prize?', 'roses', ['tulips', 'poppies', 'lilies'], 0),
        ('What will someone try next year?', 'lilies', ['roses', 'tulips', 'orchids'], 3),
        ('Which flowers did the rain ruin?', 'poppies', ['tulips', 'roses', 'lilies'], 2)]),
    ('conv-117', 'a train ticket', 'ABCA', [
        'A return ticket to the coast costs less if you book on Monday.',
        'I booked mine on Sunday and paid half again.',
        'The rail card saves a quarter, I use it every Friday.',
        "Then I'll get the rail card, the coach card only saves a third."], [
        ('On which day is booking cheaper?', 'monday', ['sunday', 'friday', 'tuesday'], 0),
        ('How much does the rail card save?', 'quarter', ['half', 'third', 'fifth'], 2)]),
    ('conv-118', 'the tailor', 'ABAB', [
        'The tailor can shorten my coat by Thursday.',
        'Mine took two weeks to let out a jacket.',
        "He also fixes zips and collars, so I'll bring my trousers.",
        'Ask him about the pockets on my dress too.'], [
        ('What can the tailor shorten by Thursday?', 'coat', ['jacket', 'trousers', 'dress'], 0),
        ('What should the tailor be asked about on the dress?', 'pockets', ['zips', 'collars', 'hem'], 3)]),
    ('conv-119', 'the climbing wall', 'ABCA', [
        "The climbing wall opens at six, but it's busy until eight.",
        "I go on Tuesdays, the beginners' class is on Thursdays.",
        "On Mondays it's quiet, and they rent harnesses at the desk.",
        "I'll go on a Monday then, with my own rope and chalk."], [
        ('On which days does someone go climbing?', 'tuesdays', ['thursdays', 'mondays', 'fridays'], 1),
        ('What do they rent at the desk?', 'harnesses', ['chalk', 'rope', 'shoes'], 2)]),
    ('conv-120', 'a rainy holiday', 'ABAB', [
        'It rained every day of our holiday in Scotland.',
        'We had the same in Wales, so we visited caves.',
        'We spent most days in the museums and the cinema.',
        "Next year let's try Spain, or at least the coast."], [
        ("Where was someone's rainy holiday?", 'scotland', ['wales', 'spain', 'portugal'], 0),
        ('What did someone visit in Wales?', 'caves', ['museums', 'cinema', 'castles'], 1)]),
    ('conv-121', 'lunch at work', 'ABCA', [
        'The canteen has soup today, but I brought a salad.',
        "I'm getting noodles from the van by the bank.",
        "The sandwich shop is better, and it's closer.",
        "Bring me back a coffee, I've got a meeting soon."], [
        ('What does the canteen have today?', 'soup', ['salad', 'noodles', 'pie'], 0),
        ('Where is someone getting noodles from?', 'van', ['shop', 'canteen', 'cafe'], 1)]),
    ('conv-122', 'the vet', 'ABAB', [
        'The vet says the dog should eat less and walk more.',
        'Ours was the same, we switched from biscuits to fish.',
        'We give him cheese as a treat, that has to stop.',
        "Try carrots, he'll think they're treats anyway."], [
        ('What does someone give the dog as a treat?', 'cheese', ['biscuits', 'carrots', 'fish'], 2),
        ('What did someone switch to?', 'fish', ['biscuits', 'cheese', 'carrots'], 1)]),
    ('conv-123', 'a power drill', 'ABCA', [
        'I need a drill to put up the shelves in the hall.',
        "Mine's in the garage, the charger is somewhere in the loft.",
        "Use mine, it's in the shed, I did the kitchen with it.",
        "Thanks, I'll bring it back on Thursday."], [
        ('Where is the charger?', 'loft', ['garage', 'shed', 'kitchen'], 1),
        ('Where are the shelves going up?', 'hall', ['kitchen', 'garage', 'bedroom'], 0)]),
    ('conv-124', 'a magic show', 'ABAB', [
        'The magic show at the theater starts at seven.',
        'The kids are hoping for the dove trick, not the cards.',
        'The rabbit was the best part when I went.',
        "We'll sit at the front, near the stage."], [
        ('Which trick are the kids hoping for?', 'dove', ['cards', 'rabbit', 'rope'], 1),
        ('What was the best part for someone?', 'rabbit', ['dove', 'cards', 'juggling'], 2)]),
    ('conv-125', 'the night market', 'ABCA', [
        'The night market opens on Fridays in the old square.',
        'The dumplings are the best thing there, better than the tacos.',
        'I always get the pancakes, and a mango juice.',
        'Last time the queue at the noodle stall was huge.'], [
        ('What does someone say is the best thing there?', 'dumplings', ['tacos', 'pancakes', 'noodles'], 1),
        ('What does someone always get?', 'pancakes', ['tacos', 'dumplings', 'waffles'], 2)]),
    ('conv-126', 'a running club', 'ABAB', [
        'The running club meets at the park gates at seven.',
        "I'd join, but I'm only free on Sunday mornings.",
        "There's a weekend group too, they run by the canal.",
        'My old club ran by the river, it was flatter.'], [
        ('Where does the weekend group run?', 'canal', ['park', 'river', 'beach'], 2),
        ('Where does the running club meet?', 'gates', ['canal', 'river', 'bridge'], 0)]),
    ('conv-127', 'a lost ticket', 'ABCA', [
        "I can't find my concert ticket, I had it in my wallet.",
        'Last time yours was in your coat pocket, or the car.',
        'You printed it at work, it might be on the printer.',
        'Found it, it was in my handbag all along.'], [
        ('Where was the ticket found?', 'handbag', ['wallet', 'pocket', 'car'], 3),
        ('Where might the ticket be, according to one of them?', 'printer', ['wallet', 'car', 'cupboard'], 2)]),
    ('conv-128', 'a bird feeder', 'ABAB', [
        'I hung a bird feeder on the apple tree last week.',
        'We get sparrows and finches, but the squirrels eat everything.',
        'The magpies scare off the little birds from our plum tree.',
        'Move it to the pear tree, closer to the house.'], [
        ('On which tree did someone hang a bird feeder?', 'apple', ['pear', 'plum', 'cherry'], 0),
        ('What scares off the little birds?', 'magpies', ['squirrels', 'sparrows', 'cats'], 2)]),
    ('conv-129', 'an old radio', 'ABCB', [
        'My aunt left me her old radio, it was in the cellar.',
        'Those valve radios are worth a lot to collectors.',
        'My uncle had one, it sat in the garage for years.',
        'Take it to the fair in the church hall, my father sells there.'], [
        ('Where was the radio?', 'cellar', ['garage', 'hall', 'attic'], 0),
        ('Who left someone the radio?', 'aunt', ['uncle', 'father', 'mum'], 0)]),
    ('conv-130', 'a tea party', 'ABAB', [
        "For the tea party I'll bake scones and a sponge.",
        "I'll bring jam and cream, and some sandwiches.",
        'We need another teapot, ours with birds and leaves is too small.',
        'My aunt has a big one with roses on it.'], [
        ('What will someone make for the tea party?', 'scones', ['jam', 'sandwiches', 'biscuits'], 0),
        ('What is on the big teapot?', 'roses', ['birds', 'leaves', 'stripes'], 3)]),
    ('conv-131', 'a busy weekend', 'ABCA', [
        'This weekend I have a wedding on Saturday and a christening on Sunday.',
        'I have football in the morning and a party at night.',
        "I'm doing nothing but sleeping and reading.",
        "Lucky you, I'd love a quiet weekend."], [
        ('What does someone have on Saturday?', 'wedding', ['christening', 'party', 'football'], 0),
        ('What does someone have in the morning?', 'football', ['party', 'wedding', 'christening'], 1)]),
    ('conv-132', 'a delivery', 'ABAB', [
        'The sofa will be delivered between eight and noon on Tuesday.',
        "I'm home from nine, so I can let them in.",
        'The stairs are narrow, so ask them to use the lift.',
        "The lift is broken, they'll bring it through the garden."], [
        ('When does the delivery window start?', 'eight', ['noon', 'nine', 'ten'], 0),
        ('Which way will the sofa come in?', 'garden', ['stairs', 'lift', 'balcony'], 3)]),
    ('conv-133', 'parking on match days', 'ABAB', [
        "There's never any parking by the stadium on match days.",
        "Park at the supermarket and walk, it's ten minutes.",
        "They charge after two hours there, I'll take the tram from the station.",
        'The tram is packed, you could cycle there in five minutes.'], [
        ('Where does someone suggest parking?', 'supermarket', ['stadium', 'station', 'church'], 1),
        ('After how many hours do they charge there?', 'two', ['ten', 'five', 'three'], 2)]),
]

# R17 amended: the questions that both of two fresh sets of isolated blind readers (question and options only) got right,
# retired from scoring (2026-12-11; 44 of 134; requests.md 01:51 UTC): practice only, like content_conversation.PRACTICE.
# After the verdict (2026-12-17), the one unsaid wrong option of conv-079-q1, 081-q1, 086-q1, 090-q2 and 091-q2 became a
# longer word: among the 90 scored questions the answer was the longest option too often (the house 'longest'
# responder, tests/unit/engine-conv.test.mjs, 0.293 against chance 0.25 with tolerance 0.04); no audio changes.
# Then the unsaid option of 17 more (conv-072-q3, 073-q2, 076-q2, 078-q2, 082-q2, 088-q2, 092-q2, 093-q1, 095-q2, 097-q1,
# 098-q2, 104-q2, 120-q1, 121-q1, 127-q2, 129-q2, 132-q2) was chosen from a written pool of the same kind so that no
# option-geometry responder (typical, different, hub, longest, shortest) beats chance + 0.01 in any talker class.
PRACTICE = {
    'conv-070-q1', 'conv-071-q3', 'conv-072-q1', 'conv-073-q3', 'conv-074-q2', 'conv-075-q1', 'conv-075-q2',
    'conv-076-q1', 'conv-078-q1', 'conv-079-q2', 'conv-080-q2', 'conv-081-q2', 'conv-082-q1', 'conv-083-q1',
    'conv-084-q1', 'conv-086-q2', 'conv-088-q1', 'conv-090-q1', 'conv-091-q1', 'conv-094-q1', 'conv-096-q2',
    'conv-097-q2', 'conv-099-q1', 'conv-103-q2', 'conv-104-q1', 'conv-106-q2', 'conv-107-q1', 'conv-107-q2',
    'conv-108-q1', 'conv-110-q2', 'conv-111-q2', 'conv-113-q1', 'conv-116-q1', 'conv-121-q2', 'conv-124-q2',
    'conv-125-q1', 'conv-126-q2', 'conv-128-q1', 'conv-128-q2', 'conv-130-q1', 'conv-130-q2', 'conv-131-q1',
    'conv-131-q2', 'conv-133-q2'}
