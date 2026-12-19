/* Bedazzled Shop / ASURAE Maria — influencer application form
 * (Mary, Dec 5 2026; built Dec 12 2026.)
 * Same delivery pattern as the reviews form (js/reviews.js): submitting
 * opens the applicant's email app addressed to fabmazingtutorials@gmail.com
 * with the application filled in, so Mary reads every application herself.
 * No backend, no third-party form service.
 * On applying, the applicant gets 10% off sitewide with promo code GLOW
 * (PROMO_CODES in js/app.js); the code is also saved in this browser under
 * the same localStorage key the checkout reads, so it applies on its own.
 */
const INFLUENCER_EMAIL = "fabmazingtutorials@gmail.com";
const INFLUENCER_PROMO_CODE = "GLOW";
const INFLUENCER_PROMO_KEY = "bedazzled_promo_v1"; /* must match PROMO_KEY in js/app.js */
const INFLUENCER_SUCCESS = "Congratulations you just got yourself 10% off site wide. Use promo code GLOW.";

function influencerValidate(v) {
  if (!v.name) return "Please tell us your name.";
  if (!v.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) return "Please enter a valid email address so Mary can reply to you.";
  if (!v.socials) return "Please list your social medias — the platforms and your handles or links.";
  if (!v.howLong) return "Please tell us how long you've been an influencer.";
  if (!v.why) return "Please tell us why you want to be an influencer for ASURAE Maria.";
  return "";
}

function influencerEmail(v) {
  var subject = "Influencer application — " + v.name;
  var body =
    "Influencer application for ASURAE Maria\n\n" +
    "Name: " + v.name + "\n" +
    "Email: " + v.email + "\n\n" +
    "My social medias:\n" + v.socials + "\n\n" +
    "How long I've been an influencer: " + v.howLong + "\n\n" +
    "Why I want to be an influencer for ASURAE Maria:\n" + v.why + "\n\n" +
    "— Sent from the Bedazzled Shop influencer application form.";
  return { subject: subject, body: body };
}

function influencerMailto(v) {
  var e = influencerEmail(v);
  return "mailto:" + INFLUENCER_EMAIL +
    "?subject=" + encodeURIComponent(e.subject) +
    "&body=" + encodeURIComponent(e.body);
}

function initInfluencerForm() {
  var form = document.getElementById("influencer-form");
  if (!form) return;
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var v = {
      name: document.getElementById("inf-name").value.trim(),
      email: document.getElementById("inf-email").value.trim(),
      socials: document.getElementById("inf-socials").value.trim(),
      howLong: document.getElementById("inf-how-long").value.trim(),
      why: document.getElementById("inf-why").value.trim()
    };
    var msg = document.getElementById("inf-msg");
    var problem = influencerValidate(v);
    if (problem) {
      msg.textContent = problem;
      return;
    }
    try { localStorage.setItem(INFLUENCER_PROMO_KEY, INFLUENCER_PROMO_CODE); } catch (err) { /* code still works typed in by hand */ }
    window.location.href = influencerMailto(v);
    msg.textContent = INFLUENCER_SUCCESS +
      " We've saved the code in your browser, so it will be applied at checkout — or type GLOW into the promo code box on the checkout screen." +
      " Your email app should now open with your application addressed to Mary; just press send and she'll read it herself." +
      " One small favor: if you shop with us, we'd love it if you'd post a review and tell people what you think. There's no penalty at all if you don't — the 10% is yours either way.";
    if (typeof announce === "function") announce(INFLUENCER_SUCCESS);
  });
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initInfluencerForm);
  } else {
    initInfluencerForm();
  }
}
