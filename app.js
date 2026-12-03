import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const supabase = createClient(
    "https://xcwqbaxwehnhwgmwpfcy.supabase.co",
    "sb_publishable_8pVwUccK0b60Dyuu0W0rXQ_NlyMauVG",
);
const dialog = document.getElementById("shop-dialog");
const form = document.getElementById("shop-form");
const cancelBtn = document.getElementById("cancel-btn");

// Initialize the map (Center of South Africa)
const map = L.map("map").setView([-28.5, 24.7], 5);

L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: "&copy; OpenStreetMap contributors",
}).addTo(map);

// Small safety helper: stops typed text from being treated as HTML
function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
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

    html += "</div>";
    return html;
}

function addShopToMap(shop) {
    L.marker([shop.lat, shop.lng]).addTo(map).bindPopup(buildPopupHtml(shop));
}

// Load all saved shops from the database and show them on the map
async function loadShops() {
    const { data, error } = await supabase.from("shops").select("*");

    if (error) {
        console.error("Could not load shops:", error);
        return;
    }

    data.forEach(addShopToMap);
}

loadShops();

let clickedLocation = null;

// 1. Click on the map: remember where, then open the form
map.on("click", function (e) {
    clickedLocation = e.latlng;
    dialog.showModal();
});

// 2. Submit the form: save to the database, then add the marker
form.addEventListener("submit", async function (event) {
    event.preventDefault(); // stop the page from reloading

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

    addShopToMap(shop);

    form.reset();
    dialog.close();
});

// 3. Cancel button
cancelBtn.addEventListener("click", function () {
    form.reset();
    dialog.close();
});
