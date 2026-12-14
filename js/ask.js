/* Socratic questions, written from the person's own words.
   Nothing here talks to a server or an AI model. It reads the page on the device, looks for patterns
   such as absolutes, mind reading, self-judgment and predictions, and quotes the person's own phrase
   back inside a question. Called from views.js when a second look is being written. */

const snip = (s, n = 90) => {
  const t = s.replace(/\s+/g, ' ').trim().replace(/[.!?,;:]+$/, '');
  return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : t;
};

const sentences = (text) => (text.match(/[^.!?\n]+[.!?]*/g) || []).map((s) => s.trim()).filter((s) => s.length > 3);

/* Each rule: a pattern to find, and a function that builds a question from the sentence and the match. */
const RULES = [
  {
    id: 'absolute',
    re: /\b(always|never|everyone|everybody|nobody|no one|nothing|everything|forever|completely|totally|all the time)\b/i,
    q: (s, m) => `You wrote "${snip(s)}". Is it really "${m[1].toLowerCase()}"? Can you remember one time it wasn't true?`,
  },
  {
    id: 'catastrophe',
    re: /\b(ruined|ruin|disaster|terrible|the worst|screwed|doomed|hopeless|can't keep doing|can't do this|it's over|never recover)\b/i,
    q: (s, m) => `"${m[1]}" is a strong word. If you described what actually happened in the calmest way you could, what would you say?`,
  },
  {
    id: 'mindread',
    re: /\b(thinks? (i|that i|i'm)|must have|hates? me|mad at me|upset with me|judg(?:ing|ed) me|lost (?:all )?(?:trust|respect)|noticed)\b/i,
    q: (s) => `In "${snip(s)}" you're sure what someone else is thinking. What did they actually say or do, and what else could explain it?`,
  },
  {
    id: 'selfjudge',
    re: /\bi(?:'m| am)(?: so| such an?| a| an| just| not| really)* ?(stupid|idiot|failure|loser|useless|worthless|a mess|dumb|pathetic|good enough|ready|enough)\b|\bmy fault\b|\bi deserve\b/i,
    q: (s) => `If a close friend had written "${snip(s)}" about themselves, what would you say to them?`,
  },
  {
    id: 'should',
    re: /\b(should(?:n't| not)?|supposed to|ought to|have to|must)\b/i,
    q: (s, m) => `You used the word "${m[1].toLowerCase()}". Whose rule is that? Would you still choose it if nobody were watching?`,
  },
  {
    id: 'regret',
    re: /\b(regret|i'm sorry|said things|shouldn't have|took it too far)\b/i,
    q: () => 'If you could take back one sentence, which would it be? What did it cost, and what part of it can still be repaired?',
  },
  {
    id: 'predict',
    re: /\b(what if|never going to|won't be able|won't ever|afraid|scared|anxious|nervous|dread)\b/i,
    q: (s) => `"${snip(s)}" is a prediction. How sure were you then, from 0 to 100? How sure are you now?`,
  },
  {
    id: 'proud',
    re: /\b(proud|grateful|happy|excited|finally|relieved|glad|enjoyed)\b/i,
    q: (s, m) => `You felt "${m[1].toLowerCase()}". What made that possible, and how could you make room for more of it?`,
  },
  {
    id: 'person',
    re: /\bmy (mom|mother|dad|father|manager|boss|friend|partner|sister|brother|roommate|teacher|professor|girlfriend|boyfriend|wife|husband)\b/i,
    q: (s, m) => `How would your ${m[1].toLowerCase()} describe this same day? Where would their story and yours overlap?`,
  },
  {
    id: 'flat',
    re: /\b(flat|numb|empty|stuck|lost|nothing matters|don't care)\b/i,
    q: (s, m) => `You wrote "${m[1].toLowerCase()}". If that feeling could speak, what would it say it needs?`,
  },
];

/* Questions that fit almost any page. They are the fallback so there is always something to think about. */
const GENERAL = [
  'What in this page is a fact, and what is an interpretation?',
  'What is the strongest argument against what you wrote?',
  'What did you need that day that you did not get?',
  'What are you most sure about here, and how do you know?',
  'If this had gone the other way, what would the page say?',
  'What would you want to tell the person who wrote this?',
];

const DAY = 864e5;

/* Returns a list of questions, most specific first. `nowText` is whatever is typed in the second look so far. */
export function questions(entry, nowText = '') {
  const out = [];
  const used = new Set();
  const days = Math.max(0, Math.round((Date.now() - entry.createdAt) / DAY));

  // Anything already resolved about the worry is the sharpest material there is.
  if (entry.worry) {
    const w = entry.worry;
    if (w.status === 'open') {
      out.push(`You were worried that ${snip(w.text, 80)}. What do you think happened, and how close is it to the picture you had in your head?`);
    } else {
      const res = { didnt: "didn't happen", partly: 'partly happened', happened: 'happened' }[w.status];
      out.push(`You worried that ${snip(w.text, 80)}, and it ${res}. What does that tell you about how your mind pictures things when you're upset?`);
    }
  }

  const scan = (text, label) => {
    for (const s of sentences(text)) {
      for (const r of RULES) {
        if (used.has(r.id)) continue;
        const m = s.match(r.re);
        if (m) {
          used.add(r.id);
          const q = r.q(s, m);
          out.push(label ? `In your second look you wrote "${snip(s)}". ${q.replace(/^You wrote "[^"]*"\. /, '')}` : q);
        }
      }
    }
  };
  scan(entry.body, false);
  if (nowText && nowText.trim().length > 20) {
    used.clear();
    scan(nowText, true);
  }

  if (entry.layers && entry.layers.length) {
    const last = entry.layers[entry.layers.length - 1];
    out.push(`Your last second look said "${snip(last.text, 70)}". What has changed since then?`);
  }
  if (entry.mood && entry.mood <= 2) out.push('You marked this page as heavy. Where in your body did you feel it, and what did it ask of you?');
  if (days >= 1) out.push(`It has been ${days === 1 ? 'a day' : `${days} days`}. What do you know now that you didn't know when you wrote this?`);

  const rest = GENERAL.slice();
  while (out.length < 5 && rest.length) out.push(rest.splice(Math.floor(((entry.createdAt / 1000) % 7) % rest.length), 1)[0]);
  return out;
}
