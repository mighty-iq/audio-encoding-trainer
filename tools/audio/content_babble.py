"""Original everyday sentences used only to build babble and background talkers (never scored).
They avoid the training nouns and call signs where possible so a masker word is not mistaken for a target."""

BABBLE = [
    'We could take the early bus if the weather holds up.',
    'I already told them the meeting moved to Thursday afternoon.',
    'She said the new place opens later than the old one.',
    'Honestly I think the second option was much better.',
    'They cleared out the loft over the long weekend.',
    'If you see the manager, ask about the parking permit.',
    'My brother keeps forgetting where he leaves his wallet.',
    'The film was fine, but the ending felt rushed.',
    'We should probably order before the kitchen closes.',
    'He finally got the old radio working again.',
    'Do you remember the name of that little bakery?',
    'Let me check the timetable online first.',
    'The music upstairs went on until almost midnight.',
    'I would rather walk, it is only ten minutes from here.',
    'Somebody left a basket of oranges on the front step.',
    'We ran out of milk again this morning.',
    'The tickets were cheaper than I expected.',
    'Could you send me the photos from the trip?',
    'The garden looks so different after all that rain.',
    'Her new job starts at the beginning of next month.',
    'I think the printer upstairs is broken again.',
    'They want to visit the museum while it is quiet.',
    'Go by the church and it is the second house.',
    'These rolls are nicer on the day they are baked.',
    'Nobody expected the shop to sell out so quickly.',
    'We spent most of the evening talking about school.',
    'Put the forms on the side and I will look at them later.',
    'The meeting ran long, so we got home after dark.',
    'It gets really cold here once the sun goes down.',
    'I wonder if the library is open on holidays.',
    'He plays the guitar every evening after dinner.',
    'Shall we sit outside, or is it too windy?',
    'The new neighbours seem friendly enough so far.',
    'Remind me to call my aunt before the weekend.',
    'That was the loudest thunder I have ever heard.',
    'They are building a playground next to the station.',
    'I keep meaning to learn how to swim properly.',
    'The coffee machine at work makes a terrible noise.',
    'We could share a taxi if you are going that way.',
    'Everyone agreed the dessert was the best part.',
]


# Fix round 4 (RV11b-stimuli S11b-02): six sentences re-worded because they nearly matched a Lab probe sentence
# (tools/audio/probe_near.py). A re-worded sentence gets a new item id ('-r2'), so it is voiced again; the old
# renders stay in the database and never ship (pack.excluded_items: RETIRED).
REVISED = {5: 'r2', 10: 'r2', 23: 'r2', 24: 'r2', 27: 'r2', 28: 'r2'}
RETIRED = {f'babble-{i:03d}' for i in REVISED}


def items():
    return [{'id': f'babble-{i + 1:03d}' + (f'-{REVISED[i + 1]}' if i + 1 in REVISED else ''), 'text': t}
            for i, t in enumerate(BABBLE)]
