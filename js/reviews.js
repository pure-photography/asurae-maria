/* Bedazzled Shop — customer reviews
 * Approved reviews live in js/reviews.json, keyed by product id:
 *   { "custom-photo-case": [ { "name": "Dana", "stars": 5, "text": "Beautiful!", "date": "2026-11-24" } ] }
 * Mary adds a review by adding an entry to reviews.json and redeploying.
 * Nothing here publishes itself: the "Write a review" form opens the
 * customer's email app addressed to fabmazingtutorials@gmail.com, so Mary
 * reads and approves every review before it appears. No fake reviews —
 * a product with no entries shows "No reviews yet — be the first to
 * review this item."
 */
const REVIEWS_EMAIL = "fabmazingtutorials@gmail.com";

function reviewStarsText(n) {
  var s = Math.max(1, Math.min(5, parseInt(n, 10) || 5));
  return "★".repeat(s) + "☆".repeat(5 - s);
}

function reviewItemEl(r) {
  var li = document.createElement("li");
  li.className = "review-item";
  var stars = document.createElement("p");
  stars.className = "review-stars";
  var visual = document.createElement("span");
  visual.setAttribute("aria-hidden", "true");
  visual.textContent = reviewStarsText(r.stars);
  var sr = document.createElement("span");
  sr.className = "sr-only";
  sr.textContent = (parseInt(r.stars, 10) || 5) + " out of 5 stars";
  stars.appendChild(visual);
  stars.appendChild(sr);
  var meta = document.createElement("p");
  meta.className = "review-meta";
  var who = document.createElement("strong");
  who.textContent = r.name || "A customer";
  meta.appendChild(who);
  if (r.date) meta.appendChild(document.createTextNode(" — " + r.date));
  var text = document.createElement("p");
  text.className = "review-text";
  text.textContent = r.text || "";
  li.appendChild(stars);
  li.appendChild(meta);
  li.appendChild(text);
  return li;
}

function renderReviews(items) {
  var list = document.getElementById("reviews-list");
  var summary = document.getElementById("reviews-summary");
  if (!list || !summary) return;
  list.innerHTML = "";
  if (!items.length) {
    summary.textContent = "No reviews yet — be the first to review this item.";
    return;
  }
  var avg = items.reduce(function (s, r) { return s + (parseInt(r.stars, 10) || 5); }, 0) / items.length;
  summary.textContent = avg.toFixed(1) + " out of 5 stars — based on " + items.length + (items.length === 1 ? " review" : " reviews") + ".";
  var ul = document.createElement("ul");
  ul.className = "review-list";
  items.forEach(function (r) { ul.appendChild(reviewItemEl(r)); });
  list.appendChild(ul);
}

function initReviews(productId, productName) {
  var section = document.getElementById("reviews-section");
  if (!section) return;
  section.hidden = false;
  fetch("js/reviews.json", { cache: "no-store" })
    .then(function (res) { if (!res.ok) throw new Error("no reviews file"); return res.json(); })
    .then(function (data) { renderReviews((data && data[productId]) || []); })
    .catch(function () { renderReviews([]); });

  var form = document.getElementById("review-form");
  if (form) {
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var name = document.getElementById("rv-name").value.trim();
      var stars = document.getElementById("rv-stars").value;
      var text = document.getElementById("rv-text").value.trim();
      var msg = document.getElementById("rv-msg");
      if (!name || !stars || !text) {
        msg.textContent = "Please fill in your name, a star rating, and your review.";
        return;
      }
      var subject = "Review for " + productName;
      var body = "Product: " + productName + "\nYour name: " + name + "\nStar rating: " + stars + " out of 5\n\nReview:\n" + text + "\n\n— Sent from the Bedazzled Shop review form. Reviews appear on the site only after Mary approves them.";
      window.location.href = "mailto:" + REVIEWS_EMAIL + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
      msg.textContent = "Thank you! Your email app should now open with your review addressed to Mary. It will appear on this page once she approves it.";
      if (typeof announce === "function") announce("Your review email is ready to send to Mary.");
    });
  }
}
