// The game's two languages. English texts live where they are used and serve as the keys; this file holds the Finnish ones.
// tr('Split {0}', 1) gives the text in the chosen language. Static texts of index.html are swapped by set().
(function () {
  const FI = {
    // loading
    'Loading the forest': 'Ladataan metsää', 'Setting the stage': 'Valmistellaan erikoiskoetta', 'Preparing the light': 'Säädetään valoja', 'Building the circuit': 'Rakennetaan rataa', 'Driving out to Pinsiö': 'Ajetaan Pinsiöön',
    '{0} did not load. Check the connection and try again.': '{0} ei latautunut. Tarkista verkkoyhteys ja yritä uudelleen.',
    'The file list did not load. Check the connection and reload the page.': 'Tiedostoluettelo ei latautunut. Tarkista verkkoyhteys ja lataa sivu uudelleen.',
    'This game needs WebGL 2. Try a current version of Chrome, Edge, Firefox or Safari, with graphics acceleration switched on.': 'Peli tarvitsee WebGL 2 -tuen. Kokeile Chromen, Edgen, Firefoxin tai Safarin uusinta versiota ja varmista, että grafiikkakiihdytys on päällä.',
    // tracks and conditions
    '2.8 km circuit': '2,8 km moottorirata', '6.0 km village road': '6,0 km kylätietä',
    'The full circuit at Hämeenlinna, driven against the clock.': 'Koko Hämeenlinnan moottorirata kelloa vastaan.',
    'Virtasentie, Rajalantie and Pinsiöntie: real gravel roads between the fields and farms of Pinsiö.': 'Virtasentie, Rajalantie ja Pinsiöntie: oikeita sorateitä Pinsiön peltojen ja maatilojen keskellä.',
    'Random track': 'Arvottu rata', 'From a seed': 'Siemenluvusta', 'Drawing new roads': 'Piirretään uusia teitä', 'Seed': 'Siemenluku', 'Open': 'Avaa', 'New random track': 'Arvo uusi rata', 'Driven before': 'Aiemmin ajetut',
    'Invented gravel roads around the village of {0}: {1}, {2} and {3}. The same seed always gives the same track.': 'Keksittyjä sorateitä kylässä nimeltä {0}: {1}, {2} ja {3}. Sama siemenluku antaa aina saman radan.',
    'Midsummer gravel': 'Juhannuksen sora', 'July tarmac': 'Heinäkuun asfaltti', 'July gravel': 'Heinäkuun sora', 'October night rain': 'Lokakuun yösade', 'January snow': 'Tammikuun lumi',
    'Loose surface, sun on the horizon': 'Irtosoraa, aurinko horisontissa', 'Dry asphalt, the fastest set-up': 'Kuiva asfaltti, nopein keli', 'Standing water, lamps on': 'Vettä radalla, valot päällä', 'Studded tyres, snowbanks both sides': 'Nastarenkaat, lumivallit molemmin puolin',
    'Low sun over uncut hay': 'Matala aurinko heinäpeltojen yllä', 'Dry and dusty, barley turning gold': 'Kuivaa ja pölyistä, ohra kellastuu', 'Wet gravel and no street lights': 'Märkää soraa, ei katuvaloja', 'Ploughed road, white fields': 'Aurattu tie, valkoiset pellot',
    // cars
    'Car': 'Auto', 'Modern': 'Moderni', 'Group B 1985': 'B-ryhmä 1985', 'Group 4 1978': 'Ryhmä 4 1978',
    'Four-wheel drive, 415 hp. Grips well and forgives mistakes.': 'Neliveto, 415 hv. Pitää hyvin ja antaa virheet anteeksi.',
    'Four-wheel drive, 540 hp. Short and restless, and the turbo wakes up late.': 'Neliveto, 540 hv. Lyhyt ja levoton, ja turbo herää myöhään.',
    'Rear-wheel drive, 270 hp. Light, revs high and corners sideways.': 'Takaveto, 270 hv. Kevyt ja kierrosherkkä, menee mutkat sivuttain.',
    // menu
    'Language': 'Kieli', 'Track': 'Rata', 'Stage conditions': 'Keli', 'Laps': 'Kierrokset', 'Livery': 'Väritys', 'Graphics': 'Grafiikka', 'Low': 'Matala', 'Medium': 'Keskitaso', 'High': 'Korkea', 'Distance': 'Matka', 'Rival time': 'Vastustajan aika', 'Start stage': 'Aja erikoiskoe', 'Touch steering': 'Kosketusohjaus', 'Steering': 'Ohjaus', 'Buttons': 'Napit', 'Stick': 'Tatti', 'Tilt': 'Kallistus', 'No tilt readings from this phone or browser, so the buttons are in use.': 'Puhelin tai selain ei kerro kallistusta, joten käytössä ovat napit.', 'Best {0}': 'Ennätys {0}', 'No time yet': 'Ei vielä aikaa', 'Controls and credits': 'Ohjaus ja tekijät',
    'help-keys': '<b>Näppäimistö</b> Aja nuolinäppäimillä tai WASD-näppäimillä. Välilyönti on käsijarru, C vaihtaa kameraa, R palauttaa auton radalle, F näyttää FPS-mittarin ja Esc pysäyttää pelin. Q ja E vaihtavat vaihdetta, kun vaihteisto on manuaalinen.',
    'help-pad': '<b>Peliohjain</b> Oikea liipaisin on kaasu ja vasen jarru. Ohjaa vasemmalla tatilla. Risti tai A on käsijarru, kolmio tai Y vaihtaa kameraa ja olkapainikkeet vaihtavat vaihdetta.',
    'help-touch': '<b>Kosketus</b> Valitse ohjaustapa tästä tai tauolla. Napit: nuolet ja polkimet. Tatti: paina ympyrää ja liu’uta sormea ylös kaasuttaaksesi, alas jarruttaaksesi ja sivuille kääntääksesi. Kallistus: pidä puhelinta vaakasuunnassa ja käännä sitä kuin rattia, polkimet ovat peukaloiden alla.',
    'help-data': '<b>Aineistot</b> Ahveniston rata ja rakennukset © OpenStreetMap contributors (ODbL). Korkeudet: ArcticDEM, Polar Geospatial Center, Mapzenin maastoruutujen kautta. Pinsiö sisältää Maanmittauslaitoksen Maastotietokannan, korkeusmallin ja ortokuvien aineistoa 12/2026 (CC BY 4.0) sekä Monilähteisen valtakunnan metsien inventoinnin kartta-aineistoa 2023, © Luonnonvarakeskus, 2023 (CC BY 4.0). Kaikkea on yksinkertaistettu ja muokattu. Pinsiön talojen värit ja pihat ovat keksittyjä. Skannatut puut, kivet, taivaat ja materiaalit: Poly Haven (CC0). Katsojat: Microsoft Rocketbox, Copyright (c) 2020 Microsoft (MIT-lisenssi). Auton kori perustuu Khronosin glTF Sample Assets -kokoelman malliin “Car Concept” (CC BY 4.0); sitä on muotoiltu, yksinkertaistettu ja maalattu uudelleen, ja sen logot on poistettu. Miehistöt ja sponsorit ovat keksittyjä. Peli ei liity moottorirataan. Pinsiön oikeat tiet ovat yleisiä kyläteitä: kilpaile täällä, älä siellä.',
    // graphics panel
    'Advanced graphics': 'Grafiikka-asetukset', 'Adjust': 'Säädä', 'Graphics level': 'Grafiikan taso', 'Custom': 'Oma', 'Done': 'Valmis', 'heavy': 'raskas', 'A level sets everything below. Your own changes are kept as the level Custom.': 'Taso määrää kaikki alla olevat asetukset. Omat muutoksesi säilyvät tasolla Oma.',
    'Picture': 'Kuva', 'Resolution': 'Tarkkuus', 'Adaptive resolution': 'Mukautuva tarkkuus', 'Lowers the resolution when the frame rate drops': 'Laskee tarkkuutta, kun kuvataajuus putoaa', 'Edge smoothing (MSAA)': 'Reunojen pehmennys (MSAA)', 'Smoothing over time (TAA)': 'Ajallinen pehmennys (TAA)', 'Edges and leaves stay steady in motion': 'Reunat ja lehdet eivät välky liikkeessä', 'Sharpening': 'Terävöinti', 'Motion blur': 'Liike-epäterävyys', 'Depth of field': 'Syväterävyys', 'In the menu and in replays': 'Valikossa ja uusinnoissa',
    'View distance': 'Piirtoetäisyydet', 'Trees': 'Puut', 'Simple 3D trees': 'Kevyet 3D-puut', 'Beyond these, trees are flat pictures': 'Näitä kauempana puut ovat litteitä kuvia', 'Full 3D trees': 'Täydet 3D-puut', 'Grass and crops': 'Nurmi ja vilja', 'Plant density': 'Kasvien tiheys',
    'Shadows': 'Varjot', 'Shadow distance': 'Varjojen etäisyys', 'Shadow resolution': 'Varjojen tarkkuus', 'Soft edges': 'Pehmeät reunat', 'The edge widens with the distance from what casts it': 'Reuna levenee, mitä kauempana varjostaja on', 'Good': 'Hyvä', 'Best': 'Paras', 'Contact shadows': 'Kosketusvarjot', 'Small things cast a shadow too': 'Pienetkin esineet saavat varjon', 'Shadow updates': 'Varjojen päivitys', 'Sparse': 'Harva', 'Frequent': 'Tiheä',
    'Light': 'Valo', 'Good and Best also let light bounce': 'Hyvä ja Paras myös heijastavat valoa pinnoista', 'Basic': 'Perus', 'Shade under trees': 'Metsän hämäryys', 'Sun rays': 'Auringonsäteet', 'Near': 'Lähellä', 'Far': 'Kauas', 'Clear air': 'Kirkas ilma', 'Far hills turn blue instead of fading into haze': 'Kaukomaisema sinertyy eikä huku utuun', 'Reflections on the car': 'Auton heijastukset',
    'Surfaces': 'Pinnat', 'Ground relief': 'Maanpinnan syvyys', 'Detailed leaves': 'Tarkempi lehvästö',
    // race
    'Game view': 'Pelinäkymä', 'Pace notes': 'Nuotit', 'Stage time': 'EK-aika', 'Lap {0} of {1}': 'Kierros {0}/{1}', 'Rival': 'Vastustaja', 'Your best': 'Oma ennätys', 'Split {0}': 'Väliaika {0}', 'crest': 'nyppylä', 'long': 'pitkä', 'tightens': 'kiristyy', 'opens': 'aukeaa', 'HP': 'N', 'now': 'nyt',
    'Wrong way': 'Väärä suunta', 'Press Reset to recover': 'Paina Palauta', 'Press R to recover': 'Palauta auto R-näppäimellä', 'Recovered, +3 seconds': 'Palautettu, +3 sekuntia', 'Chase': 'Takaa', 'Far chase': 'Kauempaa takaa', 'Bonnet': 'Konepelti', 'Trackside': 'Radan varrelta',
    'Steer left': 'Ohjaa vasemmalle', 'Steer right': 'Ohjaa oikealle', 'Hand\u00adbrake': 'Käsi\u00adjarru', 'Brake': 'Jarru', 'Gas': 'Kaasu', 'Driving stick': 'Ajotatti', 'No tilt sensor, using buttons': 'Ei kallistustietoa, käytössä napit', 'Camera': 'Kamera', 'Reset': 'Palauta', 'Pause': 'Tauko',
    // pause
    'Paused': 'Tauko', 'Continue': 'Jatka', 'Restart stage': 'Aloita alusta', 'Back to menu': 'Takaisin valikkoon', 'Driving assists': 'Ajoavut', 'Assists': 'Ajoavut', 'On': 'Päällä', 'Off': 'Pois', 'Gearbox': 'Vaihteisto', 'Automatic': 'Automaatti', 'Manual': 'Manuaali', 'Co-driver': 'Kartanlukija', 'Silent': 'Pois', 'Volume': 'Äänet', 'vol-low': 'Hiljaa', 'Full': 'Täysi', 'Rival ghost': 'Haamuauto', 'FPS counter': 'FPS-mittari',
    // result
    'Gold': 'Kultaa', 'Silver': 'Hopeaa', 'Bronze': 'Pronssia', 'Finished': 'Maalissa', '{0} lap': '{0} kierros', '{0} laps': '{0} kierrosta', 'Previous best': 'Edellinen ennätys', 'Penalties': 'Rangaistukset', 'None': 'Ei yhtään', 'Top speed': 'Huippunopeus', 'Drive again': 'Aja uudelleen',
    'Nothing left to win here. Try another surface.': 'Täällä ei ole enää voitettavaa. Kokeile toista keliä.', 'Gold needs {0}': 'Kultaan tarvitaan {0}', 'Silver needs {0}': 'Hopeaan tarvitaan {0}', 'Bronze needs {0}': 'Pronssiin tarvitaan {0}',
  };
  const SAME = new Set(['Ahvenisto Rally', 'Harju', 'Kelo', 'Suopursu', 'Suomi', 'English', 'Ultra', 'Overkill', 'Ambient occlusion', 'km/h']);
  const L = (window.LangLib = { id: 'en', missing: new Set(), keys: Object.keys(FI) });
  const find = k => { if (L.id !== 'fi') return null; const v = FI[k]; if (v == null && !SAME.has(k) && /\p{L}{2}/u.test(k)) L.missing.add(k); return v; };
  L.tr = (k, ...a) => (find(k) ?? k).replace(/\{(\d)\}/g, (_, i) => a[i]);
  L.num = s => (L.id === 'fi' ? String(s).replace('.', ',') : String(s));
  // static texts: elements with data-tr hold markup or need a key of their own, everything else is found by its English text
  const blocks = [...document.querySelectorAll('[data-tr]')].map(e => [e, e.innerHTML]), labels = [...document.querySelectorAll('[aria-label]')].map(e => [e, e.getAttribute('aria-label')]), texts = [];
  for (const s of document.querySelectorAll('body>section')) { const w = document.createTreeWalker(s, NodeFilter.SHOW_TEXT); while (w.nextNode()) { const n = w.currentNode; if (n.data.trim() && !n.parentElement.closest('[data-tr]')) texts.push([n, n.data.trim()]); } }
  L.set = want => {
    L.id = want === 'fi' || want === 'en' ? want : (navigator.languages || [navigator.language]).some((l, i) => i === 0 && /^fi/i.test(l)) ? 'fi' : 'en'; document.documentElement.lang = L.id;
    for (const [e, en] of blocks) e.innerHTML = find(e.dataset.tr) ?? en; for (const [e, en] of labels) e.setAttribute('aria-label', L.tr(en)); for (const [n, en] of texts) n.data = L.tr(en);
  };
  let saved; try { saved = JSON.parse(localStorage.getItem('ahv.opt') || '{}').lang; } catch (e) { /* storage is off: go by the browser's language */ } L.set(saved);
})();
