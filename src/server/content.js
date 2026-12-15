// Question bank + misconception catalogue. Every wrong option is mapped to the
// misconception it reveals, so the diagnosis is the question author's, not a model's guess.
// All text is bilingual: { en, bn }.

export const TOPICS = {
  fractions: { en: 'Fractions', bn: 'ভগ্নাংশ' },
  algebra: { en: 'Algebra identities', bn: 'বীজগাণিতিক অভেদ' },
  integers: { en: 'Signed numbers', bn: 'ধনাত্মক ও ঋণাত্মক সংখ্যা' },
};

export const MISCONCEPTIONS = {
  'frac-add-denominators': {
    topic: 'fractions',
    name: { en: 'Adds the denominators when adding fractions', bn: 'ভগ্নাংশ যোগে হরের সঙ্গে হর যোগ করে' },
    hint: {
      en: 'Pieces must be the same size before you count them. Make the denominators equal first; the denominator then stays as it is.',
      bn: 'টুকরোগুলো সমান মাপের না হলে গোনা যায় না। আগে হর সমান করো; তারপর শুধু লব যোগ হবে, হর বদলাবে না।',
    },
    classFix: {
      en: 'Fold-a-paper demo: show 1/3 + 1/4 on two strips, then re-cut both into twelfths.',
      bn: 'কাগজ ভাঁজ করে দেখাও: 1/3 ও 1/4 দুটি ফালিতে এঁকে দুটিকেই বারো ভাগে কাটো।',
    },
  },
  'frac-bigger-denominator': {
    topic: 'fractions',
    name: { en: 'Thinks a bigger denominator means a bigger fraction', bn: 'হর বড় হলে ভগ্নাংশও বড় মনে করে' },
    hint: {
      en: 'The denominator says how many equal pieces the whole is cut into. More pieces means each piece is smaller.',
      bn: 'হর বলে সমগ্রকে কতগুলো সমান ভাগে কাটা হয়েছে। ভাগ যত বেশি, প্রতিটি টুকরো তত ছোট।',
    },
    classFix: {
      en: 'Pizza cut into 3 vs 5 slices: which slice would you rather have?',
      bn: 'একটি পিঠে ৩ ভাগ বনাম ৫ ভাগ করলে কোন টুকরোটা বড়?',
    },
  },
  'sq-no-cross-term': {
    topic: 'algebra',
    name: { en: 'Forgets the middle term: (a+b)² written as a²+b²', bn: '(a+b)² এ মাঝের পদ 2ab ভুলে যায়' },
    hint: {
      en: '(a+b)² means (a+b)(a+b). Multiply every term by every term: you get a², then ab twice, then b².',
      bn: '(a+b)² মানে (a+b)(a+b)। প্রতিটি পদকে প্রতিটি পদ দিয়ে গুণ করো: a², দুবার ab, তারপর b²।',
    },
    classFix: {
      en: 'Draw an (a+b) by (a+b) square and label all four regions.',
      bn: '(a+b) বাহুর বর্গ এঁকে চারটি অংশের ক্ষেত্রফল আলাদা করে দেখাও।',
    },
  },
  'neg-times-neg': {
    topic: 'integers',
    name: { en: 'Thinks negative × negative is negative', bn: 'ঋণাত্মক × ঋণাত্মক = ঋণাত্মক মনে করে' },
    hint: {
      en: 'Two negatives cancel: reversing a direction twice faces you the original way. So the product is positive.',
      bn: 'দুটি ঋণ-চিহ্ন একে অপরকে কেটে দেয়: দুবার দিক উল্টালে আগের দিকেই ফেরা যায়। তাই গুণফল ধনাত্মক।',
    },
    classFix: {
      en: 'Number-line walk: facing left twice returns you to facing right.',
      bn: 'সংখ্যারেখায় হাঁটো: দুবার উল্টো ঘুরলে আবার আগের দিকে মুখ হয়।',
    },
  },
};

// opts: [text, 'ok' | misconceptionId | 'slip']
const q = (id, topic, en, bn, opts) => ({
  id,
  topic,
  text: { en, bn },
  options: opts.map(([text, tag], i) => ({
    id: 'abcd'[i],
    text,
    correct: tag === 'ok',
    misconception: tag === 'ok' || tag === 'slip' ? null : tag,
  })),
});

export const QUESTIONS = [
  q('f-add-1', 'fractions', 'What is 1/3 + 1/4?', '1/3 + 1/4 = কত?', [['2/7', 'frac-add-denominators'], ['7/12', 'ok'], ['2/12', 'slip'], ['1/7', 'slip']]),
  q('f-add-2', 'fractions', 'What is 1/2 + 1/5?', '1/2 + 1/5 = কত?', [['7/10', 'ok'], ['2/7', 'frac-add-denominators'], ['2/10', 'slip'], ['1/10', 'slip']]),
  q('f-add-3', 'fractions', 'What is 2/3 + 1/6?', '2/3 + 1/6 = কত?', [['3/9', 'frac-add-denominators'], ['3/6', 'slip'], ['5/6', 'ok'], ['2/18', 'slip']]),

  q('f-big-1', 'fractions', 'Which is larger: 1/3 or 1/5?', 'কোনটি বড়: 1/3 না 1/5?', [['1/5', 'frac-bigger-denominator'], ['1/3', 'ok'], ['They are equal', 'slip'], ['Cannot tell', 'slip']]),
  q('f-big-2', 'fractions', 'Which is larger: 1/8 or 1/6?', 'কোনটি বড়: 1/8 না 1/6?', [['1/6', 'ok'], ['1/8', 'frac-bigger-denominator'], ['They are equal', 'slip'], ['Cannot tell', 'slip']]),
  q('f-big-3', 'fractions', 'Which is the smallest: 1/2, 1/4 or 1/10?', 'কোনটি সবচেয়ে ছোট: 1/2, 1/4 না 1/10?', [['1/2', 'frac-bigger-denominator'], ['1/4', 'slip'], ['1/10', 'ok'], ['All equal', 'slip']]),

  q('a-sq-1', 'algebra', 'Expand (x + 3)²', '(x + 3)² এর বিস্তার করো', [['x² + 9', 'sq-no-cross-term'], ['x² + 6x + 9', 'ok'], ['x² + 3x + 9', 'slip'], ['2x + 6', 'slip']]),
  q('a-sq-2', 'algebra', 'Expand (a + 5)²', '(a + 5)² এর বিস্তার করো', [['a² + 10a + 25', 'ok'], ['a² + 25', 'sq-no-cross-term'], ['a² + 5a + 25', 'slip'], ['2a + 10', 'slip']]),
  q('a-sq-3', 'algebra', 'Expand (2 + y)²', '(2 + y)² এর বিস্তার করো', [['4 + y²', 'sq-no-cross-term'], ['4 + 2y + y²', 'slip'], ['4 + 4y + y²', 'ok'], ['2 + y²', 'slip']]),

  q('i-neg-1', 'integers', 'What is (−3) × (−4)?', '(−3) × (−4) = কত?', [['−12', 'neg-times-neg'], ['12', 'ok'], ['−7', 'slip'], ['7', 'slip']]),
  q('i-neg-2', 'integers', 'What is (−5) × (−2)?', '(−5) × (−2) = কত?', [['10', 'ok'], ['−10', 'neg-times-neg'], ['−7', 'slip'], ['7', 'slip']]),
  q('i-neg-3', 'integers', 'What is (−6) × (−6)?', '(−6) × (−6) = কত?', [['−36', 'neg-times-neg'], ['−12', 'slip'], ['12', 'slip'], ['36', 'ok']]),
];

export const questionById = (id) => QUESTIONS.find((x) => x.id === id);
export const questionsFor = (misconceptionId) =>
  QUESTIONS.filter((x) => x.options.some((o) => o.misconception === misconceptionId));
