// builds the assessment report from an /api/check response.
//
// security: everything in a result can contain text that came from a listing
// (rule messages quote it, evidence is it, AI notes may repeat it), and listings
// can be imported from a page someone else wrote. so this file never uses
// innerHTML, insertAdjacentHTML or similar. every string reaches the page
// through textContent or a text node.
import {
  FIELD_LABELS,
  GENERAL_CHECKS,
  MISSING_CHECKS,
  OPINION_LEVEL_COPY,
  OPINION_STATUS_COPY,
  RISK_COPY,
  TOTAL_RULES,
  findingContent,
} from './content.js';
import { icon } from './icons.js';

const RISK_LEVELS = new Set(['high', 'medium', 'low']);
const SEVERITY_LABEL = { high: 'High', medium: 'Medium' };

// tiny element helper. children can be strings (become text nodes), nodes, or
// falsy (skipped). attributes are set with setAttribute, never as HTML
export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') node.className = value;
    else node.setAttribute(key, value === true ? '' : String(value));
  }
  for (const child of [].concat(children)) {
    if (child === undefined || child === null || child === false) continue;
    node.append(typeof child === 'string' || typeof child === 'number' ? String(child) : child);
  }
  return node;
}

function sentenceCase(text) {
  const value = String(text || '').trim();
  return value ? value[0].toUpperCase() + value.slice(1) + (/[.!?]$/.test(value) ? '' : '.') : '';
}

// anything in triggered that isn't an object is dropped rather than allowed to
// break the whole report
function findingsOf(result) {
  return Array.isArray(result.triggered) ? result.triggered.filter((item) => item && typeof item === 'object') : [];
}

function asString(value) {
  return typeof value === 'string' ? value : '';
}

// shows the listing's own words with the triggering phrase highlighted. the
// split happens on plain strings and each piece becomes a text node
function evidenceText(item) {
  const match = asString(item.match);
  const context = asString(item.context);
  const wrapper = el('span', { class: 'evidence__text' });

  if (context && match && context.includes(match)) {
    const index = context.indexOf(match);
    wrapper.append(
      '“',
      context.slice(0, index),
      el('mark', {}, match),
      context.slice(index + match.length),
      '”',
    );
  } else if (match) {
    wrapper.append(el('mark', {}, match));
  }
  return wrapper;
}

function renderEvidence(evidence) {
  const items = Array.isArray(evidence) ? evidence.filter((item) => item && typeof item === 'object') : [];
  if (items.length === 0) return null;

  return el(
    'ul',
    { class: 'evidence' },
    items.map((item) =>
      el('li', {}, [
        el('span', { class: 'evidence__field' }, FIELD_LABELS[item.field] || 'Listing'),
        evidenceText(item),
      ]),
    ),
  );
}

function renderFinding(finding, index) {
  const severity = finding.severity === 'high' ? 'high' : 'medium';
  const content = findingContent(finding.id);
  const headingId = `finding-${index}`;
  const evidence = renderEvidence(finding.evidence);

  return el('li', { class: `finding finding--${severity}`, 'aria-labelledby': headingId }, [
    el('div', { class: 'finding__head' }, [
      el('span', { class: 'severity' }, [
        el('span', { class: 'visually-hidden' }, 'Severity: '),
        SEVERITY_LABEL[severity],
      ]),
      el('h4', { class: 'finding__name', id: headingId }, content.name),
    ]),
    el('p', { class: 'finding__explanation' }, sentenceCase(finding.message)),
    evidence && el('p', { class: 'finding__label' }, 'Observed in the listing'),
    evidence,
    el('p', { class: 'finding__label' }, 'Why it can matter'),
    el('p', { class: 'finding__why' }, content.why),
    el('details', { class: 'disclosure' }, [
      el('summary', {}, [icon('chevron'), 'What this does and doesn’t mean']),
      el('div', { class: 'disclosure__body' }, [
        el('div', {}, [el('h5', {}, 'What it means'), el('p', {}, content.means)]),
        el('div', {}, [el('h5', {}, 'What it doesn’t mean'), el('p', {}, content.notMeans)]),
      ]),
    ]),
    el('p', { class: 'finding__next' }, [
      icon('arrow'),
      el('span', {}, [el('strong', {}, 'Next step: '), content.next]),
    ]),
  ]);
}

function opinionStatus(result) {
  const status = asString(result.secondOpinionStatus);
  if (OPINION_STATUS_COPY[status]) return status;
  // older servers only sent secondOpinion, infer what we safely can
  return result.secondOpinion ? 'used' : 'failed';
}

function renderOpinion(result) {
  const status = opinionStatus(result);
  const copy = OPINION_STATUS_COPY[status];
  const opinion = status === 'used' && result.secondOpinion ? result.secondOpinion : null;
  const levelText = opinion ? OPINION_LEVEL_COPY[opinion.concernLevel] || 'Concern level not given' : null;

  return el('section', { class: 'report__section', 'aria-labelledby': 'opinion-heading' }, [
    el('div', { class: 'report__section-head' }, [
      el('h3', { id: 'opinion-heading' }, 'AI second opinion'),
      el('span', { class: 'tag tag--experimental' }, 'Supplementary'),
    ]),
    el('div', { class: 'opinion', 'data-status': status }, [
      el('div', { class: 'opinion__head' }, [
        el('span', { class: 'opinion__icon' }, icon('opinion')),
        el('span', { class: 'opinion__state' }, copy.state),
        levelText && el('span', { class: 'muted' }, '·'),
        levelText && el('span', { class: 'opinion__level' }, levelText),
      ]),
      el('p', { class: 'opinion__body' }, copy.body),
      opinion && asString(opinion.notes) && el('p', { class: 'opinion__notes' }, asString(opinion.notes)),
      el(
        'p',
        { class: 'opinion__fineprint' },
        'The second opinion is an interpretation of the listing text by a language model. It can be wrong, and it doesn’t verify the seller, the product or the photos.',
      ),
    ]),
  ]);
}

function renderCoverage(missingFields) {
  const missing = (Array.isArray(missingFields) ? missingFields : []).filter((field) => FIELD_LABELS[field]);
  if (missing.length === 0) return null;

  const names = missing.map((field) => FIELD_LABELS[field].toLowerCase());
  return el('div', { class: 'coverage', role: 'note' }, [
    icon('info'),
    el('p', {}, [
      el('strong', {}, 'Not included in this check: '),
      `${names.join(', ')}. `,
      'Missing details aren’t treated as warning signs, but they limit what the checker can see.',
    ]),
  ]);
}

export function buildChecklist(result) {
  const triggered = findingsOf(result);
  // nothing flagged: general good practice only, which already covers price,
  // photos and seller history, so no evidence-specific items are mixed in
  if (triggered.length === 0) return [...GENERAL_CHECKS];

  const items = [];

  for (const finding of triggered) {
    const content = findingContent(finding.id);
    items.push(...content.checklist);
    if (finding.id === 'vague-sourcing' && Array.isArray(finding.missing) && finding.missing.includes('condition')) {
      items.push('Confirm whether the item is new, used or refurbished');
    }
  }

  const opinion = result.secondOpinion;
  if (opinion && (opinion.concernLevel === 'medium' || opinion.concernLevel === 'high')) {
    items.push('Check each point in the AI notes against the listing yourself');
  }

  const missing = Array.isArray(result.missingFields) ? result.missingFields : [];
  for (const field of missing) {
    if (MISSING_CHECKS[field]) items.push(MISSING_CHECKS[field]);
  }

  // photos are never part of the check, so this applies to every result
  items.push('Look at the photos yourself, the checker can’t see them');

  return [...new Set(items)];
}

export function buildQuestions(result) {
  const triggered = findingsOf(result);
  const questions = triggered.flatMap((finding) => findingContent(finding.id).questions);
  return [...new Set(questions)];
}

export function buildSummaryText(result, listing = {}) {
  const level = RISK_LEVELS.has(result.riskLevel) ? result.riskLevel : 'low';
  const triggered = findingsOf(result);
  const lines = ['Listing Checker: automated assessment (not a verification)'];

  if (asString(listing.title)) lines.push(`Listing: ${listing.title}`);
  lines.push(
    `Result: ${RISK_COPY[level].label}, ${triggered.length} of ${TOTAL_RULES} pattern checks raised a warning sign`,
  );

  for (const finding of triggered) {
    lines.push(`- ${findingContent(finding.id).name} (${finding.severity}): ${sentenceCase(finding.message)}`);
  }

  const status = opinionStatus(result);
  const opinion = result.secondOpinion;
  lines.push(
    status === 'used' && opinion
      ? `AI second opinion: ${OPINION_LEVEL_COPY[opinion.concernLevel] || 'completed'}. ${asString(opinion.notes)}`
      : `AI second opinion: ${OPINION_STATUS_COPY[status].state.toLowerCase()}`,
  );
  lines.push(
    '',
    'This is an automated assessment of the listing text only. It is not a guarantee of product authenticity, seller legitimacy or transaction safety.',
  );
  return lines.join('\n');
}

function renderSide(result, listing, { onCopy }) {
  const checklist = buildChecklist(result);
  const questions = buildQuestions(result);
  const triggered = findingsOf(result);

  const checklistCard = el('section', { class: 'side-card', 'aria-labelledby': 'todo-heading' }, [
    el('h3', { id: 'todo-heading' }, triggered.length ? 'What to check before buying' : 'General checks before buying'),
    el(
      'p',
      {},
      triggered.length
        ? 'Based on what this check found. Ticks are only kept on this page and aren’t saved.'
        : 'Good practice for any listing. Ticks are only kept on this page and aren’t saved.',
    ),
    el(
      'ul',
      { class: 'todo' },
      checklist.map((text, index) =>
        el('li', {}, el('label', {}, [el('input', { type: 'checkbox', id: `todo-${index}` }), el('span', {}, text)])),
      ),
    ),
  ]);

  const questionsCard =
    questions.length > 0 &&
    el('section', { class: 'side-card', 'aria-labelledby': 'questions-heading' }, [
      el('h3', { id: 'questions-heading' }, 'Questions to ask the seller'),
      el('p', {}, 'You can ask these through the listing’s questions section before you bid.'),
      el(
        'ol',
        { class: 'questions' },
        questions.map((text) => el('li', {}, text)),
      ),
    ]);

  const copyStatus = el('span', { class: 'copy-status', role: 'status' });
  const copyButton = el('button', { type: 'button', class: 'button button--secondary button--small' }, [
    icon('copy'),
    'Copy summary',
  ]);
  copyButton.addEventListener('click', () => onCopy(buildSummaryText(result, listing), copyStatus));

  const shareCard = el('section', { class: 'side-card', 'aria-labelledby': 'share-heading' }, [
    el('h3', { id: 'share-heading' }, 'Share this assessment'),
    el(
      'p',
      {},
      'Copies a plain-text summary, labelled as an automated assessment. Only the listing title and findings are included.',
    ),
    el('div', { class: 'side-card__actions' }, [copyButton, copyStatus]),
  ]);

  return el('aside', { class: 'report-side', 'aria-label': 'Next steps' }, [
    checklistCard,
    questionsCard,
    shareCard,
  ]);
}

export function renderReport(result, listing, { onCopy, onAgain }) {
  const level = RISK_LEVELS.has(result.riskLevel) ? result.riskLevel : 'low';
  const copy = RISK_COPY[level];
  const triggered = findingsOf(result);
  const status = opinionStatus(result);
  const missing = Array.isArray(result.missingFields) ? result.missingFields : [];
  const provided = 5 - missing.filter((field) => FIELD_LABELS[field]).length;

  const scale = el(
    'ol',
    { class: 'risk-scale', 'aria-hidden': 'true' },
    ['low', 'medium', 'high'].map((step) =>
      el('li', { class: step === level ? 'is-current' : '' }, RISK_COPY[step].label.replace(' risk', '')),
    ),
  );

  const title = asString(listing?.title);
  const price = typeof listing?.price === 'number' ? `$${listing.price.toLocaleString('en-NZ', { minimumFractionDigits: 2 })}` : '';
  const checksText =
    triggered.length === 0 ? `0 of ${TOTAL_RULES} checks flagged` : `${triggered.length} of ${TOTAL_RULES} checks flagged`;

  const verdict = el('section', { class: `verdict verdict--${level}`, 'aria-labelledby': 'verdict-title' }, [
    el('div', { class: 'verdict__rating' }, [
      el('span', { class: 'risk-badge' }, copy.label),
      scale,
    ]),
    el('div', { class: 'verdict__main' }, [
      title && el('p', { class: 'verdict__listing' }, [el('span', { class: 'verdict__listing-title' }, title), price && el('span', { class: 'num' }, price)]),
      el('h2', { class: 'verdict__title', id: 'verdict-title', tabindex: '-1' }, copy.title),
      el('p', { class: 'verdict__summary' }, copy.summary),
      el('p', { class: 'verdict__meta' }, [
        el('span', {}, checksText),
        el('span', {}, `Second opinion: ${OPINION_STATUS_COPY[status].state.toLowerCase()}`),
        el('span', {}, `${provided} of 5 details provided`),
      ]),
    ]),
    el(
      'p',
      { class: 'verdict__caveat' },
      'This reads the listing text only. It isn’t a verification and can’t see photos, inspect the item or confirm who the seller is.',
    ),
  ]);

  const findingsSection = el('section', { class: 'report__section', 'aria-labelledby': 'findings-heading' }, [
    el('div', { class: 'report__section-head' }, [
      el('h3', { id: 'findings-heading' }, 'What we found'),
      el('span', { class: 'small muted nowrap' }, `${triggered.length} finding${triggered.length === 1 ? '' : 's'}`),
    ]),
    renderCoverage(missing),
    triggered.length > 0
      ? el('ol', { class: 'findings' }, triggered.map(renderFinding))
      : el(
          'p',
          { class: 'empty-findings' },
          'None of the pattern checks matched the details you entered. That only covers the wording and seller details provided, so use the checks alongside your own judgement.',
        ),
  ]);

  const againButton = el('button', { type: 'button', class: 'button button--secondary' }, 'Edit these details');
  againButton.addEventListener('click', () => onAgain({ reset: false }));
  const newButton = el('button', { type: 'button', class: 'button button--quiet' }, 'Check another listing');
  newButton.addEventListener('click', () => onAgain({ reset: true }));

  const main = el('div', { class: 'report-main' }, [
    findingsSection,
    renderOpinion(result),
    el('div', { class: 'report__again' }, [againButton, newButton]),
  ]);

  return [verdict, el('div', { class: 'report__grid' }, [main, renderSide(result, listing, { onCopy })])];
}

export function announcement(result) {
  const level = RISK_LEVELS.has(result.riskLevel) ? result.riskLevel : 'low';
  const count = findingsOf(result).length;
  return `Assessment ready: ${RISK_COPY[level].label}. ${count} warning sign${count === 1 ? '' : 's'} found.`;
}
