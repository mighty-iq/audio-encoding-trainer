"""Earshot 1.2 plan D1 (R20 V6): other-language crowds. Original everyday sentences, written for this app (no
copied text), in five languages that Kokoro-82M speaks through espeak-ng's phonemes: Spanish, French, Italian,
Brazilian Portuguese and Hindi. Each language's crowd has six talkers, three of each sex: the Kokoro voices of that
language first, then Kokoro voices of the other languages (not English ones) speaking it, so no English-model voice
and no Lab probe voice is in a crowd. Each talker says eight of the 24 sentences (every sentence by two talkers); the
renders stay in the work folder (database 'langsent', never packed) and crowds.py mixes them into 60-s loops.
Licence: Kokoro-82M weights and voices, Apache-2.0 (the voices' training data as in LICENSES-ASSETS.md); espeak-ng
runs at build time only.
"""

LANGS = {
    'es': {'name': 'Spanish', 'espeak': 'es', 'voices': [('ef_dora', 'f'), ('pf_dora', 'f'), ('if_sara', 'f'),
                                                        ('em_alex', 'm'), ('em_santa', 'm'), ('im_nicola', 'm')],
           'sentences': [
               'Mañana vamos al mercado temprano, antes de que haga calor.',
               '¿Has visto las llaves del coche? No las encuentro por ningún lado.',
               'Mi hermana llega el viernes por la noche con los niños.',
               'Este café está buenísimo, ¿dónde lo compraste?',
               'Creo que el partido empieza a las nueve, pero no estoy seguro.',
               'Ayer llovió tanto que se inundó la calle de mi abuela.',
               'Si quieres, te acompaño hasta la estación después de cenar.',
               'Tenemos que reservar mesa para el sábado, somos ocho.',
               'No me acuerdo del nombre de aquella película tan larga.',
               'El jefe dice que la reunión se ha cambiado al martes.',
               'Me encanta esta canción, la escuchaba mucho en el instituto.',
               '¿Te apetece pedir algo de postre o prefieres un té?',
               'Los vecinos de arriba han vuelto a mover los muebles a medianoche.',
               'Al final compré las zapatillas azules, estaban de oferta.',
               'Hace años que no vuelvo a mi pueblo, lo echo de menos.',
               '¿Sabes si la farmacia de la esquina abre los domingos?',
               'Mi primo trabaja en un hotel cerca de la playa.',
               'Hay que llamar al fontanero, el grifo de la cocina gotea otra vez.',
               'Esta tarde quiero terminar el libro que me regalaste.',
               'Dicen que mañana va a hacer mucho viento en la costa.',
               'Guárdame un trozo de tarta, que ahora vuelvo.',
               '¿Cuánto tardaste en llegar con tanto tráfico?',
               'Pensamos irnos de vacaciones a las montañas en agosto.',
               'Perdona, no te había oído, aquí hay demasiado ruido.']},
    'fr': {'name': 'French', 'espeak': 'fr-fr', 'voices': [('ff_siwis', 'f'), ('pf_dora', 'f'), ('ef_dora', 'f'),
                                                          ('im_nicola', 'm'), ('pm_alex', 'm'), ('em_alex', 'm')],
           'sentences': [
               "On se retrouve devant la gare vers sept heures, d'accord ?",
               "J'ai oublié mon parapluie chez ma sœur hier soir.",
               'Tu as goûté la tarte aux pommes ? Elle est délicieuse.',
               'Mon voisin repeint encore sa porte d\'entrée en vert.',
               "Le bus était tellement plein que j'ai dû attendre le suivant.",
               'On pourrait aller au cinéma samedi, si tu es libre.',
               'Ma grand-mère fête ses quatre-vingts ans au printemps.',
               'Il faut que je rappelle le garage avant midi.',
               "Ce restaurant est trop bruyant, on ne s'entend plus.",
               'Elle a trouvé un nouvel appartement près du canal.',
               "Je ne sais plus où j'ai mis mes lunettes de soleil.",
               "Les enfants ont joué dans le jardin tout l'après-midi.",
               'Tu veux encore un peu de fromage avant le dessert ?',
               'Le train de nuit part à vingt-deux heures quinze.',
               "J'ai commencé à apprendre la guitare le mois dernier.",
               "On a marché le long de la rivière jusqu'au vieux pont.",
               'Il paraît que la boulangerie du coin va fermer.',
               'Mon frère arrive demain avec sa nouvelle voiture.',
               "Ça fait longtemps qu'on ne s'est pas vus, tu n'as pas changé.",
               'Je préfère rentrer à pied, il fait si beau ce soir.',
               "La réunion a duré trois heures, j'étais épuisé.",
               "Tu peux me passer le sel, s'il te plaît ?",
               'Nous partons en Bretagne la semaine prochaine.',
               "Excuse-moi, je n'ai pas entendu ce que tu as dit."]},
    'it': {'name': 'Italian', 'espeak': 'it', 'voices': [('if_sara', 'f'), ('ef_dora', 'f'), ('pf_dora', 'f'),
                                                        ('im_nicola', 'm'), ('em_alex', 'm'), ('pm_santa', 'm')],
           'sentences': [
               'Ieri sera abbiamo mangiato in quel ristorante vicino al fiume.',
               'Domani mattina devo portare la macchina dal meccanico.',
               'Hai sentito che Marco si è trasferito a Milano?',
               "Questa pizza è troppo buona, ne prendo un'altra fetta.",
               'Il treno è in ritardo di venti minuti, come al solito.',
               'Mia madre prepara sempre le lasagne la domenica.',
               "Non trovo più il caricatore del telefono, l'hai visto?",
               "Stasera c'è la partita, vieni a guardarla da noi?",
               'Abbiamo passato le vacanze in montagna con gli amici.',
               'La biblioteca chiude alle sette, dobbiamo sbrigarci.',
               'Che bella giornata, andiamo a fare una passeggiata.',
               'Il mio vicino suona la tromba ogni sera dopo cena.',
               'Ho comprato un vestito nuovo per il matrimonio di Giulia.',
               "Scusa, puoi ripetere? C'è troppo rumore qui.",
               "Il negozio all'angolo vende un gelato buonissimo.",
               'Mio nonno racconta sempre le stesse storie di quando era giovane.',
               'Prendiamo un caffè prima di entrare in ufficio?',
               'La settimana prossima comincio un corso di cucina.',
               'Mi sono dimenticato di chiudere la finestra della cucina.',
               'Il concerto di sabato è stato fantastico.',
               'Quanto costa il biglietto per Firenze?',
               'Ho dormito pochissimo, i vicini facevano festa.',
               'Ti va di venire al mare con noi in agosto?',
               'Il pane di questo forno è sempre caldo la mattina.']},
    'pt': {'name': 'Portuguese', 'espeak': 'pt-br', 'voices': [('pf_dora', 'f'), ('ef_dora', 'f'), ('if_sara', 'f'),
                                                              ('pm_alex', 'm'), ('pm_santa', 'm'), ('im_nicola', 'm')],
           'sentences': [
               'Você viu onde eu deixei a chave do carro hoje de manhã?',
               'Amanhã a gente vai almoçar na casa da minha tia.',
               'Esse restaurante está sempre cheio no fim de semana.',
               'Eu adoro essa música, me lembra da praia.',
               'O ônibus atrasou de novo e eu cheguei atrasado no trabalho.',
               'Minha irmã começou a estudar violão no mês passado.',
               'Vamos marcar um café na quinta-feira à tarde?',
               'Choveu tanto ontem que a rua ficou alagada.',
               'Não esquece de comprar pão quando voltar para casa.',
               'O jogo vai começar às nove, vamos assistir juntos?',
               'Meu vizinho tem um cachorro que late a noite inteira.',
               'Faz muito tempo que eu não viajo para o interior.',
               'Você prefere suco de laranja ou de maracujá?',
               'A reunião foi adiada para a semana que vem.',
               'Comprei um tênis novo, mas ficou um pouco apertado.',
               'Eles se mudaram para um apartamento perto do parque.',
               'Desculpa, não ouvi direito, aqui está muito barulho.',
               'O mercado da esquina fecha mais cedo aos domingos.',
               'Minha avó faz o melhor bolo de cenoura do mundo.',
               'Quer dividir uma pizza comigo depois do cinema?',
               'O trânsito estava horrível, levei uma hora para chegar.',
               'Eu acho que vai fazer frio no fim de semana.',
               'A festa de aniversário dele vai ser no sábado.',
               'Me passa o sal, por favor?']},
    'hi': {'name': 'Hindi', 'espeak': 'hi', 'voices': [('hf_alpha', 'f'), ('hf_beta', 'f'), ('jf_alpha', 'f'),
                                                      ('hm_omega', 'm'), ('hm_psi', 'm'), ('zm_yunxi', 'm')],
           'sentences': [
               'कल शाम हम बाज़ार गए थे और बहुत सारी सब्ज़ियाँ ख़रीदीं।',
               'क्या तुमने मेरी चाबियाँ कहीं देखी हैं?',
               'मेरी बहन अगले हफ़्ते दिल्ली से आ रही है।',
               'यह चाय बहुत अच्छी बनी है, थोड़ी और मिलेगी?',
               'आज बारिश की वजह से ट्रेन देर से आई।',
               'हम रविवार को फ़िल्म देखने चलेंगे।',
               'मुझे लगता है कि दुकान नौ बजे बंद हो जाती है।',
               'मेरे दादाजी रोज़ सुबह पार्क में टहलने जाते हैं।',
               'तुम्हारा नया घर स्टेशन से कितनी दूर है?',
               'माफ़ कीजिए, यहाँ बहुत शोर है, मैं सुन नहीं पाया।',
               'आज खाने में दाल, चावल और रोटी है।',
               'उसने कहा कि वह थोड़ी देर में फ़ोन करेगा।',
               'बच्चे पूरे दिन छत पर पतंग उड़ाते रहे।',
               'मैंने अपनी माँ के लिए एक नई साड़ी ख़रीदी।',
               'कल ऑफ़िस में बहुत काम था, मैं थक गया हूँ।',
               'क्या तुम मेरे साथ शादी में चलोगे?',
               'इस गाने को सुनकर मुझे कॉलेज के दिन याद आते हैं।',
               'सड़क पर इतना ट्रैफ़िक था कि हम एक घंटा फँसे रहे।',
               'मेरे भाई ने नई साइकिल ली है।',
               'चलो, खाना ठंडा हो रहा है।',
               'अगले महीने हम पहाड़ों पर घूमने जाएँगे।',
               'उसकी आवाज़ बहुत मीठी है, वह अच्छा गाती है।',
               'दूध ख़त्म हो गया है, कोई ले आएगा?',
               'आज मौसम बहुत सुहाना है।']},
}
PER_TALKER = 8


def plan():
    """[{id, lang, voice, sex, k, text}]: talker t of a language says sentences t*4 .. t*4+7 (mod 24), so every
    sentence is said by two talkers and every talker says eight."""
    out = []
    for lg, d in LANGS.items():
        n = len(d['sentences'])
        for t, (v, sex) in enumerate(d['voices']):
            for j in range(PER_TALKER):
                k = (t * 4 + j) % n
                out.append({'id': f'kokoro.{v}.langsent.{lg}-{k + 1:02d}', 'lang': lg, 'espeak': d['espeak'],
                            'voice': v, 'sex': sex, 'k': k, 'text': d['sentences'][k]})
    return out


def check():
    import plan as P
    errs = []
    english = {v for v, _, _ in P.KOKORO_EN}
    for lg, d in LANGS.items():
        vs = [v for v, _ in d['voices']]
        if len(set(vs)) != 6 or sum(1 for _, s in d['voices'] if s == 'f') != 3:
            errs.append(f'{lg}: six talkers, three of each sex')
        if set(vs) & (english | P.PROBE_ALL):
            errs.append(f'{lg}: English or probe voice in the crowd: {sorted(set(vs) & (english | P.PROBE_ALL))}')
        if len(d['sentences']) != 24 or len(set(d['sentences'])) != 24:
            errs.append(f'{lg}: 24 distinct sentences')
    return errs


if __name__ == '__main__':
    import sys
    sys.path.insert(0, __import__('os').path.dirname(__file__))
    print(len(plan()), 'renders; problems:', check() or 'none')
