/* Bedazzled Shop — storefront logic
 * Cart persists in localStorage. Checkout routes through the real Cash App
 * deep link (https://cash.app/$maryrobinson1998) or the PayPal checkout link
 * for Mary's PayPal account (guest card checkout included — no PayPal
 * account needed). No Stripe anywhere in this build (Mary's call).
 */
const CART_KEY = "bedazzled_cart_v1";
const EMAIL_KEY = "bedazzled_notify_v1";

/* ─── PAYPAL CHECKOUT CONFIG — SET BEFORE LAUNCH ───
 * PAYPAL_BUSINESS_EMAIL MUST be replaced with Mary's real PayPal business
 * email before the store opens. It is intentionally NOT filled in here —
 * do not guess it. With the placeholder left in place, the PayPal checkout
 * button on cart.html will not work (the browser console will show a
 * warning). Once her real email is pasted in, the cart-upload form on
 * cart.html sends the ENTIRE cart to PayPal (cmd=_cart&upload=1) with the
 * exact site-calculated total — the guest types in no amount and cannot
 * pay less (or more) than the cart total. Guest card checkout
 * (debit/credit card, no PayPal account needed) is a real PayPal feature.
 * HONESTY: PayPal payments land in HER PayPal account (fee ~2.99% + $0.49
 * per sale); she transfers funds to her Cash App/bank herself afterward.
 * Do NOT claim the money goes straight to Cash App.
 */
const PAYPAL_BUSINESS_EMAIL = "fabmazingtutorials@gmail.com";
function paypalCheckoutUrl(total, orderNum) {
  const params = new URLSearchParams({
    cmd: "_xclick",
    business: PAYPAL_BUSINESS_EMAIL,
    currency_code: "USD",
    amount: total.toFixed(2),
    item_name: "Bedazzled Shop order " + orderNum,
  });
  return "https://www.paypal.com/cgi-bin/webscr?" + params.toString();
}

function getCart() {
  try { return JSON.parse(localStorage.getItem(CART_KEY)) || []; }
  catch (e) { return []; }
}
function saveCart(cart) { localStorage.setItem(CART_KEY, JSON.stringify(cart)); }

/* Bundle lines: cart items with id "bundle:<bundleId>" resolve to the bundle
 * itself (name + bundle price), so the price a shopper is charged is exactly
 * the bundle price shown — never the sum of the individual items. */
function getLine(id) {
  if (id.indexOf("bundle:") === 0) {
    const b = BUNDLES.find(x => x.id === id.slice(7));
    if (!b) return null;
    return { id: id, name: b.name + " (bundle)", price: b.price, regular: b.regular, isBundle: true, bundle: b };
  }
  return getProduct(id);
}

/* Adds a whole bundle as ONE line at the bundle price — but only when every
 * item in it is actually available. A bundle with coming-soon items is never
 * sold at full bundle price. */
function addBundleToCart(bundleId) {
  const b = BUNDLES.find(x => x.id === bundleId);
  if (!b) return;
  const items = b.items.map(getProduct).filter(Boolean);
  if (items.length !== b.items.length || items.some(p => p.status !== "available")) {
    announce("This bundle isn't fully available yet — it will be ready to add whole once every item in it launches.");
    return;
  }
  const cart = getCart();
  const line = cart.find(i => i.id === "bundle:" + bundleId);
  if (line) line.qty += 1; else cart.push({ id: "bundle:" + bundleId, qty: 1 });
  saveCart(cart);
  updateCartBadge();
  announce(b.name + " bundle added to your cart at " + money(b.price) + ".");
  openCart();
}

function announce(msg) {
  const live = document.getElementById("sr-live");
  if (live) { live.textContent = ""; setTimeout(() => { live.textContent = msg; }, 50); }
}

function cartCount() {
  return getCart().reduce((n, i) => n + i.qty, 0);
}
function cartTotal() {
  return getCart().reduce((sum, i) => {
    const p = getLine(i.id);
    return sum + (p ? p.price * i.qty : 0);
  }, 0);
}

/* ---------- promo codes (Mary, Dec 5 2026) ----------
 * Influencer promo: GLOW = 10% off sitewide. The code is typed on the
 * checkout screen (cart.html) into the promo field and applied with the
 * "Use promo code" button underneath it. Once applied it stays applied
 * in this browser (localStorage) and the discount applies automatically
 * to every checkout total — PayPal cart amounts, the Cash App total, the
 * cart drawer and the checkout modal — because they all read
 * payableTotal(). The discount is applied per unit and rounded to cents,
 * so the PayPal total, the Cash App total and the total shown on screen
 * always agree exactly. Add future codes to PROMO_CODES.
 */
const PROMO_KEY = "bedazzled_promo_v1";
const PROMO_CODES = { "GLOW": 0.10 };
function getPromoCode() {
  try { return (localStorage.getItem(PROMO_KEY) || "").toUpperCase(); }
  catch (e) { return ""; }
}
function promoRate() {
  const code = getPromoCode();
  return code && PROMO_CODES[code] ? PROMO_CODES[code] : 0;
}
function promoUnitPrice(price, product) {
  if (product && product.saleExcluded) return price; // no-sale-below-cost (Mary, Dec 20 2026)
  const rate = promoRate();
  if (!rate) return price;
  return Math.round(price * (1 - rate) * 100) / 100;
}
/* Shipping speed (Mary, Dec 20 2026): standard stays FREE (baked into
 * prices). Express is a flat +$12.99/order upgrade where the maker offers
 * it — NOT overnight. Podbase express: USA/Canada 3-4 business days,
 * Europe 1-3, rest of world 2-5. Printify Express: only Bella+Canvas 3001
 * / Gildan 5000 front-print tees, mainland US, 2-3 business days incl.
 * production ($7.99 + $2.40/additional to us); Priority is per-provider.
 * If express is unavailable for an item/address, checkout BLOCKS the
 * $12.99 charge and shows the unavailable message (Mary, Dec 20 2026).
 * No refund-after route.
 * Promo codes never discount the shipping upgrade. */
const SHIPPING_KEY = "bedazzled_shipping_v1";
const EXPRESS_FEE = 12.99;
function getShippingSpeed() {
  try { return localStorage.getItem(SHIPPING_KEY) === "express" ? "express" : "standard"; }
  catch (e) { return "standard"; }
}
const EXPRESS_UNAVAILABLE_MSG = "We're sorry, express shipping for this item is currently unavailable.";
const SHIP_COUNTRY_KEY = "bedazzled_ship_country_v1";
function getShipCountry() {
  try { return localStorage.getItem(SHIP_COUNTRY_KEY) || "US"; } catch (e) { return "US"; }
}
/* Eligibility: phone-range (supplier-verified) items ship express
 * worldwide. Printify items only when flagged expressEligible (the
 * Bella+Canvas 3001 / Gildan 5000 front-print tees) AND shipping to
 * the mainland US. Everything else is blocked. */
function expressEligibleProduct(p) {
  if (!p) return false;
  if (p.supplierVerified) return true;
  if (p.expressEligible && getShipCountry() === "US") return true;
  return false;
}
function expressEligibleCart() {
  const cart = getCart();
  if (!cart.length) return false;
  return cart.every(function (i) {
    const p = getLine(i.id);
    if (!p) return false;
    if (p.isBundle) return p.bundle.items.map(getProduct).every(expressEligibleProduct);
    return expressEligibleProduct(p);
  });
}
function expressBlocked() { return getShippingSpeed() === "express" && !expressEligibleCart(); }
function shippingFee() { return getShippingSpeed() === "express" && expressEligibleCart() ? EXPRESS_FEE : 0; }
function payableTotal() {
  return getCart().reduce((sum, i) => {
    const p = getLine(i.id);
    return sum + (p ? promoUnitPrice(p.price, p) * i.qty : 0);
  }, 0) + shippingFee();
}
function promoDiscountAmount() {
  return Math.round((cartTotal() - payableTotal()) * 100) / 100;
}
function applyPromoCode(code) {
  code = (code || "").trim().toUpperCase();
  if (!code) return { ok: false, message: "Enter a promo code first." };
  if (!PROMO_CODES[code]) return { ok: false, message: "That promo code isn't valid. Check the code and try again." };
  try { localStorage.setItem(PROMO_KEY, code); } catch (e) {}
  return { ok: true, code: code, message: "Promo code " + code + " applied — " + Math.round(PROMO_CODES[code] * 100) + "% off your order." };
}
function removePromoCode() {
  try { localStorage.removeItem(PROMO_KEY); } catch (e) {}
}

function updateCartBadge() {
  const el = document.getElementById("cart-count");
  if (el) el.textContent = cartCount();
}

function addToCart(id, qty) {
  qty = qty || 1;
  const p = getProduct(id);
  if (!p || p.status !== "available") return;
  const cart = getCart();
  const line = cart.find(i => i.id === id);
  if (line) line.qty += qty; else cart.push({ id: id, qty: qty });
  saveCart(cart);
  updateCartBadge();
  announce(p.name + " added to your cart. Cart total: " + money(payableTotal()) + ".");
  openCart();
}

function setQty(id, qty) {
  let cart = getCart();
  if (qty <= 0) cart = cart.filter(i => i.id !== id);
  else { const line = cart.find(i => i.id === id); if (line) line.qty = qty; }
  saveCart(cart);
  updateCartBadge();
  renderCart();
  renderCartPage();
}

function clearCart() { saveCart([]); updateCartBadge(); renderCart(); }

/* ---------- listing visibility (Mary, Nov 14 2026) ----------
 * Coming-soon listings with NO verified supplier are hidden from the shop
 * until a supplier is found. A listing counts as supplier-verified when it
 * carries printify: true or supplierVerified: true. Available listings, and
 * coming-soon listings WITH a supplier, stay visible.
 * REVERSIBLE: delete isVisibleProduct / isVisibleBundle and their uses to
 * un-hide. Nothing is deleted from products.js — every listing's data
 * stays intact, so un-hiding is a one-line revert. */
function isVisibleProduct(p) {
  return !(p.status === "coming-soon" && !p.printify && !p.supplierVerified);
}
function isVisibleBundle(b) {
  if (!b.items) return false; // line entries stored in BUNDLES are not bundles
  const items = b.items.map(getProduct).filter(Boolean);
  return items.length === b.items.length && items.every(p => p.status === "available");
}

/* ---------- rendering ---------- */

function statusPill(p) {
  if (p.status === "available")
    return '<span class="status-pill status-available">Available at launch</span>';
  return '<span class="status-pill status-coming">Coming soon</span>';
}
function badgeHtml(p) {
  if (!p.badge) return "";
  const cls = (p.badge === "Launch Sale" || p.badge === "25% off") ? "badge sale" : "badge";
  return '<span class="' + cls + '">' + p.badge + "</span>";
}
function linePill(p) {
  if (p.line !== "ASURAE Maria") return "";
  return '<span class="status-pill" style="background:#7a5c00;color:#fff">ASURAE Maria</span>';
}
function cardHtml(p) {
  const cat = getCategory(p.category);
  const action = p.status === "available"
    ? '<button class="btn btn-pink" data-add="' + p.id + '" aria-label="Add ' + p.name + ' to cart">Add to cart</button>'
    : '<a class="btn btn-outline" href="products.html#notify" aria-label="Get notified when ' + p.name + ' is available">Notify me</a>';
  /* Price display: Mary confirmed prices plus affordable target
   * prices (targets pending CJ wholesale checks). Line entries
   * without a single price still show "Price coming soon". */
  const priceRow = (typeof p.price === "number")
    ? '<div class="price-row"><span class="price">' + money(p.price) + '</span>' +
      (typeof p.regular === "number" ? '<span class="price-was">' + money(p.regular) + "</span>" : "") + "</div>"
    : '<div class="price-row"><span class="price">Price coming soon</span></div>';
  return '<li class="card">' +
    '<a class="card-link" href="product.html?id=' + p.id + '" aria-label="View details for ' + p.name + '">' +
    badgeHtml(p) +
    (p.img ? '<img src="' + p.img + '" alt="' + p.alt + '" loading="lazy">' : '') +
    '<div class="card-body"><h3 class="card-name">' + p.name + "</h3>" +
    priceRow +
    statusPill(p) +
    linePill(p) +
    "</div></a>" +
    '<div class="card-body card-actions">' + action + "</div>" +
    "</li>";
}

function renderGrid(elId, list) {
  const el = document.getElementById(elId);
  if (!el) return;
  list = list.filter(isVisibleProduct);
  if (!list.length) {
    el.innerHTML = '<li class="cart-empty" style="grid-column:1/-1">No products match. Try a different search or category.</li>';
    return;
  }
  el.innerHTML = list.map(cardHtml).join("");
}

function catTileHtml(c) {
  /* Mary, Nov 16 2026: no blue/purple gradient square on the visible shop.
   * Category tiles used to show the gradient cat-*.svg squares; the tile is
   * now a clean white card with just the name and blurb. The SVG files stay
   * on disk (unreferenced) so this is a one-line revert. */
  return '<li><a class="cat-tile" href="products.html?cat=' + c.id + '">' +
    '<span class="cat-body"><span class="cat-name">' + c.name + "</span>" +
    '<span class="cat-blurb">' + c.blurb + "</span></span></a></li>";
}

/* ---------- cart page (cart.html) ---------- */

function cartPageLineHtml(i) {
  const p = getLine(i.id);
  if (!p) return "";
  if (p.isBundle) {
    const names = p.bundle.items.map(getProduct).filter(Boolean).map(x => x.name.split("–")[0].trim()).join(", ");
    return '<li class="cart-item">' +
      '<div><div class="ci-name">' + p.name + '</div>' +
      '<div class="ci-price">' + money(p.price) + ' — bundle of ' + names + ' — line total ' + money(p.price * i.qty) + '</div>' +
      '<div class="qty-ctrl" role="group" aria-label="Quantity for ' + p.name + '">' +
      '<button data-dec="' + p.id + '" aria-label="Remove one ' + p.name + '">−</button>' +
      "<span>" + i.qty + "</span>" +
      '<button data-inc="' + p.id + '" aria-label="Add one ' + p.name + '">+</button>' +
      "</div></div>" +
      '<button class="btn btn-outline" data-remove="' + p.id + '" aria-label="Remove ' + p.name + ' from cart" style="padding:0.4rem 0.7rem">Remove</button>' +
      "</li>";
  }
  const cat = getCategory(p.category);
  return '<li class="cart-item">' +
    (p.img ? '<img src="' + p.img + '" alt="' + p.alt + '" loading="lazy">' : '') +
    '<div><div class="ci-name">' + p.name + '</div>' +
    '<div class="ci-price">' + money(p.price) + ' each — line total ' + money(p.price * i.qty) + '</div>' +
    '<div class="qty-ctrl" role="group" aria-label="Quantity for ' + p.name + '">' +
    '<button data-dec="' + p.id + '" aria-label="Remove one ' + p.name + '">−</button>' +
    "<span>" + i.qty + "</span>" +
    '<button data-inc="' + p.id + '" aria-label="Add one ' + p.name + '">+</button>' +
    "</div></div>" +
    '<button class="btn btn-outline" data-remove="' + p.id + '" aria-label="Remove ' + p.name + ' from cart" style="padding:0.4rem 0.7rem">Remove</button>' +
    "</li>";
}

function paypalEmailConfigured() {
  return PAYPAL_BUSINESS_EMAIL !== "REPLACE_WITH_MARYS_PAYPAL_EMAIL" && PAYPAL_BUSINESS_EMAIL.indexOf("@") > 0;
}

/* Builds the PayPal cart-upload form fields (cmd=_cart&upload=1) into the
 * form on cart.html. Every amount comes ONLY from the cart data — the guest
 * never types a total. Returns the order number, or null if the cart is empty.
 */
function buildPaypalCartForm() {
  const form = document.getElementById("paypal-cart-form");
  const fields = document.getElementById("paypal-fields");
  if (!form || !fields) return null;
  const cart = getCart();
  if (!cart.length) {
    fields.innerHTML = "";
    return null;
  }
  const orderNum = orderNumber();
  let html = '<input type="hidden" name="cmd" value="_cart">' +
    '<input type="hidden" name="upload" value="1">' +
    '<input type="hidden" name="business" value="' + PAYPAL_BUSINESS_EMAIL + '">' +
    '<input type="hidden" name="currency_code" value="USD">' +
    '<input type="hidden" name="invoice" value="' + orderNum + '">';
  let n = 0;
  cart.forEach(i => {
    const p = getLine(i.id);
    if (!p) return;
    n++;
    /* Promo-discounted unit price, so PayPal charges exactly the total
     * shown on screen — never the pre-discount price. */
    html += '<input type="hidden" name="item_name_' + n + '" value="' + p.name.replace(/"/g, "&quot;") + '">' +
      '<input type="hidden" name="amount_' + n + '" value="' + promoUnitPrice(p.price, p).toFixed(2) + '">' +
      '<input type="hidden" name="quantity_' + n + '" value="' + i.qty + '">';
  });
  if (shippingFee()) {
    n++;
    html += '<input type="hidden" name="item_name_' + n + '" value="Express shipping upgrade (not overnight)">' +
      '<input type="hidden" name="amount_' + n + '" value="' + EXPRESS_FEE.toFixed(2) + '">' +
      '<input type="hidden" name="quantity_' + n + '" value="1">';
  }
  fields.innerHTML = html + '<input type="hidden" name="rm" value="1">';
  const cashNote = document.getElementById("cashapp-order-total");
  if (cashNote) cashNote.textContent = money(payableTotal());
  const ordEl = document.getElementById("cart-order-num");
  if (ordEl) ordEl.textContent = orderNum;
  const payBtn = document.getElementById("paypal-submit-btn");
  if (payBtn) {
    if (!paypalEmailConfigured()) {
      console.warn("Bedazzled Shop: PAYPAL_BUSINESS_EMAIL is still the placeholder — set it to Mary's PayPal email before launch.");
    }
    payBtn.disabled = !paypalEmailConfigured() || expressBlocked();
    payBtn.title = paypalEmailConfigured()
      ? "Pay " + money(payableTotal()) + " with PayPal"
      : "PayPal checkout will activate once Mary's PayPal email is configured";
  }
  return orderNum;
}

/* Promo field on the checkout screen (cart.html): the field, the "Use promo
 * code" button underneath it, and the applied-code line with a Remove
 * button. Wired once; renderCartPage() calls renderPromo() on every
 * re-render so the discount row and messages stay in sync with the cart. */
let promoWired = false;
function renderPromo() {
  const input = document.getElementById("promo-code-input");
  const applyBtn = document.getElementById("promo-apply-btn");
  const msg = document.getElementById("promo-message");
  const applied = document.getElementById("promo-applied");
  const appliedCode = document.getElementById("promo-applied-code");
  const removeBtn = document.getElementById("promo-remove-btn");
  const row = document.getElementById("promo-row");
  const rowLabel = document.getElementById("promo-row-label");
  const rowAmount = document.getElementById("promo-discount");
  const code = getPromoCode();
  const rate = promoRate();
  if (row) {
    if (rate) {
      row.hidden = false;
      if (rowLabel) rowLabel.textContent = "Promo code " + code + " (−" + Math.round(rate * 100) + "%)";
      if (rowAmount) rowAmount.textContent = "−" + money(promoDiscountAmount());
    } else {
      row.hidden = true;
    }
  }
  if (applied) applied.hidden = !rate;
  if (appliedCode && rate) appliedCode.textContent = code;
  if (input && rate) input.value = code;
  if (!promoWired && applyBtn && input) {
    promoWired = true;
    applyBtn.addEventListener("click", function () {
      const res = applyPromoCode(input.value);
      if (msg) msg.textContent = res.message;
      renderCartPage();
      announce(res.message);
    });
    input.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); applyBtn.click(); }
    });
    if (removeBtn) removeBtn.addEventListener("click", function () {
      removePromoCode();
      if (input) input.value = "";
      if (msg) msg.textContent = "Promo code removed.";
      renderCartPage();
    });
  }
}

function renderCartPage() {
  const list = document.getElementById("cart-page-items");
  if (!list) return;
  const cart = getCart();
  const emptyWrap = document.getElementById("cart-empty-wrap");
  const bodyWrap = document.getElementById("cart-body-wrap");
  if (!cart.length) {
    if (emptyWrap) emptyWrap.hidden = false;
    if (bodyWrap) bodyWrap.hidden = true;
    list.innerHTML = "";
    return;
  }
  if (emptyWrap) emptyWrap.hidden = true;
  if (bodyWrap) bodyWrap.hidden = false;
  list.innerHTML = cart.map(cartPageLineHtml).join("");
  const subtotalEl = document.getElementById("cart-subtotal");
  if (subtotalEl) subtotalEl.textContent = money(cartTotal());
  const totalEl = document.getElementById("cart-page-total");
  if (totalEl) totalEl.textContent = money(payableTotal());
  renderPromo();
  const shipEl = document.getElementById("shipping-amount");
  if (shipEl) shipEl.textContent = shippingFee() ? "Express " + money(EXPRESS_FEE) : "Free shipping";
  const expressMsg = document.getElementById("express-message");
  if (expressMsg) {
    expressMsg.hidden = !expressBlocked();
    expressMsg.textContent = expressBlocked() ? EXPRESS_UNAVAILABLE_MSG : "";
  }
  const cashBtn = document.getElementById("cashapp-pay-btn");
  if (cashBtn) {
    const blocked = expressBlocked();
    cashBtn.setAttribute("aria-disabled", blocked ? "true" : "false");
    cashBtn.style.pointerEvents = blocked ? "none" : "";
    cashBtn.style.opacity = blocked ? "0.5" : "";
    cashBtn.tabIndex = blocked ? -1 : 0;
  }
  const countryEl = document.getElementById("ship-country");
  if (countryEl) {
    countryEl.value = getShipCountry();
    if (!countryEl.dataset.wired) {
      countryEl.dataset.wired = "1";
      countryEl.addEventListener("change", function () {
        try { localStorage.setItem(SHIP_COUNTRY_KEY, countryEl.value); } catch (e) {}
        renderCartPage();
        if (expressBlocked()) announce(EXPRESS_UNAVAILABLE_MSG);
      });
    }
  }
  document.querySelectorAll('input[name="shipping-speed"]').forEach(function (r) {
    r.checked = r.value === getShippingSpeed();
    if (!r.dataset.wired) {
      r.dataset.wired = "1";
      r.addEventListener("change", function () {
        try { localStorage.setItem(SHIPPING_KEY, r.value); } catch (e) {}
        renderCartPage();
        announce(expressBlocked() ? EXPRESS_UNAVAILABLE_MSG
          : r.value === "express"
          ? "Express shipping selected, plus " + money(EXPRESS_FEE) + ". Order total: " + money(payableTotal()) + "."
          : "Standard free shipping selected. Order total: " + money(payableTotal()) + ".");
      });
    }
  });
  /* Impulse buys: available products NOT already in the cart, cheapest first,
   * refreshed on every cart change. One tap adds one to the order. */
  const impWrap = document.getElementById("impulse-wrap");
  const impGrid = document.getElementById("impulse-grid");
  if (impWrap && impGrid) {
    const inCart = new Set(cart.map(i => i.id));
    const extras = PRODUCTS.filter(p => p.status === "available" && !inCart.has(p.id)).sort((a, b) => a.price - b.price);
    if (cart.length && extras.length) { impWrap.hidden = false; renderGrid("impulse-grid", extras); }
    else impWrap.hidden = true;
  }
  buildPaypalCartForm();
  announce("Cart updated. Order total: " + money(payableTotal()) + ".");
}

/* ---------- cart drawer ---------- */

function renderCart() {
  const list = document.getElementById("cart-items");
  if (!list) return;
  const cart = getCart();
  if (!cart.length) {
    list.innerHTML = '<li class="cart-empty">Your cart is empty. Let\'s fix that — the launch sale is on!</li>';
  } else {
    list.innerHTML = cart.map(i => {
      const p = getLine(i.id);
      if (!p) return "";
      if (p.isBundle) {
        const names = p.bundle.items.map(getProduct).filter(Boolean).map(x => x.name.split("–")[0].trim()).join(", ");
        return '<li class="cart-item">' +
          '<div><div class="ci-name">' + p.name + '</div>' +
          '<div class="ci-price">' + money(p.price) + ' — bundle of ' + names + '</div>' +
          '<div class="qty-ctrl" role="group" aria-label="Quantity for ' + p.name + '">' +
          '<button data-dec="' + p.id + '" aria-label="Remove one ' + p.name + '">−</button>' +
          "<span>" + i.qty + "</span>" +
          '<button data-inc="' + p.id + '" aria-label="Add one ' + p.name + '">+</button>' +
          "</div></div>" +
          '<button class="btn btn-outline" data-remove="' + p.id + '" aria-label="Remove ' + p.name + ' from cart" style="padding:0.4rem 0.7rem">Remove</button>' +
          "</li>";
      }
      const cat = getCategory(p.category);
      return '<li class="cart-item">' +
        (p.img ? '<img src="' + p.img + '" alt="">' : '') +
        '<div><div class="ci-name">' + p.name + '</div>' +
        '<div class="ci-price">' + money(p.price) + ' each</div>' +
        '<div class="qty-ctrl" role="group" aria-label="Quantity for ' + p.name + '">' +
        '<button data-dec="' + p.id + '" aria-label="Remove one ' + p.name + '">−</button>' +
        "<span>" + i.qty + "</span>" +
        '<button data-inc="' + p.id + '" aria-label="Add one ' + p.name + '">+</button>' +
        "</div></div>" +
        '<button class="btn btn-outline" data-remove="' + p.id + '" aria-label="Remove ' + p.name + ' from cart" style="padding:0.4rem 0.7rem">Remove</button>' +
        "</li>";
    }).join("");
  }
  const totalEl = document.getElementById("cart-total-amount");
  if (totalEl) totalEl.textContent = money(payableTotal());
  const coBtn = document.getElementById("checkout-btn");
  if (coBtn) coBtn.disabled = cart.length === 0;
}

function openCart() { renderCart(); document.getElementById("cart-overlay").hidden = false; document.getElementById("cart-drawer").hidden = false; }
function closeCart() { document.getElementById("cart-overlay").hidden = true; document.getElementById("cart-drawer").hidden = true; }

/* ---------- checkout ---------- */

function orderNumber() {
  return "BS-" + Date.now().toString(36).toUpperCase() + Math.floor(Math.random() * 90 + 10);
}

function openCheckout() {
  const cart = getCart();
  if (!cart.length) return;
  const lines = cart.map(i => {
    const p = getLine(i.id);
    return '<li><span>' + p.name + " × " + i.qty + "</span><span>" + money(promoUnitPrice(p.price, p) * i.qty) + "</span></li>";
  }).join("");
  document.getElementById("order-lines").innerHTML = lines;
  const orderNum = orderNumber();
  const total = payableTotal();
  document.getElementById("order-total").textContent = money(total);
  const ot2 = document.getElementById("order-total-2");
  if (ot2) ot2.textContent = money(total);
  document.getElementById("order-num").textContent = orderNum;
  const pb = document.getElementById("paypal-pay-btn");
  if (pb) pb.href = paypalCheckoutUrl(total, orderNum);
  document.getElementById("modal-overlay").hidden = false;
  closeCart();
}
function closeCheckout() { document.getElementById("modal-overlay").hidden = true; }

/* ---------- search / filter (products page) ---------- */

function currentFilters() {
  const params = new URLSearchParams(window.location.search);
  return { cat: params.get("cat") || "all", q: (params.get("q") || "").toLowerCase(), sort: params.get("sort") || "featured" };
}

function applyProductFilters() {
  const f = currentFilters();
  let list = PRODUCTS.filter(isVisibleProduct);
  if (f.cat !== "all") list = list.filter(p => p.category === f.cat);
  if (f.q) list = list.filter(p => (p.name + " " + p.blurb + " " + getCategory(p.category).name).toLowerCase().includes(f.q));
  if (f.sort === "low") list.sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity));
  else if (f.sort === "high") list.sort((a, b) => (b.price ?? -Infinity) - (a.price ?? -Infinity));
  else if (f.sort === "name") list.sort((a, b) => a.name.localeCompare(b.name));
  renderGrid("product-grid", list);
  const count = document.getElementById("result-count");
  if (count) count.textContent = list.length + (list.length === 1 ? " product" : " products");
}

/* ---------- email signup ---------- */

function handleSignup(form) {
  const input = form.querySelector('input[type="email"]');
  const msg = form.querySelector(".form-msg");
  const email = input.value.trim();
  if (!email || email.indexOf("@") < 0) { msg.textContent = "Please enter a valid email address."; return false; }
  try {
    const list = JSON.parse(localStorage.getItem(EMAIL_KEY)) || [];
    if (list.indexOf(email) < 0) list.push(email);
    localStorage.setItem(EMAIL_KEY, JSON.stringify(list));
  } catch (e) {}
  // NOTE: this stores signups locally in the shopper's browser. To send real
  // launch emails, connect a free email service (e.g. Mailchimp free tier) here.
  msg.textContent = "You're on the list! We'll email you the moment we launch.";
  input.value = "";
  announce("Thanks! You are on the Bedazzled Shop launch list.");
  return false;
}

/* ---------- launch countdown ----------
 * Shows ONLY when a real launch date is set via data-launch-date on the
 * #launch-countdown element (format: 2026-12-01T10:00:00-05:00).
 * No date set = no countdown. Never show a fake-urgency timer.
 */
function initCountdown() {
  const el = document.getElementById("launch-countdown");
  if (!el) return;
  const target = el.getAttribute("data-launch-date");
  if (!target) return;
  const end = new Date(target).getTime();
  if (isNaN(end) || end <= Date.now()) return;
  el.hidden = false;
  const num = id => el.querySelector('[data-cd="' + id + '"]');
  function tick() {
    const diff = end - Date.now();
    if (diff <= 0) { el.hidden = true; return; }
    const d = Math.floor(diff / 864e5), h = Math.floor(diff / 36e5) % 24,
          m = Math.floor(diff / 6e4) % 60, s = Math.floor(diff / 1e3) % 60;
    num("d").textContent = d; num("h").textContent = h;
    num("m").textContent = m; num("s").textContent = s;
  }
  tick();
  setInterval(tick, 1000);
}

/* ---------- init ---------- */

document.addEventListener("click", function (e) {
  const t = e.target;
  const add = t.closest("[data-add]");
  if (add) { addToCart(add.getAttribute("data-add"), 1); return; }
  const inc = t.closest("[data-inc]");
  if (inc) { const c = getCart(); const l = c.find(i => i.id === inc.getAttribute("data-inc")); setQty(inc.getAttribute("data-inc"), (l ? l.qty : 0) + 1); return; }
  const dec = t.closest("[data-dec]");
  if (dec) { const c = getCart(); const l = c.find(i => i.id === dec.getAttribute("data-dec")); setQty(dec.getAttribute("data-dec"), (l ? l.qty : 0) - 1); return; }
  const rem = t.closest("[data-remove]");
  if (rem) { setQty(rem.getAttribute("data-remove"), 0); return; }
  if (t.closest("#cart-btn")) { openCart(); return; }
  if (t.closest("#cart-close") || t.id === "cart-overlay") { closeCart(); return; }
  if (t.closest("#checkout-btn")) { window.location.href = "cart.html"; return; }
  if (t.closest("#modal-close") || t.id === "modal-overlay") { closeCheckout(); return; }
  const chip = t.closest(".filter-chip");
  if (chip) {
    const params = new URLSearchParams(window.location.search);
    params.set("cat", chip.getAttribute("data-cat"));
    window.location.search = params.toString();
    return;
  }
});

document.addEventListener("keydown", function (e) {
  if (e.key === "Escape") { closeCart(); closeCheckout(); }
});

document.addEventListener("DOMContentLoaded", function () {
  updateCartBadge();
  initCountdown();

  /* Delayed-launch announcement banner: shows site-wide until the visitor
   * dismisses it (remembered in this browser) or until its expiry date,
   * about a month out — whichever comes first. */
  (function () {
    var EXPIRES = new Date("2026-11-23T00:00:00-05:00");
    if (new Date() > EXPIRES) return;
    try { if (localStorage.getItem("bedazzled_banner_dismissed") === "1") return; } catch (e) {}
    var bar = document.querySelector(".shipbar");
    if (!bar) return;
    var b = document.createElement("div");
    b.className = "announce-banner";
    b.setAttribute("role", "note");
    b.innerHTML = "<p><strong>More sparkle is on its way!</strong> New products launch over the coming weeks — a few favorites arrive a little later than the rest. This note disappears after about a month.</p>" +
      '<button type="button" aria-label="Dismiss this announcement">Dismiss</button>';
    bar.insertAdjacentElement("afterend", b);
    b.querySelector("button").addEventListener("click", function () {
      try { localStorage.setItem("bedazzled_banner_dismissed", "1"); } catch (e) {}
      b.remove();
      announce("Announcement dismissed.");
    });
  })();

  // Home page renders
  if (document.getElementById("cat-grid")) {
    document.getElementById("cat-grid").innerHTML = CATEGORIES.map(catTileHtml).join("");
  }
  if (document.getElementById("featured-grid")) {
    renderGrid("featured-grid", PRODUCTS.filter(p => p.status === "available" || ["rhinestone-iphone-case", "milanese-loop-band", "lovevook-dome", "puluz-ring-light", "bt-speaker", "plush-highland-cow"].includes(p.id)).filter(isVisibleProduct).slice(0, 8));
  }
  if (document.getElementById("bundle-grid")) {
    document.getElementById("bundle-grid").innerHTML = BUNDLES.filter(isVisibleBundle).map(b => {
      const items = b.items.map(id => getProduct(id)).filter(Boolean);
      const names = items.map(p => p.name.split("–")[0].trim());
      const reg = items.reduce((s, p) => s + p.regular, 0);
      return '<li class="bundle-card"><h3>' + b.name + "</h3>" +
        "<p>" + b.blurb + "</p>" +
        "<ul>" + names.map(n => "<li>" + n + "</li>").join("") + "</ul>" +
        '<div class="price-row"><span class="price">' + money(b.price) + '</span><span class="price-was">' + money(reg) + "</span></div>" +
        '<a class="btn btn-gold" href="bundles.html#' + b.id + '">View bundle</a></li>';
    }).join("");
  }
  if (document.getElementById("coming-grid")) {
    renderGrid("coming-grid", PRODUCTS.filter(p => p.status === "coming-soon").filter(isVisibleProduct).slice(0, 4));
  }

  // Products page
  if (document.getElementById("product-grid")) {
    const f = currentFilters();
    document.querySelectorAll(".filter-chip").forEach(ch => {
      ch.setAttribute("aria-pressed", ch.getAttribute("data-cat") === f.cat ? "true" : "false");
    });
    const sortSel = document.getElementById("sort-select");
    if (sortSel) {
      sortSel.value = f.sort;
      sortSel.addEventListener("change", () => {
        const params = new URLSearchParams(window.location.search);
        params.set("sort", sortSel.value);
        window.location.search = params.toString();
      });
    }
    const q = document.getElementById("shop-search");
    if (q) {
      q.value = new URLSearchParams(window.location.search).get("q") || "";
      q.addEventListener("input", () => {
        const params = new URLSearchParams(window.location.search);
        if (q.value.trim()) params.set("q", q.value.trim()); else params.delete("q");
        history.replaceState(null, "", "?" + params.toString());
        applyProductFilters();
      });
    }
    applyProductFilters();
  }

  // Header search
  const hs = document.getElementById("header-search");
  if (hs) {
    hs.addEventListener("change", () => {
      if (hs.value.trim()) window.location.href = "products.html?q=" + encodeURIComponent(hs.value.trim());
    });
  }

  // Email signup forms
  document.querySelectorAll(".signup form").forEach(form => {
    form.addEventListener("submit", e => { e.preventDefault(); handleSignup(form); });
  });
});
