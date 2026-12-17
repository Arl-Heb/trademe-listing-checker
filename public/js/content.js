// the plain-English layer on top of the pattern rules. the server says *what*
// was detected (rule id, severity, evidence), this file says what that means
// for a buyer, what it doesn't mean, and what to do next. kept separate from
// rendering so the wording can be edited without touching any DOM code.

export const FINDINGS = {
  'hedge-language': {
    name: 'Disclaimer wording',
    why:
      'A single word like “generic”, “replica” or “compatible with” can technically disclose that an item isn’t the branded product, while the photos and the rest of the listing suggest it is. If you complain later, the seller may point to that word.',
    means: 'The listing contains wording that distances the item from a brand, or says it is a copy or alternative.',
    notMeans:
      'It doesn’t prove the listing is misleading. Honest sellers use “compatible with” for genuine accessories, such as a charger made for a particular phone.',
    next: 'Compare the photos with the exact wording of the title. If they disagree, assume you would receive the unbranded version.',
    checklist: [
      'Compare the photos against the exact wording of the title',
      'Confirm whether the item is the branded product or an alternative',
    ],
    questions: [
      'Is this the original branded product, or an unbranded or compatible version?',
      'Are the photos of the actual item I would receive?',
    ],
  },
  'vague-sourcing': {
    name: 'Unclear sourcing',
    why:
      'Phrases like “overseas warehouse” or “direct import” describe how an item travels without saying what it is or what condition it’s in. On their own they’re common, but with nothing else to go on you don’t know what you’re buying or when it will arrive.',
    means: 'The listing describes where the item comes from in general terms.',
    notMeans:
      'Importing isn’t a problem in itself. Many legitimate sellers ship from overseas. It’s the lack of detail around it that’s worth checking.',
    next: 'Ask where the item is now, where it ships from and how long delivery takes, before you commit.',
    checklist: ['Confirm where the item ships from and the expected delivery time'],
    questions: ['Where is the item right now, and where will it ship from?', 'How long will delivery take to reach me?'],
  },
  'seller-feedback': {
    name: 'Limited seller track record',
    why:
      'A new account, or very few reviews on an expensive item, means there is little history to judge the seller by. That matters more as the price goes up.',
    means: 'Based on the seller details you entered, there isn’t much past trading to go on.',
    notMeans:
      'Every seller starts somewhere. A new seller can be completely genuine. There is simply less evidence either way.',
    next: 'Read the feedback comments the seller does have, and pay using a method that offers buyer protection.',
    checklist: ['Read the seller’s existing feedback comments', 'Use a payment method that offers buyer protection'],
    questions: ['Can you share extra photos of the item, including any serial number or label?'],
  },
  'templated-description': {
    name: 'Templated description',
    why:
      'Leftover placeholders, odd gaps where words were removed, or a description made entirely of stock phrases suggest the text wasn’t written for this specific item. That makes it harder to know exactly what you’re getting.',
    means: 'The description contains template leftovers or generic marketing phrases without specific detail.',
    notMeans:
      'Some sellers reuse descriptions across genuine listings. It tells you the description is thin, not that the item is fake.',
    next: 'Ask the seller for the specific details the description leaves out, such as brand, model number and size.',
    checklist: ['Confirm the exact brand, model number and size with the seller'],
    questions: ['Can you confirm the exact brand and model number?', 'Can you send a photo of the product label?'],
  },
};

// used if the server ever returns a rule this file doesn't know about yet, so a
// new rule still renders sensibly instead of breaking the report
export function findingContent(id) {
  return (
    FINDINGS[id] || {
      name: String(id || 'Pattern check')
        .replace(/-/g, ' ')
        .replace(/^\w/, (letter) => letter.toUpperCase()),
      why: 'This pattern is sometimes associated with misleading listings.',
      means: 'The listing matched this pattern check.',
      notMeans: 'A single pattern is not proof of anything on its own.',
      next: 'Ask the seller to clarify the details this finding relates to.',
      checklist: [],
      questions: [],
    }
  );
}

export const FIELD_LABELS = {
  title: 'Title',
  description: 'Description',
  price: 'Price',
  category: 'Category',
  sellerFeedback: 'Seller information',
  percentPositive: 'Positive feedback',
  reviewCount: 'Seller reviews',
  memberSince: 'Membership',
};

export const RISK_COPY = {
  high: {
    label: 'High risk',
    title: 'Strong warning signs in this listing',
    summary:
      'The listing contains wording or details closely associated with misleading or risky listings. That isn’t proof of wrongdoing, but get clear answers from the seller before you bid or buy.',
  },
  medium: {
    label: 'Medium risk',
    title: 'Some details are worth checking first',
    summary:
      'The checker found warning signs that can have innocent explanations. Look at the evidence below and ask the seller about anything that isn’t clear.',
  },
  low: {
    label: 'Low risk',
    title: 'No warning signs found in what you entered',
    summary:
      'None of the patterns the checker looks for appeared in the details provided. That is not a verification: the checker can’t see the photos, inspect the item or confirm who the seller is.',
  },
};

export const OPINION_LEVEL_COPY = {
  none: 'No concerns noted',
  low: 'Low concern',
  medium: 'Medium concern',
  high: 'High concern',
};

export const OPINION_STATUS_COPY = {
  used: {
    state: 'Completed',
    body: 'An AI model read the same listing text and noted the following.',
  },
  skipped: {
    state: 'Not requested',
    body:
      'The pattern checks already found a high-severity warning sign, so no second opinion was needed. This result is based on the pattern checks.',
  },
  'not-configured': {
    state: 'Not available',
    body:
      'The AI second opinion isn’t set up on this server, so this result is based on the pattern checks only. The listing did not pass an extra check. It simply wasn’t run.',
  },
  failed: {
    state: 'Couldn’t be completed',
    body:
      'The AI service didn’t respond in time or returned something unusable. This result is based on the pattern checks only. That isn’t a sign the listing is fine.',
  },
};

// shown only when nothing was flagged, labelled as general good practice so it
// doesn't read as a response to evidence that isn't there
export const GENERAL_CHECKS = [
  'Read the full description, including any small print',
  'Look at the photos for labels, serial numbers or signs they’re stock images',
  'Check the seller’s feedback and how long they’ve been a member',
  'Compare the price with similar listings',
];

export const MISSING_CHECKS = {
  price: 'Compare the price with similar listings',
  sellerFeedback: 'Look up the seller’s feedback and membership date on their profile',
  description: 'Read the full description on the listing, it wasn’t included in this check',
};

export const TOTAL_RULES = Object.keys(FINDINGS).length;
