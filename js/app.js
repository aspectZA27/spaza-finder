import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const supabase = createClient(
    "https://xcwqbaxwehnhwgmwpfcy.supabase.co",
    "sb_publishable_8pVwUccK0b60Dyuu0W0rXQ_NlyMauVG",
);

// ---------- Page elements ----------
const dialog = document.getElementById("shop-dialog");
const form = document.getElementById("shop-form");
const cancelBtn = document.getElementById("cancel-btn");
const authBtn = document.getElementById("auth-btn");
const authStatus = document.getElementById("auth-status");
const loginDialog = document.getElementById("login-dialog");
const loginForm = document.getElementById("login-form");
const loginEmail = document.getElementById("login-email");
const loginMessage = document.getElementById("login-message");
const loginCancel = document.getElementById("login-cancel");
const googleBtn = document.getElementById("google-btn");
const navTrigger = document.getElementById("navTrigger");
const appHeader = document.getElementById("app-header");
const locateBtn = document.getElementById("locate-btn");
const reportDialog = document.getElementById("report-dialog");
const reportForm = document.getElementById("report-form");
const reportShopName = document.getElementById("report-shop-name");
const reportMessage = document.getElementById("report-message");
const reportCancel = document.getElementById("report-cancel");
const statsEl = document.getElementById("site-stats");

// ---------- Map ----------
// Initialize the map (Center of South Africa)
const map = L.map("map").setView([-28.5, 24.7], 5);

L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    detectRetina: true,
    attribution: "&copy; OpenStreetMap contributors",
}).addTo(map);

// All shop markers live in one layer so we can clear and redraw them
const markersLayer = L.layerGroup().addTo(map);

// Every loaded shop, looked up by its id (used to find a name for the report box)
const shopsById = {};

// Site stats
let shopCount = null;
let visitCount = null;

function renderStats() {
    if (!statsEl) return;

    const parts = [];
    if (shopCount !== null) {
        parts.push(shopCount.toLocaleString("en-ZA") + (shopCount === 1 ? " shop" : " shops"));
    }
    if (visitCount !== null) {
        parts.push(visitCount.toLocaleString("en-ZA") + (visitCount === 1 ? " visitor" : " visitors"));
    }
    statsEl.textContent = parts.join(" · ");
}

// Counts each browser once: a marker in localStorage stops repeat visits adding to the total
async function recordVisit() {
    let seen = false;
    try {
        seen = localStorage.getItem("spaza_counted") === "1";
    } catch (err) {}

    const { data, error } = await supabase.rpc("record_visit", { is_new_visitor: !seen });

    if (error) {
        console.log("Could not update visit count:", error);
        return;
    }

    visitCount = Number(data);
    renderStats();

    if (!seen) {
        try {
            localStorage.setItem("spaza_counter", "1");
        } catch (err) {}
    }
}

recordVisit();

// ---------- Who is logged in ----------
let currentUser = null;

function updateAuthUI() {
    if (currentUser) {
        authStatus.textContent = currentUser.email;
        authBtn.textContent = "Sign out";
    } else {
        authStatus.textContent = "";
        authBtn.textContent = "Sign in";
    }
}

// Runs on page load and whenever someone signs in or out
supabase.auth.onAuthStateChange(function (event, session) {
    currentUser = session ? session.user : null;
    updateAuthUI();

    if (["INITIAL_SESSION", "SIGNED_IN", "SIGNED_OUT"].includes(event)) {
        // setTimeout avoids calling Supabase from inside its own callback
        setTimeout(loadShops, 0);
    }
});

authBtn.addEventListener("click", async function () {
    if (currentUser) {
        await supabase.auth.signOut();
    } else {
        loginMessage.textContent = "";
        loginDialog.showModal();
    }
});

loginForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    loginMessage.textContent = "Sending...";

    const { error } = await supabase.auth.signInWithOtp({
        email: loginEmail.value,
        options: {
            emailRedirectTo: window.location.origin + window.location.pathname,
        },
    });

    if (error) {
        loginMessage.textContent = "Could not send the link: " + error.message;
        return;
    }

    loginMessage.textContent = "Check your email for a sign-in link, then come back here.";
});

loginCancel.addEventListener("click", function () {
    loginForm.reset();
    loginDialog.close();
});

// ---------- Helpers ----------
// Safety helper: stops typed text from being treated as HTML (also safe inside attributes)
function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML.replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function formatTime(value) {
    if (!value) return "";
    const [h, m] = value.split(":").map(Number);
    const suffix = h >= 12 ? "PM" : "AM";
    const hour12 = h % 12 || 12;
    return hour12 + ":" + String(m).padStart(2, "0") + " " + suffix;
}

function buildPopupHtml(shop) {
    let html = '<div class="shop-popup">';
    html += '<h3 class="shop-title">' + escapeHtml(shop.name) + "</h3>";

    if (shop.hours_from && shop.hours_to) {
        html +=
            '<p class="shop-hours"><strong>Hours:</strong> ' +
            formatTime(shop.hours_from) +
            " - " +
            formatTime(shop.hours_to) +
            "</p>";
    }

    if (shop.description) {
        html += '<p class="shop-description"><strong>Sells:</strong> ' + escapeHtml(shop.description) + "</p>";
    }

    // Directions and copy buttons
    const lat = Number(shop.lat).toFixed(6);
    const lng = Number(shop.lng).toFixed(6);

    html += '<div class="popup-actions">';
    html +=
        '<a class="directions-btn" href="https://www.google.com/maps/dir/?api=1&amp;destination=' +
        lat +
        "," +
        lng +
        '" target="_blank" rel="noopener">Directions</a>';
    html += '<button type="button" class="copy-btn" data-coords="' + lat + ", " + lng + '">Copy coordinates</button>';
    html += "</div>";

    if (currentUser && shop.added_by === currentUser.id) {
        // The person who added the shop can remove it
        html +=
            '<button type="button" class="remove-btn" data-id="' + escapeHtml(shop.id) + '">Remove this shop</button>';
    } else {
        // Everyone else can report it
        html +=
            '<button type="button" class="report-btn" data-id="' + escapeHtml(shop.id) + '">Report this shop</button>';
    }

    html += "</div>";
    return html;
}

function addShopToMap(shop) {
    L.marker([shop.lat, shop.lng]).addTo(markersLayer).bindPopup(buildPopupHtml(shop));
}

// ---------- Load shops ----------
// Clears the map and redraws every shop that has not been removed
async function loadShops() {
    const { data, error, count } = await supabase.from("shops").select("*", { count: "exact" }).is("deleted_at", null);

    if (error) {
        console.error("Could not load shops:", error);
        return;
    }

    shopCount = count ?? data.length;
    renderStats();

    markersLayer.clearLayers();
    Object.keys(shopsById).forEach(function (id) {
        delete shopsById[id];
    });

    data.forEach(function (shop) {
        shopsById[shop.id] = shop;
        addShopToMap(shop);
    });
}

// ---------- Report a shop ----------
let reportShopId = null;

function openReportDialog(shopId) {
    // Only signed-in users can report, which makes spam reports much harder
    if (!currentUser) {
        loginMessage.textContent = "Sign in to report a shop.";
        loginDialog.showModal();
        return;
    }

    if (!reportDialog || !reportForm) return;

    reportShopId = shopId;
    const shop = shopsById[shopId];
    reportShopName.textContent = shop ? shop.name : "";
    reportMessage.textContent = "";
    map.closePopup();
    reportDialog.showModal();
}

if (reportForm) {
    reportForm.addEventListener("submit", async function (event) {
        event.preventDefault();

        const sendBtn = reportForm.querySelector('button[type="submit"]');
        sendBtn.disabled = true;
        reportMessage.textContent = "Sending...";

        // reported_by is filled in by the database from the logged-in user
        const { error } = await supabase.from("reports").insert({
            shop_id: reportShopId,
            reason: document.getElementById("report-reason").value,
            details: document.getElementById("report-details").value.trim() || null,
        });

        sendBtn.disabled = false;

        if (error) {
            if (error.code === "23505") {
                // The database allows one report per person per shop
                reportMessage.textContent = "You have already reported this shop. Thank you.";
            } else {
                console.error("Could not send report:", error);
                reportMessage.textContent = "Sorry, the report could not be sent. Please try again.";
            }
            return;
        }

        reportForm.reset();
        reportDialog.close();
        alert("Thank you. Your report has been sent and will be looked at.");
    });
}

if (reportCancel) {
    reportCancel.addEventListener("click", function () {
        reportForm.reset();
        reportDialog.close();
    });
}

// ---------- Popup buttons (remove / report) ----------
// Popups are created fresh each time, so we attach the click handlers when one opens
map.on("popupopen", function (e) {
    const popupEl = e.popup.getElement();
    const removeBtn = popupEl.querySelector(".remove-btn");
    const reportBtn = popupEl.querySelector(".report-btn");
    const copyBtn = popupEl.querySelector(".copy-btn");

    if (copyBtn) {
        copyBtn.addEventListener("click", async function () {
            const original = copyBtn.textContent;

            try {
                await navigator.clipboard.writeText(copyBtn.dataset.coords);
                copyBtn.textContent = "Copied!";
            } catch (err) {
                // If the browser blocks copying, show the text so it can be copied by hand
                window.prompt("copy these coordinates:", copyBtn.dataset.coords);
            }

            setTimeout(function () {
                copyBtn.textContent = original;
            }, 1500);
        });
    }

    if (removeBtn) {
        removeBtn.addEventListener("click", async function () {
            if (!confirm("Remove this shop from the map?")) return;

            const { data, error } = await supabase
                .from("shops")
                .update({ deleted_at: new Date().toISOString() })
                .eq("id", removeBtn.dataset.id)
                .select();

            // If the rules blocked it, there is no error but no rows come back
            if (error || !data || data.length === 0) {
                console.error("Could not remove shop:", error);
                alert("Sorry, that shop could not be removed.");
                return;
            }

            map.closePopup();
            loadShops();
        });
    }

    if (reportBtn) {
        reportBtn.addEventListener("click", function () {
            openReportDialog(reportBtn.dataset.id);
        });
    }
});

// ---------- Add a shop ----------
let clickedLocation = null;

// 1. Click on the map: only logged-in users can add a shop
map.on("click", function (e) {
    if (!currentUser) {
        loginMessage.textContent = "Sign in to add a shop.";
        loginDialog.showModal();
        return;
    }

    clickedLocation = e.latlng;
    dialog.showModal();
});

// 2. Submit the form: save to the database, then redraw the map
form.addEventListener("submit", async function (event) {
    event.preventDefault(); // stop the page from reloading

    // added_by is filled in by the database from the logged-in user
    const shop = {
        name: document.getElementById("shop-name").value,
        hours_from: document.getElementById("shop-hours-from").value,
        hours_to: document.getElementById("shop-hours-to").value,
        description: document.getElementById("shop-description").value,
        lat: clickedLocation.lat,
        lng: clickedLocation.lng,
        address_consent: form.elements["consent"].value === "yes",
    };

    const { error } = await supabase.from("shops").insert(shop);

    if (error) {
        console.error("Could not save shop:", error);
        alert("Sorry, the shop could not be saved. Please try again.");
        return;
    }

    form.reset();
    dialog.close();
    loadShops();
});

// 3. Cancel button
cancelBtn.addEventListener("click", function () {
    form.reset();
    dialog.close();
});

googleBtn.addEventListener("click", async function () {
    const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
            redirectTo: window.location.origin + window.location.pathname,
        },
    });

    if (error) {
        loginMessage.textContent = "Could not start Google sign-in: " + error.message;
    }
});

navTrigger.addEventListener("click", function () {
    appHeader.classList.toggle("app-header");
});

// ---------- Find my location ----------
// The "if (locateBtn)" check means a missing button can never stop the rest of the script
let locationDot = null;
let accuracyCircle = null;

function locateUser() {
    if (locateBtn) locateBtn.disabled = true; // stop double taps while we wait

    // Asks the browser for permission, then zooms to the user's position
    map.locate({
        setView: true,
        maxZoom: 16,
        enableHighAccuracy: true,
        timeout: 10000,
    });
}

map.on("locationfound", function (e) {
    if (locateBtn) locateBtn.disabled = false;

    // Remove the previous dot so repeated taps don't stack markers
    if (locationDot) locationDot.remove();
    if (accuracyCircle) accuracyCircle.remove();

    // e.accuracy is in metres: the real position is somewhere inside this circle
    accuracyCircle = L.circle(e.latlng, {
        radius: e.accuracy,
        color: "#1a73e8",
        weight: 1,
        fillOpacity: 0.1,
        interactive: false, // clicks pass through, so you can still add a shop here
    }).addTo(map);

    locationDot = L.circleMarker(e.latlng, {
        radius: 8,
        color: "#fff",
        weight: 2,
        fillColor: "#1a73e8",
        fillOpacity: 1,
        interactive: false,
    }).addTo(map);
});

map.on("locationerror", function (e) {
    if (locateBtn) locateBtn.disabled = false;

    if (e.code === 1) {
        alert("Location access was blocked. To use this, allow location for this site in your browser settings.");
    } else if (e.code === 2) {
        alert(
            "Your device could not work out where you are. Check that location services are turned on, or try on your phone.",
        );
    } else if (e.code === 3) {
        alert("Finding your location took too long. Please try again.");
    } else {
        alert("Sorry, your location could not be found.");
    }
});

if (locateBtn) {
    locateBtn.addEventListener("click", locateUser);
}

// Returning visitors who already allowed location get zoomed in automatically, with no prompt
if (navigator.permissions) {
    navigator.permissions
        .query({ name: "geolocation" })
        .then(function (result) {
            if (result.state === "granted") locateUser();
        })
        .catch(function () {});
}
