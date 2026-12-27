import { categories, kinds, conditions, price } from '../../shared/market.js';
import { open, esc, submit, placeInput, options, icon } from '../ui.js';

function typeOptions(selected) {
  return Object.entries(kinds)
    .map(([k, v]) => `<option value="${k}" ${selected === k ? 'selected' : ''}>${v}</option>`)
    .join('');
}
const back = (id) =>
  `<button class="link" data-id="${id}" data-act="viewListing">${icon('arrow-left', 15)}Back to item</button>`;

export function newListing(filter, previous) {
  const graduation = filter === 'Graduation sale';
  const kind = previous?.kind ?? Object.keys(kinds).find((k) => kinds[k] === filter) ?? 'sale';
  open(
    previous ? 'List again' : graduation ? 'List for graduation sale' : 'List an item',
    `<form data-form="listing">
    <label>Item name<input required name="title" maxlength="70" placeholder="e.g. Scientific calculator" value="${esc(previous?.title)}"></label>
    <div class="pair"><label>Listing type<select name="kind">${typeOptions(kind)}</select></label>
    <label>Category<select name="category" required><option value="">Choose one</option>${options(Object.keys(categories), previous?.category)}</select></label></div>
    <div class="pair"><label>Condition<select name="condition">${options(conditions, previous?.condition ?? 'Good')}</select></label>
    <label><span data-price-label>Price (₹)</span><input name="price" type="number" required min="1" max="1000000" value="${previous?.price || ''}" placeholder="Whole rupees"></label></div>
    <label class="graduating"><input type="checkbox" name="graduation" ${graduation ? 'required' : ''}>I’m graduating. Include in Graduation sale.</label>
    <label>Pickup location${placeInput('place', previous?.place)}</label>
    <label>Description<textarea required name="description" rows="3" maxlength="500" placeholder="Include any wear, missing parts or rental terms.">${esc(previous?.description)}</textarea></label>
    <label>Item photo (optional)<input type="file" name="photo" accept="image/jpeg,image/png,image/webp"></label>
    <small>Visible to signed-in students. Keep contact details private. Meet at a public landmark and settle payment directly.</small>
    ${submit('Publish listing', 'send')}</form>`,
    'listingForm',
  );
  updateListing(document.querySelector('[data-form=listing]'));
}
export function updateListing(form) {
  const kind = form.elements.kind.value;
  for (const [field, hidden] of [
    ['price', kind === 'free'],
    ['graduation', kind !== 'sale'],
  ]) {
    const input = form.elements[field];
    input.disabled = hidden;
    input.closest('label').hidden = hidden;
  }
  form.querySelector('[data-price-label]').textContent =
    kind === 'rental' ? 'Per day (₹)' : 'Price (₹)';
}
async function preparePhoto(file) {
  if (!file?.size) return null;
  if (file.size > 10000000 || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type))
    throw Error('Choose a JPEG, PNG or WebP photo under 10 MB.');
  const bitmap = await createImageBitmap(file).catch(() => {
    throw Error('Unable to read the selected photo.');
  });
  try {
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 900 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.84, 0.66, 0.45, 0.3]) {
      const jpeg = canvas.toDataURL('image/jpeg', quality);
      if (jpeg.length <= 360000) return jpeg;
    }
    throw Error('Choose a smaller photo.');
  } finally {
    bitmap.close();
  }
}
export async function listingValues(form) {
  const v = Object.fromEntries(new FormData(form));
  return {
    ...v,
    action: 'post',
    price: Number(v.price || 0),
    graduation: !!v.graduation,
    photo: await preparePhoto(v.photo),
  };
}

export function wishDialog(query, category, filter) {
  const kind = Object.keys(kinds).find((k) => kinds[k] === filter);
  open(
    'Add a wish',
    `<form data-form="wish">
    <label>Keywords<input name="keywords" maxlength="60" required value="${esc(query)}" placeholder="e.g. badminton racket"></label>
    <div class="pair"><label>Category<select name="category"><option value="">Any category</option>${options(Object.keys(categories), category)}</select></label>
      <label>Listing type<select name="kind"><option value="">Any type</option>${typeOptions(kind)}</select></label></div>
    <label>Maximum price (₹)<input type="number" name="maxPrice" min="1" max="1000000" placeholder="Optional · daily rate for rentals"></label>
    <small>All keywords must match the listing title, description or category. New matches appear in your notifications. Enable push from the bell for alerts when the site is closed.</small>
    ${submit('Save wish', 'heart')}</form>`,
    'wishForm',
  );
}

export function offerDialog(l, offer) {
  const counter = !!offer,
    free = l.kind === 'free',
    rent = l.kind === 'rental';
  open(
    counter ? 'Counteroffer' : free ? 'Request giveaway' : 'Make an offer',
    `<form data-form="offer" data-id="${l.id}" data-offer="${offer?.id ?? ''}" data-version="${offer?.version ?? ''}">
    <strong>${esc(l.title)}</strong><small>${counter ? 'Current offer' : 'Listed price'} · ${price(l.kind, offer?.amount ?? l.price)}</small>
    ${free ? '' : `<label>${rent ? 'Daily rate' : 'Your offer'} (₹)<input type="number" name="amount" required min="1" max="1000000" value="${counter ? '' : l.price}"></label>`}
    ${rent ? `<label>Rental days<input name="days" type="number" min="1" max="30" required value="${offer?.days ?? 1}" ${counter ? 'readonly' : ''}></label><output class="rent-total"></output>` : ''}
    <small>${free ? 'The giver chooses one recipient. There is no charge.' : 'If accepted, the item is reserved at the agreed price. Payment is arranged directly at pickup.'}</small>
    ${submit(counter ? 'Send counteroffer' : free ? 'Send request' : 'Send offer', 'send')}</form>${back(l.id)}`,
    'offerForm',
  );
  if (rent) showTotal(document.querySelector('[data-form=offer]'));
}
export function showTotal(form) {
  if (!form.elements.days) return;
  const total = Number(form.elements.days.value) * Number(form.elements.amount.value);
  form.querySelector('output').textContent = 'Rental total · ₹' + total.toLocaleString('en-IN');
}
