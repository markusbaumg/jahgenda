// The install sheet's platform detection and its stored timing rules (src/lib/install.js, PLAN §5.6 / A5).
// Run: make test (node --test tests/).
import test from "node:test";
import assert from "node:assert/strict";
import { platform, variant, autoAllowed, normalise, iosVersion, AGAIN_DAYS } from "../src/lib/install.js";

const UA = {
  ios18:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1",
  // iOS 26 freezes «OS 18_6» in the user agent; only «Version/26» tells.
  ios26:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1",
  // iPadOS 13+ asks for the desktop site: «Macintosh», told apart from a Mac by its touch points.
  ipad: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15",
  ipadOld:
    "Mozilla/5.0 (iPad; CPU OS 12_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/12.1 Mobile/15E148 Safari/604.1",
  crios:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/138.0.7204.156 Mobile/15E148 Safari/604.1",
  fxios:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/140.0 Mobile/15E148 Safari/605.1.15",
  edgios:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 EdgiOS/138.0.3351.83 Mobile/15E148 Safari/605.1.15",
  instagram:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 389.0.0.29.103 (iPhone15,3; iOS 18_5; de_CH; de; scale=3.00; 1290x2796; 0)",
  fban: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/520.0.0.38.101;FBDV/iPhone15,3;FBMD/iPhone;FBSN/iOS;FBSV/18.5;FBSS/3;FBID/phone;FBLC/de_DE;FBOP/80]",
  // The Google app keeps «Safari/» in its user agent, but cannot add to the home screen.
  gsa: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) GSA/380.0.784 Mobile/15E148 Safari/604.1",
  // A WebView without «Safari/» (an app we do not know by name).
  iosWebView:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148",
  android:
    "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Mobile Safari/537.36",
  androidInstagram:
    "Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP2A.240805.005; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/127.0.6533.103 Mobile Safari/537.36 Instagram 343.0.0.33.101 Android (34/14; 420dpi; 1080x2400; Google/google; Pixel 8; shiba; shiba; de_CH; 628310375)",
  // Instagram's own token is enough, also without the WebView marker.
  androidInstagramNoWv:
    "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.6533.103 Mobile Safari/537.36 Instagram 343.0.0.33.101 Android",
  androidFacebook:
    "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.6533.103 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/480.0.0.55.108;]",
  androidWebView:
    "Mozilla/5.0 (Linux; Android 13; SM-S901B; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/112.0.0.0 Mobile Safari/537.36",
  mac: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36",
  windows:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36 Edg/138.0.0.0",
};

test("platform(): every row of the table in PLAN §5.6", () => {
  const rows = [
    [{ ua: UA.ios18, maxTouchPoints: 5 }, "ios-safari"],
    [{ ua: UA.ios26, maxTouchPoints: 5 }, "ios-safari"],
    [{ ua: UA.ipad, maxTouchPoints: 5 }, "ipad-safari"],
    [{ ua: UA.ipadOld, maxTouchPoints: 5 }, "ipad-safari"],
    [{ ua: UA.crios, maxTouchPoints: 5 }, "ios-other"],
    [{ ua: UA.fxios, maxTouchPoints: 5 }, "ios-other"],
    [{ ua: UA.edgios, maxTouchPoints: 5 }, "ios-other"],
    [{ ua: UA.instagram, maxTouchPoints: 5 }, "inapp"],
    [{ ua: UA.fban, maxTouchPoints: 5 }, "inapp"],
    [{ ua: UA.gsa, maxTouchPoints: 5 }, "inapp"],
    [{ ua: UA.iosWebView, maxTouchPoints: 5 }, "inapp"],
    [{ ua: UA.android, maxTouchPoints: 5 }, "android-manual"],
    [{ ua: UA.android, maxTouchPoints: 5, prompt: true }, "android-prompt"],
    [{ ua: UA.androidInstagram, maxTouchPoints: 5 }, "inapp"],
    [{ ua: UA.androidInstagramNoWv, maxTouchPoints: 5, prompt: true }, "inapp"],
    [{ ua: UA.androidFacebook, maxTouchPoints: 5 }, "inapp"],
    [{ ua: UA.androidWebView, maxTouchPoints: 5 }, "inapp"],
    [{ ua: UA.mac }, "none"],
    // A Mac (no touch) with Safari's «Macintosh … Version/» is not an iPad.
    [{ ua: UA.ipad, maxTouchPoints: 0 }, "none"],
    [{ ua: UA.windows, prompt: true }, "desktop-prompt"],
    [{ ua: UA.windows }, "none"],
    [{}, "none"],
  ];
  for (const [env, want] of rows) assert.equal(platform(env), want, `${want}: ${env.ua}`);
});

test("standalone wins over everything: no pill, no sheet in the installed app", () => {
  for (const ua of [UA.ios26, UA.ipad, UA.android, UA.windows, UA.instagram])
    assert.equal(platform({ ua, standalone: true, maxTouchPoints: 5, prompt: true }), "standalone");
});

test("variant(): iOS 26 from «Version/26», the device, the system of an in-app browser", () => {
  assert.equal(iosVersion(UA.ios26), 26);
  assert.equal(iosVersion(UA.ios18), 18);
  assert.equal(iosVersion(UA.instagram), 18); // no «Version/»: «OS 18_5»
  assert.equal(iosVersion(UA.android), 0);
  assert.deepEqual(variant({ ua: UA.ios26, maxTouchPoints: 5 }), {
    kind: "ios-safari",
    os: "ios",
    device: "iPhone",
    ios26: true,
  });
  assert.equal(variant({ ua: UA.ios18, maxTouchPoints: 5 }).ios26, false);
  assert.equal(variant({ ua: UA.ipad, maxTouchPoints: 5 }).device, "iPad");
  // In-app wording follows the system: «In Safari öffnen» on iPhone, «⋮ → In Chrome öffnen» on Android.
  assert.equal(variant({ ua: UA.instagram, maxTouchPoints: 5 }).os, "ios");
  assert.equal(variant({ ua: UA.androidInstagram, maxTouchPoints: 5 }).os, "android");
  assert.equal(variant({ ua: UA.androidInstagram, maxTouchPoints: 5 }).ios26, false);
});

test("autoAllowed(): first visit yes; once more after 3 days; never after «Verstanden» or a second time", () => {
  const now = Date.UTC(2026, 11, 1, 12);
  const day = 86400e3;
  assert.equal(autoAllowed(null, now), true);
  assert.equal(autoAllowed({}, now), true);
  assert.equal(autoAllowed("forever", now), true); // an old sticker value means nothing here
  assert.equal(autoAllowed({ auto: 1, last: now - day }, now), false);
  assert.equal(autoAllowed({ auto: 1, last: now - AGAIN_DAYS * day + 1000 }, now), false);
  assert.equal(autoAllowed({ auto: 1, last: now - AGAIN_DAYS * day }, now), true);
  assert.equal(autoAllowed({ auto: 2, last: now - 30 * day }, now), false);
  assert.equal(autoAllowed({ auto: 0, done: true }, now), false);
  assert.deepEqual(normalise({ auto: "1", last: "5", done: "yes" }), { auto: 1, last: 5, done: false });
});
