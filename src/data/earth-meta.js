// Hand-written flavour data for the two Earth scenarios. Deliberately coarse:
// one main language and religion per country, a few regional pockets.

// Language families: hue on the language map and the naming style new places use.
export const FAMILIES = {
  Romance: [2, 'latin'], Iranian: [20, 'persian'], 'Indo-Aryan': [32, 'indic'], Berber: [40, 'berber'],
  Semitic: [50, 'semitic'], Sinitic: [60, 'sinitic'], 'Tibeto-Burman': [70, 'sinitic'], Tai: [82, 'sinitic'],
  Austroasiatic: [92, 'sinitic'], Bantu: [105, 'bantu'], 'Niger-Congo': [118, 'bantu'], 'Nilo-Saharan': [130, 'nilotic'],
  Cushitic: [138, 'nilotic'], Slavic: [150, 'slavic'], Baltic: [162, 'slavic'], Turkic: [178, 'turkic'],
  Mongolic: [190, 'turkic'], Germanic: [212, 'germanic'], Uralic: [232, 'uralic'], Hellenic: [248, 'greek'],
  Caucasian: [258, 'persian'], Koreanic: [272, 'korean'], Japonic: [285, 'japonic'], Dravidian: [300, 'dravid'],
  Austronesian: [318, 'polynesian'], Papuan: [328, 'papuan'], Amerindian: [342, 'quechua'], 'Eskimo-Aleut': [196, 'inuit'],
  Creole: [12, 'latin'],
};

// [language, family, countries...]
export const MODERN_LANGS = [
  ['English', 'Germanic', 'US GB CA AU NZ IE JM BS BB TT GY BZ AG DM GD KN LC VC LR SL SG'],
  ['German', 'Germanic', 'DE AT CH LI'], ['Dutch', 'Germanic', 'NL BE SR'], ['Swedish', 'Germanic', 'SE'],
  ['Norwegian', 'Germanic', 'NO'], ['Danish', 'Germanic', 'DK'], ['Icelandic', 'Germanic', 'IS'],
  ['Spanish', 'Romance', 'MX ES AR CO PE VE CL EC GT CU BO DO HN SV NI CR PA UY GQ AD'],
  ['Portuguese', 'Romance', 'BR PT AO MZ GW CV ST TL'], ['French', 'Romance', 'FR LU MC CI CM GA SC MU'],
  ['Italian', 'Romance', 'IT SM VA'], ['Romanian', 'Romance', 'RO MD'], ['Haitian Creole', 'Creole', 'HT'],
  ['Russian', 'Slavic', 'RU BY'], ['Ukrainian', 'Slavic', 'UA'], ['Polish', 'Slavic', 'PL'],
  ['Czech', 'Slavic', 'CZ'], ['Slovak', 'Slavic', 'SK'], ['Serbo-Croatian', 'Slavic', 'RS HR BA ME'],
  ['Slovene', 'Slavic', 'SI'], ['Bulgarian', 'Slavic', 'BG MK'], ['Lithuanian', 'Baltic', 'LT'], ['Latvian', 'Baltic', 'LV'],
  ['Greek', 'Hellenic', 'GR CY'], ['Albanian', 'Hellenic', 'AL XK'], ['Armenian', 'Caucasian', 'AM'],
  ['Georgian', 'Caucasian', 'GE'], ['Maltese', 'Semitic', 'MT'],
  ['Finnish', 'Uralic', 'FI'], ['Estonian', 'Uralic', 'EE'], ['Hungarian', 'Uralic', 'HU'],
  ['Arabic', 'Semitic', 'SA EG SD LY TN DZ MA MR YE OM AE QA BH KW IQ SY JO LB PS TD EH'],
  ['Hebrew', 'Semitic', 'IL'], ['Amharic', 'Semitic', 'ET'], ['Tigrinya', 'Semitic', 'ER'],
  ['Somali', 'Cushitic', 'SO DJ'], ['Turkish', 'Turkic', 'TR'], ['Azerbaijani', 'Turkic', 'AZ'],
  ['Kazakh', 'Turkic', 'KZ'], ['Uzbek', 'Turkic', 'UZ'], ['Turkmen', 'Turkic', 'TM'], ['Kyrgyz', 'Turkic', 'KG'],
  ['Mongolian', 'Mongolic', 'MN'], ['Persian', 'Iranian', 'IR TJ'], ['Pashto', 'Iranian', 'AF'],
  ['Hindi', 'Indo-Aryan', 'IN'], ['Bengali', 'Indo-Aryan', 'BD'], ['Punjabi', 'Indo-Aryan', 'PK'],
  ['Nepali', 'Indo-Aryan', 'NP BT'], ['Sinhala', 'Indo-Aryan', 'LK MV'],
  ['Mandarin', 'Sinitic', 'CN TW'], ['Korean', 'Koreanic', 'KR KP'], ['Japanese', 'Japonic', 'JP'],
  ['Vietnamese', 'Austroasiatic', 'VN'], ['Khmer', 'Austroasiatic', 'KH'], ['Thai', 'Tai', 'TH'], ['Lao', 'Tai', 'LA'],
  ['Burmese', 'Tibeto-Burman', 'MM'], ['Indonesian', 'Austronesian', 'ID'], ['Malay', 'Austronesian', 'MY BN'],
  ['Filipino', 'Austronesian', 'PH'], ['Malagasy', 'Austronesian', 'MG'],
  ['Polynesian', 'Austronesian', 'WS TO TV'], ['Melanesian', 'Austronesian', 'FJ SB VU'],
  ['Micronesian', 'Austronesian', 'FM MH PW KI NR'], ['Papuan', 'Papuan', 'PG'],
  ['Hausa', 'Niger-Congo', 'NG NE'], ['Akan', 'Niger-Congo', 'GH'], ['Wolof', 'Niger-Congo', 'SN GM'],
  ['Mande', 'Niger-Congo', 'ML'], ['Fula', 'Niger-Congo', 'GN'], ['Mossi', 'Niger-Congo', 'BF'],
  ['Gbe', 'Niger-Congo', 'TG BJ'], ['Sango', 'Niger-Congo', 'CF'], ['Lingala', 'Bantu', 'CD CG'],
  ['Swahili', 'Bantu', 'TZ KE KM'], ['Luganda', 'Bantu', 'UG'], ['Kinyarwanda', 'Bantu', 'RW BI'],
  ['Shona', 'Bantu', 'ZW'], ['Bemba', 'Bantu', 'ZM'], ['Chichewa', 'Bantu', 'MW'], ['Zulu', 'Bantu', 'ZA SZ'],
  ['Sotho-Tswana', 'Bantu', 'LS BW'], ['Oshiwambo', 'Bantu', 'NA'], ['Nilotic', 'Nilo-Saharan', 'SS'],
  ['Guarani', 'Amerindian', 'PY'],
];

// Regional pockets: [language, lat, lon, radius in degrees]
export const LANG_POCKETS = [
  ['French', 47, -72, 6], ['Inuktitut', 68, -95, 16], ['Inuktitut', 70, -45, 14], ['Catalan', 41.8, 1.5, 1.8],
  ['Basque', 43, -2.5, 0.9], ['French', 50.3, 4.6, 0.9], ['French', 46.6, 6.7, 0.8], ['Italian', 46.3, 9, 0.6],
  ['Tamil', 11, 78.5, 2.4], ['Telugu', 16.5, 79.5, 2.8], ['Kannada', 14.5, 76, 2.2], ['Malayalam', 10, 76.4, 1.2],
  ['Marathi', 19.5, 75.5, 3], ['Gujarati', 22.5, 71.5, 2.2], ['Bengali', 23.5, 88, 1.8], ['Punjabi', 30.8, 75.5, 1.4],
  ['Pashto', 34, 71.5, 2.2], ['Sindhi', 26, 68.5, 2.4], ['Baloch', 28, 64, 3.5], ['Cantonese', 23.2, 113, 2.8],
  ['Tibetan', 32, 88, 8], ['Uyghur', 40, 82, 7], ['Kurdish', 37, 43.5, 3.2], ['Berber', 31, -6.5, 2.2],
  ['Berber', 36, 4.5, 1.2], ['Yoruba', 7.8, 4.3, 2.2], ['Igbo', 5.8, 7.4, 1.6], ['Oromo', 8, 38.5, 3.5],
  ['Quechua', -14, -72, 5], ['Aymara', -17, -68.5, 1.8], ['Mayan', 15.3, -90.8, 1.5], ['Javanese', -7.4, 110.5, 3],
  ['Afrikaans', -32, 20, 3], ['Swahili', -4, 27.5, 5], ['Tatar', 55.5, 50, 3], ['Yakut', 65, 125, 12],
];
export const POCKET_LANGS = [
  ['Inuktitut', 'Eskimo-Aleut'], ['Catalan', 'Romance'], ['Basque', 'Caucasian'], ['Tamil', 'Dravidian'],
  ['Telugu', 'Dravidian'], ['Kannada', 'Dravidian'], ['Malayalam', 'Dravidian'], ['Marathi', 'Indo-Aryan'],
  ['Gujarati', 'Indo-Aryan'], ['Sindhi', 'Indo-Aryan'], ['Baloch', 'Iranian'], ['Cantonese', 'Sinitic'],
  ['Tibetan', 'Tibeto-Burman'], ['Uyghur', 'Turkic'], ['Kurdish', 'Iranian'], ['Berber', 'Berber'],
  ['Yoruba', 'Niger-Congo'], ['Igbo', 'Niger-Congo'], ['Oromo', 'Cushitic'], ['Quechua', 'Amerindian'],
  ['Aymara', 'Amerindian'], ['Mayan', 'Amerindian'], ['Javanese', 'Austronesian'], ['Afrikaans', 'Germanic'],
  ['Tatar', 'Turkic'], ['Yakut', 'Turkic'],
];

// [religion, colour, countries...]
export const MODERN_RELIGIONS = [
  ['Catholicism', [214, 48, 49], 'MX BR CO AR PE VE CL EC GT CU BO DO HN SV NI CR PA UY PY HT ES PT FR IT IE PL AT BE LU HR SI SK LT HU MT PH TL CD AO BI RW UG GQ GA CG CV ST SM VA MC AD LI SC'],
  ['Protestantism', [64, 115, 222], 'US GB CA AU NZ NO SE DK FI IS DE NL CH LV ZA NA BW ZW ZM MW KE GH LR PG FJ SB VU WS TO JM BS BB TT GY SR BZ AG DM GD KN LC VC CF FM MH PW KI NR TV'],
  ['Orthodoxy', [138, 76, 196], 'RU UA BY RS BG RO MD GR CY GE AM MK ME ET ER'],
  ['Sunni Islam', [36, 160, 72], 'SA EG TR PK BD ID MY BN AF JO SY LY TN DZ MA MR SN ML NE GM GN SL SO DJ SD TD KZ UZ TM KG TJ AE QA KW OM YE PS AL XK BA MV KM BF NG EH'],
  ['Shia Islam', [14, 110, 64], 'IR IQ AZ BH LB'],
  ['Hinduism', [247, 143, 30], 'IN NP MU'],
  ['Buddhism', [245, 200, 40], 'TH MM LK KH LA BT MN VN'],
  ['Folk & Taoist', [200, 160, 90], 'CN TW'],
  ['Shinto', [230, 90, 120], 'JP'],
  ['Judaism', [70, 150, 230], 'IL'],
  ['Traditional faiths', [150, 100, 60], 'TG BJ CI CM GW LS SZ SS MZ MG TZ'],
  ['Secular', [170, 175, 185], 'CZ EE KP KR SG'],
];
// [religion, lat, lon, radius in degrees]
export const RELIG_POCKETS = [
  ['Sunni Islam', 11, 8, 4], ['Protestantism', 6.5, 7, 2.2], ['Sunni Islam', 38, 80, 8], ['Buddhism', 31, 89, 8],
  ['Shia Islam', 32, 45.5, 2.8], ['Sikhism', 31, 75.3, 1.3], ['Sunni Islam', 34, 74.5, 1], ['Catholicism', 51, 10, 2.5],
  ['Sunni Islam', 7, 124.5, 1.8], ['Shia Islam', 33.8, 35.7, 0.6], ['Sunni Islam', 43, 45.7, 1.5],
  ['Sunni Islam', 55.5, 51, 2.5], ['Buddhism', 47, 104, 6],
];
export const POCKET_RELIGIONS = [['Sikhism', [255, 120, 0]]];

// ---- 4000 BCE --------------------------------------------------------------------
// [language, family, lat, lon] -- every land cell takes the nearest seed (with noise).
export const ANCIENT_LANGS = [
  ['Sumerian', 'Iranian', 31, 46], ['Proto-Semitic', 'Semitic', 31, 38], ['Egyptian', 'Semitic', 25, 32],
  ['Berber', 'Berber', 29, 3], ['Cushitic', 'Cushitic', 9, 40], ['Nilo-Saharan', 'Nilo-Saharan', 14, 25],
  ['Proto-Bantu', 'Bantu', 4, 14], ['Mande', 'Niger-Congo', 11, -6], ['Khoisan', 'Bantu', -24, 22],
  ['Proto-Indo-European', 'Romance', 48, 40], ['Old European', 'Hellenic', 44, 20], ['Vasconic', 'Caucasian', 44, -2],
  ['Proto-Celtic', 'Germanic', 53, -4], ['Proto-Uralic', 'Uralic', 60, 60], ['Kartvelian', 'Caucasian', 42, 44],
  ['Elamite', 'Iranian', 32, 52], ['Harappan', 'Dravidian', 27, 69], ['Dravidian', 'Dravidian', 14, 78],
  ['Munda', 'Austroasiatic', 23, 86], ['Proto-Sinitic', 'Sinitic', 35, 110], ['Hmong-Mien', 'Tai', 26, 108],
  ['Austroasiatic', 'Austroasiatic', 15, 103], ['Austronesian', 'Austronesian', 0, 115], ['Turkic', 'Turkic', 47, 95],
  ['Tungusic', 'Mongolic', 52, 125], ['Koreanic', 'Koreanic', 39, 127], ['Jomon', 'Japonic', 36, 138],
  ['Yeniseian', 'Uralic', 64, 92], ['Chukotkan', 'Eskimo-Aleut', 66, 170], ['Papuan', 'Papuan', -5, 142],
  ['Pama-Nyungan', 'Papuan', -25, 134], ['Eskimo-Aleut', 'Eskimo-Aleut', 67, -110], ['Na-Dene', 'Amerindian', 58, -125],
  ['Algic', 'Amerindian', 45, -85], ['Siouan', 'Amerindian', 40, -100], ['Uto-Aztecan', 'Amerindian', 30, -108],
  ['Mayan', 'Amerindian', 16, -90], ['Otomanguean', 'Amerindian', 19, -98], ['Chibchan', 'Amerindian', 7, -76],
  ['Arawakan', 'Amerindian', 0, -65], ['Tupian', 'Amerindian', -12, -50], ['Quechuan', 'Amerindian', -13, -74],
  ['Mapuche', 'Amerindian', -38, -70], ['Malagasy', 'Austronesian', -19, 46],
];
const STYLE_OF = {
  Sumerian: 'sumer', Egyptian: 'egypt', 'Proto-Semitic': 'semitic', Berber: 'berber', Cushitic: 'nilotic',
  'Nilo-Saharan': 'nilotic', 'Proto-Bantu': 'bantu', Mande: 'bantu', Khoisan: 'bantu', 'Proto-Indo-European': 'latin',
  'Old European': 'greek', Vasconic: 'iberian', 'Proto-Celtic': 'celtic', 'Proto-Uralic': 'uralic', Kartvelian: 'persian',
  Elamite: 'persian', Harappan: 'indic', Dravidian: 'dravid', Munda: 'indic', 'Proto-Sinitic': 'sinitic',
  'Hmong-Mien': 'sinitic', Austroasiatic: 'sinitic', Austronesian: 'polynesian', Turkic: 'turkic', Tungusic: 'turkic',
  Koreanic: 'korean', Jomon: 'japonic', Yeniseian: 'uralic', Chukotkan: 'inuit', Papuan: 'papuan',
  'Pama-Nyungan': 'aboriginal', 'Eskimo-Aleut': 'inuit', 'Na-Dene': 'algonquian', Algic: 'algonquian',
  Siouan: 'algonquian', 'Uto-Aztecan': 'nahua', Mayan: 'mayan', Otomanguean: 'nahua', Chibchan: 'mayan',
  Arawakan: 'tupi', Tupian: 'tupi', Quechuan: 'quechua', Mapuche: 'quechua', Malagasy: 'polynesian',
};
export const ancientStyle = (name) => STYLE_OF[name] || 'latin';

// [religion, colour, lat, lon]
export const ANCIENT_RELIGIONS = [
  ['Mesopotamian Pantheon', [196, 150, 60], 32, 44], ['Cult of Ra', [235, 190, 40], 25, 32],
  ['Sky Father', [90, 130, 210], 50, 30], ['Earth Mother', [120, 170, 90], 47, 5],
  ['Spirits of the Land', [150, 100, 60], 0, 20], ['Ancestor Veneration', [200, 80, 70], 33, 112],
  ['Tengri', [80, 170, 200], 48, 100], ['Fire Rites', [240, 120, 40], 27, 72],
  ['The Dreaming', [190, 110, 70], -25, 134], ['Great Spirit', [170, 120, 200], 45, -95],
  ['Feathered Serpent', [40, 170, 130], 17, -94], ['Inti Sun Cult', [250, 170, 30], -14, -72],
  ['Sea Spirits', [60, 180, 210], 0, 125], ['Sky Lights', [150, 200, 220], 66, -60],
];

// The first civilisations: [name, lat, lon, gov, colour]
export const CRADLES = [
  ['Sumer', 31.3, 45.9, 'citystate', [196, 60, 50]],
  ['Egypt', 26.2, 32.6, 'kingdom', [226, 182, 50]],
  ['Elam', 32.2, 48.3, 'kingdom', [70, 140, 120]],
  ['Harappa', 29.5, 71.5, 'chiefdom', [200, 110, 40]],
  ['Xia', 34.7, 112.5, 'chiefdom', [220, 60, 60]],
  ['Caral', -10.9, -77.5, 'chiefdom', [150, 90, 170]],
];

// Recognisable names that appear when a realm sits on a historic heartland
// (only with the "Historical names" law). [year, name, lat, lon, gov, adjective?]
export const HISTORICAL = [
  [-2300, 'Akkad', 33.1, 44.1, 'empire', 'Akkadian'], [-2000, 'Minoa', 35.3, 25.1, 'kingdom'], [-1800, 'Babylon', 32.5, 44.4, 'kingdom'],
  [-1600, 'Shang', 36.1, 114.3, 'kingdom'], [-1600, 'Hatti', 40.0, 34.6, 'kingdom'], [-1500, 'Mycenae', 37.7, 22.8, 'kingdom'],
  [-1200, 'Olmec', 18.1, -94.4, 'chiefdom'], [-1046, 'Zhou', 34.3, 108.9, 'kingdom'], [-900, 'Assyria', 36.4, 43.2, 'empire', 'Assyrian'],
  [-800, 'Carthage', 36.85, 10.3, 'republic'], [-753, 'Rome', 41.9, 12.5, 'kingdom'], [-700, 'Kush', 18.5, 31.8, 'kingdom'],
  [-600, 'Athens', 38.0, 23.7, 'citystate'], [-550, 'Persia', 29.9, 52.9, 'empire', 'Persian'], [-509, 'Rome', 41.9, 12.5, 'republic'],
  [-400, 'Maya', 17.2, -89.6, 'kingdom'], [-330, 'Macedon', 40.8, 22.5, 'empire', 'Macedonian'], [-320, 'Maurya', 25.6, 85.1, 'empire', 'Maurya'],
  [-221, 'Qin', 34.3, 108.9, 'empire', 'Qin'], [-202, 'Han', 34.3, 108.9, 'empire', 'Han'], [-27, 'Rome', 41.9, 12.5, 'empire', 'Roman'],
  [100, 'Aksum', 14.1, 38.7, 'kingdom'], [100, 'Teotihuacan', 19.7, -98.8, 'citystate'], [320, 'Gupta', 25.6, 85.1, 'empire', 'Gupta'],
  [330, 'Byzantium', 41.0, 28.9, 'empire', 'Byzantine'], [618, 'Tang', 34.3, 108.9, 'empire', 'Tang'], [632, 'The Caliphate', 21.4, 39.8, 'country', 'Arab'],
  [750, 'Ghana', 15.0, -7.5, 'empire', 'Ghana'], [800, 'Francia', 49.0, 3.0, 'empire', 'Frankish'], [862, 'Rus', 58.5, 31.3, 'kingdom'],
  [960, 'Song', 34.8, 114.3, 'empire', 'Song'], [1066, 'England', 51.5, -0.1, 'kingdom'], [1206, 'Mongolia', 47.9, 106.9, 'empire', 'Mongol'],
  [1230, 'Mali', 12.6, -8.0, 'empire', 'Mali'], [1299, 'Ottomania', 40.2, 29.0, 'empire', 'Ottoman'], [1368, 'Ming', 32.1, 118.8, 'empire', 'Ming'],
  [1428, 'Aztlan', 19.4, -99.1, 'empire', 'Aztec'], [1438, 'Tawantinsuyu', -13.5, -72.0, 'empire', 'Inca'], [1479, 'Spain', 40.4, -3.7, 'kingdom'],
  [1500, 'Portugal', 38.7, -9.1, 'kingdom'], [1526, 'Hindustan', 28.6, 77.2, 'empire', 'Mughal'], [1547, 'Russia', 55.75, 37.6, 'empire', 'Russian'],
  [1600, 'Japan', 35.7, 139.7, 'kingdom'], [1644, 'Qing', 39.9, 116.4, 'empire', 'Qing'], [1707, 'Britain', 51.5, -0.1, 'kingdom'],
  [1776, 'America', 38.9, -77.0, 'republic'], [1789, 'France', 48.85, 2.35, 'republic'], [1871, 'Germany', 52.5, 13.4, 'empire', 'German'],
  [1922, 'Soviet Union', 55.75, 37.6, 'country', 'Soviet'], [1949, 'China', 39.9, 116.4, 'republic'], [1947, 'India', 28.6, 77.2, 'republic'],
];
