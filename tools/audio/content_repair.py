"""Repair sentences (training): original pairs ending in the same keyword. 'hi' = the context predicts the
keyword; 'lo' = a neutral frame that does not. Keywords avoid the Crowd nouns, the phrase nouns and the probe
matrix. Word times in the manifest let the app gate or cover any word.
1.0 shipped 80 pairs (20 held back for the budget). 1.1 (plan D4, A2) ships all 100 plus NEW_HI (repair-101..),
order kept so 1.0 items keep their voices and ids: 1.0 pairs, then the held-back ones, then the new ones. New
low-context sentences use 20 more frames (LO_FRAMES_2). Which words may be lost (`lose`) is decided after
rendering from the word times (registry.repair_lose)."""

HI = [
    ('oven', 'She baked the cake for an hour in the oven.'),
    ('honey', 'The bees filled the jar with golden honey.'),
    ('kite', 'On windy days the children fly a kite.'),
    ('snow', 'In winter the mountains are covered with snow.'),
    ('sugar', 'She likes her coffee with cream and sugar.'),
    ('thunder', 'After the lightning we heard the thunder.'),
    ('passport', 'At the border you must show your passport.'),
    ('dentist', 'My tooth hurts, so I am calling the dentist.'),
    ('umbrella', 'It is raining, so take your umbrella.'),
    ('library', 'To borrow some books, she went to the library.'),
    ('butter', 'He spread his toast with a thick layer of butter.'),
    ('helmet', 'Never ride a bike without wearing a helmet.'),
    ('airport', 'We took a taxi to catch our flight at the airport.'),
    ('teeth', 'Before bed, do not forget to brush your teeth.'),
    ('ocean', 'The whale swam far out in the deep blue ocean.'),
    ('alarm', 'I woke up late because I did not hear the alarm.'),
    ('soap', 'Wash your hands with warm water and soap.'),
    ('menu', 'The waiter brought us water and the menu.'),
    ('wedding', 'The bride wore a long white dress at her wedding.'),
    ('eggs', 'The hen sat quietly on her eggs.'),
    ('stairs', 'The lift was broken, so we took the stairs.'),
    ('salt', 'The soup needs a little pepper and salt.'),
    ('coffee', 'Every morning he drinks a mug of black coffee.'),
    ('ink', 'The printer stopped because it ran out of ink.'),
    ('tent', 'When we go camping we sleep in a tent.'),
    ('wool', 'The farmer sheared the sheep for their wool.'),
    ('mail', 'The postman delivers the morning mail.'),
    ('tide', 'The boats float again when in comes the tide.'),
    ('brakes', 'The car stopped fast when he hit the brakes.'),
    ('bucket', 'She carried water from the well in a bucket.'),
    ('jungle', 'Monkeys and parrots live high up in the jungle.'),
    ('mustard', 'On his hot dog he put ketchup and mustard.'),
    ('cheese', 'The little mouse nibbled a piece of cheese.'),
    ('saw', 'To cut the planks, he used a sharp saw.'),
    ('compass', 'Lost in the woods, she checked her map and compass.'),
    ('lawn', 'Every Sunday he mows the lawn.'),
    ('ice', 'Her drink was cold because it was full of ice.'),
    ('smoke', 'Firefighters ran into the building full of smoke.'),
    ('battery', 'The torch went dark because of a flat battery.'),
    ('bridge', 'To cross the river we walked over the bridge.'),
    ('stage', 'At the end, the actors bowed together on the stage.'),
    ('score', 'At the end of the match we checked the score.'),
    ('vote', 'On election day every citizen can cast a vote.'),
    ('cough', 'She stayed at home with a fever and a cough.'),
    ('lunch', 'At noon the workers stopped for lunch.'),
    ('scissors', 'She cut the paper with a pair of scissors.'),
    ('sheep', 'The dog helped the farmer round up the sheep.'),
    ('thread', 'To sew on the patch she needed a needle and thread.'),
    ('diary', 'Every night she writes about her day in her diary.'),
    ('fuel', 'The plane had to land because it was low on fuel.'),
    ('receipt', 'After I paid, the cashier handed me the receipt.'),
    ('beach', 'In summer we swim and play on the beach.'),
    ('violin', 'She played the melody with a bow on her violin.'),
    ('doorbell', 'The visitor arrived and rang the doorbell.'),
    ('haircut', 'My hair is far too long, I need a haircut.'),
    ('desert', 'Camels can walk for days across the desert.'),
    ('medicine', 'The doctor told him to take his medicine.'),
    ('tissue', 'When you sneeze, please use a tissue.'),
    ('sleeves', 'It was warm, so he rolled up his sleeves.'),
    ('joke', 'Everyone laughed out loud at the funny joke.'),
    ('roof', 'The builders fixed the tiles on the roof.'),
    ('wind', 'The leaves were blown away by the wind.'),
    ('watch', 'To check the time, he looked at his watch.'),
    ('puddle', 'The boy jumped right into the muddy puddle.'),
    ('screws', 'He fixed the shelf with a drill and some screws.'),
    ('cinema', 'We bought popcorn before the film at the cinema.'),
    ('salad', 'For a light lunch she made a green salad.'),
    ('cookies', 'After school the children had milk and cookies.'),
    ('homework', 'After school she sat down to do her homework.'),
    ('bath', 'The baby splashed happily in the bath.'),
    ('breakfast', 'In the morning I eat toast for breakfast.'),
    ('purse', 'She paid for the bus with money from her purse.'),
    ('envelope', 'He wrote the address on the front of the envelope.'),
    ('ribbon', 'She tied the present with a shiny ribbon.'),
    ('chalk', 'The teacher wrote on the board with chalk.'),
    ('anchor', 'To stop the ship, the sailors dropped the anchor.'),
    ('glue', 'He fixed the broken vase with some glue.'),
    ('sky', 'The plane flew high up in the sky.'),
    ('nets', 'At dawn the fishermen pulled in their nets.'),
    ('leash', 'Before the walk she clipped on the dog\'s leash.'),
    ('juice', 'For breakfast he drinks orange juice.'),
    ('seatbelt', 'Before you drive off, fasten your seatbelt.'),
    ('rain', 'After the long dry summer the farmers prayed for rain.'),
    ('fence', 'The cows could not get out because of the fence.'),
    ('garage', 'He parked the car in the garage.'),
    ('piano', 'She practised her scales every day on the piano.'),
    ('shampoo', 'She washed her hair with a new shampoo.'),
    ('nurse', 'In the hospital he was looked after by a nurse.'),
    ('prize', 'The winner of the race received a prize.'),
    ('storm', 'The ships stayed in the harbour during the storm.'),
    ('laptop', 'He typed his report on his laptop.'),
    ('pocket', 'He kept his hands warm in his coat pocket.'),
    ('flowers', 'For her birthday he bought a bunch of flowers.'),
    ('mittens', 'To keep her hands warm she wore woolly mittens.'),
    ('hiccups', 'He drank some water to get rid of his hiccups.'),
    ('soup', 'On cold days there is nothing like hot soup.'),
    ('sink', 'After dinner he washed the pots in the sink.'),
    ('balloons', 'For the party they blew up lots of balloons.'),
    ('cereal', 'Each morning she pours milk on her cereal.'),
    ('paint', 'The walls looked new after a fresh coat of paint.'),
]

LO_FRAMES = [
    'She kept talking about the {}.', 'We had not noticed the {}.', 'He asked me about the {}.',
    'Nobody mentioned the {}.', 'They were looking at the {}.', 'I could not remember the {}.',
    'She pointed out the {}.', 'He would not describe the {}.', 'You should think about the {}.',
    'We spent a while discussing the {}.', 'They were surprised by the {}.', 'He wrote a note about the {}.',
    'I heard them mention the {}.', 'She did not care about the {}.', 'He kept staring at the {}.',
    'We could not agree on the {}.', 'They forgot all about the {}.', 'She drew a picture of the {}.',
    'He told a story about the {}.', 'I was reading about the {}.',
]


LO_FRAMES_2 = [
    'They argued for an hour about the {}.', 'I was not expecting the {}.', 'She asked a question about the {}.',
    'Somebody else bought the {}.', 'He laughed when he saw the {}.', 'We talked to the owner of the {}.',
    'You never told me about the {}.', 'They took a photo of the {}.', 'I keep thinking about the {}.',
    'She searched everywhere for the {}.', 'He was not happy with the {}.', 'We read an article about the {}.',
    'They made a list that included the {}.', 'I almost forgot about the {}.', 'She chose a different {}.',
    'He sent a message about the {}.', 'We waited a long time for the {}.', 'They could not afford the {}.',
    'I noticed something odd about the {}.', 'She would rather not discuss the {}.',
]

NEW_HI = [
    ('pillow', 'At night he rests his head on a pillow.'),
    ('ladder', 'To reach the high shelf he climbed a ladder.'),
    ('kettle', 'To make some tea, she boiled water in the kettle.'),
    ('blanket', 'On cold nights she sleeps under a thick blanket.'),
    ('candle', 'When the power went out, he lit a candle.'),
    ('mirror', 'Before going out, she checked her face in the mirror.'),
    ('wallet', 'He paid for the meal with cash from his wallet.'),
    ('toaster', 'For breakfast he put two slices of bread in the toaster.'),
    ('microphone', 'The singer stepped up and held the microphone.'),
    ('telescope', 'To look at the planets, she used a telescope.'),
    ('calendar', 'He wrote the date of the party on the calendar.'),
    ('pencil', 'To draw the picture, she sharpened her pencil.'),
    ('bicycle', 'Every morning he rides to work on his bicycle.'),
    ('tunnel', 'The train went dark as it entered the tunnel.'),
    ('harbour', 'The fishing boats returned safely to the harbour.'),
    ('castle', 'The king and queen lived in a stone castle.'),
    ('volcano', 'Hot lava poured down the side of the volcano.'),
    ('carrot', 'The rabbit nibbled on a fresh orange carrot.'),
    ('onion', 'Her eyes watered as she chopped the onion.'),
    ('lemon', 'The drink tasted sour because of the lemon.'),
    ('garden', 'She grows tomatoes and herbs in the garden.'),
    ('kitchen', 'He cooked dinner for everyone in the kitchen.'),
    ('camera', 'To take a photo, he picked up his camera.'),
    ('whistle', 'The referee stopped the game with his whistle.'),
    ('ticket', 'You cannot board the train without a ticket.'),
    ('swimsuit', 'Before jumping in the pool, she put on her swimsuit.'),
    ('feathers', 'The bird cleaned its wings and smoothed its feathers.'),
    ('shadow', 'Late in the afternoon the tree cast a long shadow.'),
    ('dinosaur', 'At the museum we saw the bones of a huge dinosaur.'),
    ('tractor', 'The farmer ploughed the field with his tractor.'),
    ('parachute', 'He jumped out of the plane and opened his parachute.'),
    ('classroom', 'The pupils sat quietly in the classroom.'),
    ('hammer', 'To hit the nail, he picked up a hammer.'),
    ('ruler', 'To draw a straight line, use a ruler.'),
    ('toothpaste', 'On his brush he squeezed some toothpaste.'),
    ('raincoat', 'It was pouring outside, so she wore her raincoat.'),
    ('sunglasses', 'On the sunny beach she wore her sunglasses.'),
    ('motorway', 'The cars sped along the busy motorway.'),
    ('lighthouse', 'Ships stay clear of the rocks thanks to the lighthouse.'),
    ('orchestra', 'The conductor raised his baton to lead the orchestra.'),
    ('skateboard', 'The boy rolled down the hill on his skateboard.'),
    ('microwave', 'He heated up the leftovers in the microwave.'),
    ('calculator', 'To add up the numbers, she used a calculator.'),
    ('blender', 'She made a fruit smoothie in the blender.'),
    ('freezer', 'The ice cream was kept cold in the freezer.'),
    ('trumpet', 'The jazz player blew a loud note on his trumpet.'),
    ('magnet', 'The paper clips jumped up and stuck to the magnet.'),
    ('puzzle', 'He found the last piece and finished the puzzle.'),
    ('necklace', 'Around her neck she wore a silver necklace.'),
    ('snowman', 'The children rolled up snow to build a snowman.'),
    ('fireworks', 'At midnight the sky lit up with fireworks.'),
    ('luggage', 'At the airport we checked in our luggage.'),
    ('rainbow', 'After the rain, the sun came out and we saw a rainbow.'),
    ('crocodile', 'In the muddy river lurked a hungry crocodile.'),
    ('saddle', 'Before riding the horse, she adjusted the saddle.'),
    ('trolley', 'At the supermarket he pushed the shopping trolley.'),
    ('microscope', 'The scientist looked at the cells under a microscope.'),
    ('stove', 'She heated the pan on the stove.'),
    ('radio', 'In the car we listened to music on the radio.'),
    # replacements for the keywords below that are also Strange (SUS) words
    ('toothbrush', 'Every night she cleans her teeth with her toothbrush.'),
    ('notebook', 'During the lecture she wrote notes in her notebook.'),
    ('bandage', 'The nurse covered the cut on his finger with a bandage.'),
    ('stapler', 'To keep the pages together, she used a stapler.'),
    ('tablecloth', 'Before dinner they spread out a clean tablecloth.'),
    ('sponge', 'She scrubbed the dirty pan with a sponge.'),
    ('wardrobe', 'She hung her dresses in the wardrobe.'),
    ('chimney', 'Smoke rose from the top of the chimney.'),
    ('pancakes', 'On Sunday mornings they pour syrup on their pancakes.'),
    ('scarf', 'Around his neck he wore a woolly scarf.'),
    ('kitten', 'The mother cat licked her tiny kitten.'),
    ('cupboard', 'The plates are kept in the kitchen cupboard.'),
    ('drawer', 'She keeps her socks in the top drawer.'),
    ('sandwich', 'For lunch he packed a ham sandwich.'),
    ('helicopter', 'The injured climber was rescued by a helicopter.'),
    ('thermometer', 'To check her fever, he used a thermometer.'),
    ('binoculars', 'To watch the distant birds, he used binoculars.'),
    ('apron', 'Before cooking, the chef put on his apron.'),
    ('pebble', 'Across the pond he skimmed a flat pebble.'),
    ('bonfire', 'On the beach they sat around a bonfire.'),
    ('teapot', 'She poured the tea from a china teapot.'),
    ('postcard', 'From her holiday she sent us a postcard.'),
]
# 1.1 keywords that turned out to be Strange (SUS) words too: their pairs stay in the list (indices, ids and voices
# of later items unchanged) but never ship; the real-data solver saw their sound-alikes as neighbours in Strange
EXCLUDED = {'blanket', 'candle', 'castle', 'garden', 'hammer', 'kettle', 'ladder', 'lemon', 'magnet', 'mirror', 'onion',
            'pencil', 'pillow', 'puzzle', 'saddle', 'ticket', 'tunnel', 'wallet', 'whistle'}
N_OLD = 100                      # HI entries of 1.0 (index i -> repair-<i+1>; frames LO_FRAMES[i % 20])


def lo_text(i, kw):
    if i < N_OLD:
        return LO_FRAMES[i % len(LO_FRAMES)].format(kw)
    return LO_FRAMES_2[(i - N_OLD) % len(LO_FRAMES_2)].format(kw)


# keywords 1.0 left out for the audio budget; 1.1 ships them (after the 1.0 pairs, so 1.0 voices stay put)
DROPPED = {'saw', 'tide', 'vote', 'nets', 'leash', 'receipt', 'mustard', 'chalk', 'ribbon', 'purse', 'hiccups',
           'mittens', 'shampoo', 'seatbelt', 'doorbell', 'fuel', 'wool', 'mail', 'ink', 'ice'}


def pairs(include_excluded=False):
    """Pairs in render order (1.0 pairs, the ones 1.0 held back, the 1.1 ones). With include_excluded the
    EXCLUDED pairs stay in place, so render jobs keep every other pair's voice."""
    import lexicon
    allhi = HI + NEW_HI
    order = [i for i, (k, _) in enumerate(HI) if k not in DROPPED] + \
        [i for i, (k, _) in enumerate(HI) if k in DROPPED] + list(range(len(HI), len(allhi)))
    pool = [k for k, _ in allhi if k not in EXCLUDED]
    out = []
    for i in order:
        kw, hi = allhi[i]
        if kw in EXCLUDED and not include_excluded:
            continue
        assert hi.rstrip('.').split()[-1].lower().strip("'") == kw, (kw, hi)
        near = sorted((lexicon.phon_distance(kw, o), o) for o in pool if o != kw)
        out.append({'id': f'repair-{i + 1:03d}', 'keyword': kw, 'hi': hi, 'lo': lo_text(i, kw),
                    'foils': [o for _, o in near[:3]]})
    return out


def check():
    """Keywords unique, none a closed-set noun or a Lab matrix word."""
    import content_probe
    import content_words as CW
    mx = {w for k, v in content_probe.vocab('matrix').items() if k != 'slots' for w in v}
    import content_sus as CS
    sus = {w for v in CS.pools().values() for w in v}
    kws = [k for k, _ in HI + NEW_HI]
    probs = [f'duplicate keyword {k}' for k in set(kws) if kws.count(k) > 1]
    probs += [f'keyword is a closed-set noun: {k}' for k in kws if k in CW.NOUNS]
    probs += [f'keyword is a matrix word: {k}' for k in kws if k in mx]
    probs += [f'keyword is also a Strange word: {k}' for k in kws if k in sus and k not in EXCLUDED]
    return probs


def sentences(include_excluded=False):
    """The engine's shape: one item per sentence, key = index of the keyword in words, pred 'hi' | 'lo',
    alts = keywords of other items (closed set), foils = nearest-sounding keywords."""
    import random
    from common import norm_words
    ps = pairs(include_excluded)
    kws = [p['keyword'] for p in ps]
    rng = random.Random('earshot-repair')
    out = []
    for p in ps:
        others = [k for k in kws if k != p['keyword'] and k not in p['foils']]
        alts = rng.sample(others, 2)
        for pred in ('hi', 'lo'):
            w = norm_words(p[pred])
            out.append({'id': f"{p['id']}-{pred}", 'pair': p['id'], 'text': p[pred], 'words': w,
                        'key': len(w) - 1 - w[::-1].index(p['keyword']), 'keyword': p['keyword'], 'pred': pred,
                        'alts': alts, 'foils': p['foils']})
    return out


def vocab(key):
    if key == 'repair':
        return sentences()
    raise KeyError(key)


if __name__ == '__main__':
    ps = pairs()
    ss = sentences()
    print(len(ps), 'pairs', len(ss), 'sentences', ss[0], ss[-1])
    assert len({p['keyword'] for p in ps}) == len(ps)
    print('problems:', check() or 'none')
