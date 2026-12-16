// the listing checker page: import, manual entry, validation, submitting, and
// handing the result to report.js. no innerHTML anywhere, see report.js.
import { icon } from './icons.js';
import { announcement, el, renderReport } from './report.js';

const form = document.getElementById('listing-form');
const submitButton = document.getElementById('submit-button');
const resetButton = document.getElementById('reset-button');
const formAlert = document.getElementById('form-alert');
const liveStatus = document.getElementById('live-status');
const report = document.getElementById('report');
const aiAvailability = document.getElementById('ai-availability');

const importSection = document.getElementById('import-section');
const importDisabled = document.getElementById('import-disabled');
const importUrl = document.getElementById('import-url');
const importButton = document.getElementById('import-button');
const importStatus = document.getElementById('import-status');
const importResult = document.getElementById('import-result');

const descriptionCount = document.getElementById('description-count');

const FIELD_NAMES = ['title', 'description', 'price', 'category', 'percentPositive', 'reviewCount', 'memberSince'];
const IMPORT_FIELD_LABELS = {
  title: 'title',
  description: 'description',
  price: 'price',
  category: 'category',
  sellerFeedback: 'seller information',
};

let lastListing = null;

function field(name) {
  return form.elements[name];
}

function setButtonBusy(button, busy, busyLabel) {
  const label = button.querySelector('.button__label');
  if (!button.dataset.idleLabel) button.dataset.idleLabel = label.textContent;
  button.disabled = busy;
  button.setAttribute('aria-busy', busy ? 'true' : 'false');
  label.textContent = busy ? busyLabel : button.dataset.idleLabel;
  const existing = button.querySelector('.spinner');
  if (busy && !existing) button.prepend(el('span', { class: 'spinner', 'aria-hidden': 'true' }));
  if (!busy && existing) existing.remove();
}

function announce(message) {
  // clearing first makes screen readers repeat an identical message
  liveStatus.textContent = '';
  window.setTimeout(() => {
    liveStatus.textContent = message;
  }, 50);
}

/* ---------- field-level errors ---------- */

function setFieldError(name, message) {
  const input = field(name);
  const error = document.getElementById(`${name}-error`);
  if (!input || !error) return;
  input.setAttribute('aria-invalid', 'true');
  error.replaceChildren(icon('error'), el('span', {}, message));
  error.hidden = false;
}

function clearFieldError(name) {
  const input = field(name);
  const error = document.getElementById(`${name}-error`);
  if (input) input.removeAttribute('aria-invalid');
  if (error) {
    error.hidden = true;
    error.replaceChildren();
  }
}

function clearAllErrors() {
  FIELD_NAMES.forEach(clearFieldError);
  formAlert.hidden = true;
  formAlert.replaceChildren();
}

function showFormAlert(title, detail) {
  formAlert.replaceChildren(
    icon('error'),
    el('p', {}, [el('strong', {}, title), detail ? ` ${detail}` : '']),
  );
  formAlert.hidden = false;
}

// browser constraint validation does the range checks, this turns its
// generic messages into specific ones
const FIELD_MESSAGES = {
  price: 'Enter a price of $0 or more, for example 129.99.',
  percentPositive: 'Enter a percentage between 0 and 100.',
  reviewCount: 'Enter a whole number of reviews, 0 or more.',
  memberSince: 'Enter a date that isn’t in the future.',
};

function validateForm() {
  const errors = [];
  const title = field('title').value.trim();
  const description = field('description').value.trim();

  if (!title && !description) {
    errors.push(['title', 'Add the listing title, or paste the description, so there’s something to check.']);
  }

  for (const name of ['price', 'percentPositive', 'reviewCount', 'memberSince']) {
    const input = field(name);
    if (!input.checkValidity()) errors.push([name, FIELD_MESSAGES[name]]);
  }

  errors.forEach(([name, message]) => setFieldError(name, message));
  return errors;
}

/* ---------- import provenance tags ---------- */

function setSourceTag(name, source) {
  const tag = document.querySelector(`[data-source-tag="${name}"]`);
  if (!tag) return;
  if (!source) {
    tag.hidden = true;
    delete field(name).dataset.source;
    return;
  }
  field(name).dataset.source = source;
  tag.hidden = false;
  tag.className = `tag tag--${source}`;
  tag.textContent = source === 'imported' ? 'Imported' : 'Edited';
}

FIELD_NAMES.forEach((name) => {
  field(name).addEventListener('input', () => {
    if (field(name).dataset.source === 'imported') setSourceTag(name, 'edited');
    if (field(name).getAttribute('aria-invalid') === 'true') clearFieldError(name);
    if ((name === 'title' || name === 'description') && field('title').getAttribute('aria-invalid')) {
      clearFieldError('title');
    }
  });
});

function updateDescriptionCount() {
  const length = field('description').value.length;
  const max = Number(field('description').getAttribute('maxlength'));
  descriptionCount.textContent = `${length.toLocaleString('en-NZ')} / ${max.toLocaleString('en-NZ')}`;
}

field('description').addEventListener('input', updateDescriptionCount);

/* ---------- import ---------- */

function setImportStatus(kind, children) {
  const iconName = { loading: null, success: 'check', partial: 'info', error: 'error' }[kind];
  importStatus.className = `notice notice--${kind === 'partial' ? 'success' : kind}`;
  importStatus.replaceChildren(
    kind === 'loading' ? el('span', { class: 'spinner', 'aria-hidden': 'true' }) : icon(iconName),
    el('p', {}, children),
  );
  importStatus.hidden = false;
}

function applyImport(listing) {
  const values = {
    title: listing.title,
    description: listing.description,
    price: listing.price,
    category: listing.category,
    percentPositive: listing.sellerFeedback?.percentPositive,
    reviewCount: listing.sellerFeedback?.reviewCount,
    memberSince: listing.sellerFeedback?.memberSince,
  };

  for (const [name, value] of Object.entries(values)) {
    if (value === undefined || value === null || value === '') continue;
    field(name).value = String(value);
    setSourceTag(name, 'imported');
    clearFieldError(name);
  }
  updateDescriptionCount();
}

importButton?.addEventListener('click', async () => {
  const url = importUrl.value.trim();
  importUrl.removeAttribute('aria-invalid');

  if (!url) {
    importUrl.setAttribute('aria-invalid', 'true');
    setImportStatus('error', [el('strong', {}, 'Paste a listing link first.'), ' It starts with https://www.trademe.co.nz/a/marketplace/']);
    importUrl.focus();
    return;
  }

  setButtonBusy(importButton, true, 'Importing…');
  setImportStatus('loading', [el('strong', {}, 'Opening the listing.'), ' This usually takes 5 to 15 seconds.']);

  try {
    const response = await fetch('/api/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
    });
    const body = await response.json().catch(() => ({}));

    if (!response.ok) {
      if (response.status === 400) importUrl.setAttribute('aria-invalid', 'true');
      const message =
        response.status === 429
          ? 'You’ve imported several listings in a short time. Wait a few minutes, or enter the details below yourself.'
          : `${sentence(body.error || 'Couldn’t import that listing.')} You can still enter the details below yourself.`;
      setImportStatus('error', [el('strong', {}, 'Import didn’t work.'), ` ${message}`]);
      return;
    }

    applyImport(body);
    const missing = Array.isArray(body.missingFields) ? body.missingFields : [];
    const imported = Array.isArray(body.importedFields) ? body.importedFields : [];
    const missingText = missing.map((name) => IMPORT_FIELD_LABELS[name]).filter(Boolean);

    if (imported.length === 0) {
      setImportStatus('error', [
        el('strong', {}, 'The page opened, but no listing details could be read.'),
        ' Enter the details below yourself.',
      ]);
      return;
    }

    // the hero keeps a short confirmation, the detail goes beside the fields
    // the person now needs to review, and the page moves there
    setImportStatus('success', [el('strong', {}, 'Imported.'), ' Review the details below before checking.']);
    importResult.replaceChildren(
      icon(missing.length ? 'info' : 'check'),
      el('p', {}, [
        el('strong', {}, `Imported ${imported.length} of ${imported.length + missing.length} details.`),
        missingText.length ? ` Couldn’t find: ${missingText.join(', ')}.` : '',
        ' Check the fields marked “Imported” and correct anything that looks off. Photos are never imported, so compare them yourself.',
      ]),
    );
    importResult.hidden = false;
    document.getElementById('checker').scrollIntoView();
    importResult.focus({ preventScroll: true });
  } catch {
    setImportStatus('error', [
      el('strong', {}, 'Couldn’t reach the checker.'),
      ' Check your connection and try again, or enter the details below yourself.',
    ]);
  } finally {
    setButtonBusy(importButton, false);
  }
});

importUrl?.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    importButton.click();
  }
});

function sentence(text) {
  const value = String(text).trim();
  return value ? value[0].toUpperCase() + value.slice(1) + (/[.!?]$/.test(value) ? '' : '.') : '';
}

/* ---------- submit ---------- */

function buildListing() {
  const value = (name) => field(name).value.trim();
  const listing = { title: value('title'), description: value('description') };
  if (value('category')) listing.category = value('category');
  if (value('price')) listing.price = Number(value('price'));

  const percentPositive = value('percentPositive');
  const reviewCount = value('reviewCount');
  const memberSince = value('memberSince');
  if (percentPositive || reviewCount || memberSince) {
    listing.sellerFeedback = {
      percentPositive: percentPositive ? Number(percentPositive) : undefined,
      reviewCount: reviewCount ? Number(reviewCount) : undefined,
      memberSince: memberSince || undefined,
    };
  }
  return listing;
}

async function copySummary(text, statusNode) {
  try {
    await navigator.clipboard.writeText(text);
    statusNode.textContent = 'Copied to clipboard';
  } catch {
    statusNode.textContent = 'Couldn’t copy automatically. Select the report text instead.';
  }
}

function backToForm({ reset }) {
  if (reset) resetForm();
  document.getElementById('checker').scrollIntoView();
  field('title').focus({ preventScroll: true });
}

function showReport(result, listing) {
  report.replaceChildren(...renderReport(result, listing, { onCopy: copySummary, onAgain: backToForm }));
  report.hidden = false;
  report.classList.remove('is-entering');
  void report.offsetWidth;
  report.classList.add('is-entering');
  report.scrollIntoView({ block: 'start' });
  document.getElementById('verdict-title').focus({ preventScroll: true });
  announce(announcement(result));
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearAllErrors();

  const errors = validateForm();
  if (errors.length > 0) {
    showFormAlert(
      errors.length === 1 ? 'One detail needs fixing.' : `${errors.length} details need fixing.`,
      'See the highlighted fields.',
    );
    field(errors[0][0]).focus();
    return;
  }

  const listing = buildListing();
  setButtonBusy(submitButton, true, 'Checking listing…');
  announce('Checking listing');

  try {
    const response = await fetch('/api/check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(listing),
    });
    const body = await response.json().catch(() => null);

    if (!response.ok || !body) {
      if (response.status === 400 && Array.isArray(body?.fields)) {
        body.fields.forEach((item) => item.field && setFieldError(item.field, sentence(item.message)));
        showFormAlert('Some details need fixing.', 'See the highlighted fields.');
      } else if (response.status === 429) {
        showFormAlert('You’ve checked several listings in a short time.', 'Wait a few minutes and try again.');
      } else if (response.status === 413) {
        showFormAlert('That listing is too long to check.', 'Shorten the description and try again.');
      } else {
        showFormAlert('Something went wrong on our side.', 'Your details are still here, so try again in a moment.');
      }
      formAlert.focus();
      announce('The check couldn’t be completed.');
      return;
    }

    lastListing = listing;
    showReport(body, lastListing);
  } catch {
    showFormAlert('Couldn’t reach the checker.', 'Check your connection and try again. Your details are still here.');
    formAlert.focus();
    announce('The check couldn’t be completed.');
  } finally {
    setButtonBusy(submitButton, false);
  }
});

function resetForm() {
  form.reset();
  FIELD_NAMES.forEach((name) => setSourceTag(name, null));
  clearAllErrors();
  if (importStatus) importStatus.hidden = true;
  if (importResult) importResult.hidden = true;
  if (importUrl) importUrl.value = '';
  updateDescriptionCount();
}

resetButton.addEventListener('click', () => {
  resetForm();
  report.hidden = true;
  report.replaceChildren();
  field('title').focus();
});

/* ---------- capabilities ---------- */

function todayIso() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

field('memberSince').setAttribute('max', todayIso());
updateDescriptionCount();

fetch('/api/status')
  .then((response) => (response.ok ? response.json() : null))
  .then((status) => {
    if (!status) return;
    aiAvailability.replaceChildren(
      el('span', { class: status.aiConfigured ? 'dot dot--on' : 'dot', 'aria-hidden': 'true' }),
      status.aiConfigured
        ? 'AI second opinion available for listings the pattern checks can’t call clearly'
        : 'AI second opinion isn’t set up on this server. Results use pattern checks only',
    );
    aiAvailability.hidden = false;
    if (status.importEnabled === false && importSection) {
      importSection.querySelector('.import-controls').hidden = true;
      document.getElementById('import-disclosure').hidden = true;
      importDisabled.hidden = false;
    }
  })
  .catch(() => {});
