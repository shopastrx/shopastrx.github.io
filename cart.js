const CART_STORAGE_KEY = "astrx-cart";
const ORDER_EMAIL = "edemufanabasi5@gmail.com";
const ORDER_EMAIL_ENDPOINT = "https://formsubmit.co/ajax/" + ORDER_EMAIL;
const PAYSTACK_PAYMENT_PAGE = "https://paystack.shop/pay/astrx";
const WHATSAPP_NUMBER = "2347074451130";
const SHIPPING_CONFIG = window.SHIPPING_CONFIG;
const REMOVED_PRODUCT_IDS = new Set(["pyl", "dirty-flag", "cheetah-swag"]);
const cartItemsElement = document.getElementById("cartItems");
const deliveryCountryElement = document.getElementById("deliveryCountry");
const deliveryStateElement = document.getElementById("deliveryState");
const abujaAreaElement = document.getElementById("abujaArea");
const internationalCountryElement = document.getElementById(
  "internationalCountry",
);
const displayCurrencyElement = document.getElementById("displayCurrency");
const currencyEstimateRow = document.getElementById("currencyEstimateRow");
const currencyEstimateLabel = document.getElementById("currencyEstimateLabel");
const currencyEstimateAmount = document.getElementById("currencyEstimateAmount");
const currencyRateStatus = document.getElementById("currencyRateStatus");
const CURRENT_PRODUCT_PRICES = {
  vision: 38000,
  "vision-sleeveless": 35000,
  dus: 40000,
};
let cart = loadCart();
const exchangeRatesCache = new Map();
let pendingRateCurrency = "";
let rateRequestId = 0;

function money(amount) {
  return "₦" + amount.toLocaleString("en-NG");
}

function formatCurrency(amount, currency) {
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(amount);
}

function getCurrencyEstimate(amount, currency) {
  const cached = exchangeRatesCache.get(currency);
  if (!cached || Date.now() - cached.fetchedAt > 30 * 60 * 1000) return null;
  return {
    amount: amount * cached.rate,
    rate: cached.rate,
    fetchedAt: cached.fetchedAt,
  };
}

function loadCart() {
  try {
    const storedCart = JSON.parse(localStorage.getItem(CART_STORAGE_KEY) || "[]");
    if (!Array.isArray(storedCart)) return [];
    return storedCart.filter(
      (item) =>
        item &&
        typeof item.id === "string" &&
        !REMOVED_PRODUCT_IDS.has(item.id) &&
        typeof item.name === "string" &&
        Number.isSafeInteger(item.price) &&
        item.price >= 0 &&
        Number.isInteger(item.qty) &&
        item.qty > 0 &&
        item.qty <= 99 &&
        typeof item.color === "string" &&
        typeof item.size === "string" &&
        typeof item.img === "string" &&
        item.img.startsWith("images/") &&
        !item.img.includes(".."),
    ).map((item) => ({
      ...item,
      price: CURRENT_PRODUCT_PRICES[item.id] ?? item.price,
    }));
  } catch {
    return [];
  }
}

function saveCart() {
  localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
}

function getCartSubtotal() {
  return cart.reduce((sum, item) => sum + item.price * item.qty, 0);
}

function calculateCheckoutTotal(subtotal, destination, confirmedDeliveryFee = 0) {
  if (!Number.isSafeInteger(subtotal) || subtotal < 0) {
    throw new Error("The cart subtotal is invalid.");
  }
  if (!Number.isSafeInteger(confirmedDeliveryFee) || confirmedDeliveryFee < 0) {
    throw new Error("Enter a valid confirmed delivery fee.");
  }

  let country;
  let area = "";
  if (destination.country === "NG") {
    if (!SHIPPING_CONFIG.stateToZone[destination.state]) {
      throw new Error("Select a valid Nigerian state or FCT.");
    }
    if (destination.state === "FCT") {
      const abujaArea = SHIPPING_CONFIG.abujaAreas[destination.abujaArea];
      if (!abujaArea) throw new Error("Select your Abuja delivery area.");
      area = abujaArea.label;
    }
    country = "Nigeria";
  } else if (destination.country === "INTL") {
    if (!destination.internationalCountry.trim()) {
      throw new Error("Enter your international delivery country.");
    }
    country = destination.internationalCountry.trim();
  } else {
    throw new Error("Select a valid delivery country.");
  }

  const zone = area
    ? `Abuja — ${area}`
    : destination.country === "NG"
      ? destination.state
      : country;
  return {
    subtotal,
    deliveryFee: confirmedDeliveryFee,
    total: subtotal + confirmedDeliveryFee,
    country,
    state: destination.country === "NG" ? destination.state : "",
    area,
    zone,
  };
}

function getCheckoutDestination() {
  return {
    country: deliveryCountryElement.value,
    state: deliveryStateElement.value,
    abujaArea: abujaAreaElement.value,
    internationalCountry: internationalCountryElement.value.trim(),
  };
}

function renderCartItems() {
  cartItemsElement.replaceChildren();

  if (cart.length === 0) {
    const emptyMessage = document.createElement("p");
    emptyMessage.className = "empty-cart";
    emptyMessage.textContent = "Your cart is empty. Go leave a mark.";
    cartItemsElement.appendChild(emptyMessage);
  }

  cart.forEach((item, index) => {
    const row = document.createElement("article");
    row.className = "cart-item";

    const image = document.createElement("img");
    image.src = item.img;
    image.alt = item.name;

    const info = document.createElement("div");
    info.className = "item-info";
    const name = document.createElement("div");
    name.className = "item-name";
    name.textContent = item.name;
    const details = document.createElement("div");
    details.className = "item-meta";
    details.textContent = `${item.size} · ${item.color} · ${money(item.price)}`;

    const bottom = document.createElement("div");
    bottom.className = "item-bottom";
    const quantity = document.createElement("div");
    quantity.className = "quantity";
    const decrease = document.createElement("button");
    decrease.type = "button";
    decrease.textContent = "−";
    decrease.setAttribute("aria-label", `Decrease quantity of ${item.name}`);
    decrease.addEventListener("click", () => changeQuantity(index, -1));
    const quantityValue = document.createElement("span");
    quantityValue.textContent = item.qty;
    const increase = document.createElement("button");
    increase.type = "button";
    increase.textContent = "+";
    increase.setAttribute("aria-label", `Increase quantity of ${item.name}`);
    increase.addEventListener("click", () => changeQuantity(index, 1));
    quantity.append(decrease, quantityValue, increase);

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "remove-btn";
    remove.textContent = "REMOVE";
    remove.addEventListener("click", () => {
      cart.splice(index, 1);
      saveCart();
      renderCart();
    });

    bottom.append(quantity, remove);
    info.append(name, details, bottom);
    row.append(image, info);
    cartItemsElement.appendChild(row);
  });
}

function changeQuantity(index, amount) {
  cart[index].qty += amount;
  if (cart[index].qty <= 0) cart.splice(index, 1);
  saveCart();
  renderCart();
}

function renderTotals() {
  const subtotal = getCartSubtotal();
  document.getElementById("subtotalAmount").textContent = money(subtotal);
  const destination = getCheckoutDestination();
  const hasDestination =
    destination.country === "NG"
      ? Boolean(
          destination.state &&
            (destination.state !== "FCT" || destination.abujaArea),
        )
      : Boolean(destination.internationalCountry);

  if (!hasDestination) {
    document.getElementById("deliveryFeeAmount").textContent =
      "Choose destination";
    document.getElementById("checkoutTotalAmount").textContent = "—";
    currencyEstimateRow.hidden = true;
    currencyRateStatus.hidden = true;
    return;
  }

  const confirmedFeeInput = document.getElementById("confirmedDeliveryFee");
  const confirmedDeliveryFee = Number.parseInt(
    confirmedFeeInput?.value || "0",
    10,
  );
  const validConfirmedFee =
    Number.isSafeInteger(confirmedDeliveryFee) && confirmedDeliveryFee >= 0
      ? confirmedDeliveryFee
      : 0;
  const checkout = calculateCheckoutTotal(
    subtotal,
    destination,
    confirmedFeeInput?.value ? validConfirmedFee : 0,
  );
  document.getElementById("deliveryFeeAmount").textContent =
    confirmedFeeInput?.value && confirmedDeliveryFee >= 0
      ? money(checkout.deliveryFee)
      : "Confirm on WhatsApp";
  document.getElementById("checkoutTotalAmount").textContent = money(
    checkout.total,
  );
  updateCurrencyEstimate(checkout.total);
}

async function updateCurrencyEstimate(ngnTotal) {
  const isInternational = deliveryCountryElement.value === "INTL";
  if (!isInternational) {
    currencyEstimateRow.hidden = true;
    currencyRateStatus.hidden = true;
    return;
  }

  const currency = displayCurrencyElement.value;
  currencyEstimateRow.hidden = false;
  currencyEstimateLabel.textContent = `Approximate total (${currency})`;
  currencyRateStatus.hidden = false;

  if (currency === "NGN") {
    currencyEstimateAmount.textContent = formatCurrency(ngnTotal, "NGN");
    currencyRateStatus.textContent =
      "Displayed in NGN. Payment is collected in NGN.";
    return;
  }

  const cachedEstimate = getCurrencyEstimate(ngnTotal, currency);
  if (cachedEstimate) {
    currencyEstimateAmount.textContent = formatCurrency(
      cachedEstimate.amount,
      currency,
    );
    const updatedAt = new Date(cachedEstimate.fetchedAt).toLocaleString();
    currencyRateStatus.textContent = `Indicative exchange rate updated ${updatedAt}. Payment remains in NGN.`;
    return;
  }

  currencyEstimateAmount.textContent = "Loading exchange rate…";
  currencyRateStatus.textContent =
    "Fetching an indicative exchange rate. Checkout payment remains in NGN.";
  if (pendingRateCurrency === currency) return;

  pendingRateCurrency = currency;
  const requestId = ++rateRequestId;
  try {
    const response = await fetch("https://open.er-api.com/v6/latest/NGN");
    if (!response.ok) throw new Error("Exchange-rate service is unavailable.");
    const data = await response.json();
    const rate = data?.result === "success" ? data.rates?.[currency] : null;
    if (typeof rate !== "number" || !Number.isFinite(rate) || rate <= 0) {
      throw new Error(`A conversion rate for ${currency} is unavailable.`);
    }
    exchangeRatesCache.set(currency, { rate, fetchedAt: Date.now() });
    if (requestId === rateRequestId) renderTotals();
  } catch (error) {
    if (requestId === rateRequestId) {
      currencyEstimateAmount.textContent = "Unavailable";
      currencyRateStatus.textContent = `${error.message} The NGN total is still available for payment.`;
    }
  } finally {
    if (requestId === rateRequestId) pendingRateCurrency = "";
  }
}

function renderCart() {
  document.getElementById("cartCount").textContent = cart.reduce(
    (sum, item) => sum + item.qty,
    0,
  );
  renderCartItems();
  renderTotals();
  document.getElementById("checkoutBtn").disabled = cart.length === 0;
}

function populateDestinationOptions() {
  Object.keys(SHIPPING_CONFIG.stateToZone)
    .sort((a, b) => a.localeCompare(b))
    .forEach((state) => {
      const option = document.createElement("option");
      option.value = state;
      option.textContent =
        state === "FCT"
          ? "FCT (Abuja) — select area"
          : state;
      deliveryStateElement.appendChild(option);
    });
  Object.entries(SHIPPING_CONFIG.abujaAreas).forEach(([areaId, area]) => {
    const option = document.createElement("option");
    option.value = areaId;
    option.textContent = area.label;
    abujaAreaElement.appendChild(option);
  });
}

function updateDestinationFields() {
  const isNigeria = deliveryCountryElement.value === "NG";
  document.getElementById("nigeriaDestinationFields").hidden = !isNigeria;
  document.getElementById("internationalDestinationFields").hidden = isNigeria;
  deliveryStateElement.required = isNigeria;
  const isAbuja = isNigeria && deliveryStateElement.value === "FCT";
  document.getElementById("abujaAreaField").hidden = !isAbuja;
  abujaAreaElement.required = isAbuja;
  if (!isAbuja) abujaAreaElement.value = "";
  internationalCountryElement.required = !isNigeria;
  renderTotals();
}

function formatOrder(checkout) {
  const lines = cart.map(
    (item) =>
      `${item.name} | Size: ${item.size} | Color: ${item.color} | Qty: ${item.qty} | Unit price: ${money(item.price)} | Line total: ${money(item.price * item.qty)}`,
  );
  const destination = checkout.area
    ? `${checkout.area}, ${checkout.state}, ${checkout.country}`
    : checkout.state
      ? `${checkout.state}, ${checkout.country}`
    : checkout.country;
  const currency = displayCurrencyElement.value;
  const estimate =
    checkout.country !== "Nigeria" && currency !== "NGN"
      ? getCurrencyEstimate(checkout.total, currency)
      : null;
  const convertedLine = estimate
    ? `\nApproximate display total: ${formatCurrency(estimate.amount, currency)} (indicative only; payable total remains ${money(checkout.total)})`
    : "";
  return `${lines.join("\n")}\n\nDelivery destination: ${destination}\nShipping zone: ${checkout.zone}\nSubtotal: ${money(checkout.subtotal)}\nDelivery: ${money(checkout.deliveryFee)}\nTotal: ${money(checkout.total)}${convertedLine}`;
}

function formatWhatsAppOrder(checkout, customerName, customerPhone, customerEmail, deliveryAddress) {
  const destination = checkout.area
    ? `${checkout.area}, ${checkout.state}, ${checkout.country}`
    : checkout.state
      ? `${checkout.state}, ${checkout.country}`
      : checkout.country;
  return [
    "Hello ASTRX, I want to confirm the final delivery fee for my order.",
    "",
    `Name: ${customerName}`,
    `Phone: ${customerPhone}`,
    `Email: ${customerEmail}`,
    `Address: ${deliveryAddress}, ${destination}`,
    "",
    formatOrder(checkout),
  ].join("\n");
}

async function submitOrder(event) {
  event.preventDefault();
  if (cart.length === 0) return;

  const status = document.getElementById("checkoutStatus");
  const checkoutButton = document.getElementById("checkoutBtn");
  const destination = getCheckoutDestination();
  let checkout;
  try {
    checkout = calculateCheckoutTotal(getCartSubtotal(), destination);
  } catch (error) {
    status.textContent = error.message;
    return;
  }

  const customerName = document.getElementById("customerName").value.trim();
  const customerPhone = document.getElementById("customerPhone").value.trim();
  const customerEmail = document.getElementById("customerEmail").value.trim();
  const deliveryAddress = document
    .getElementById("deliveryAddress")
    .value.trim();
  const confirmedFeeInput = document.getElementById("confirmedDeliveryFee");
  const confirmedDeliveryFee = Number.parseInt(
    confirmedFeeInput.value || "0",
    10,
  );
  const validConfirmedFee =
    Number.isSafeInteger(confirmedDeliveryFee) && confirmedDeliveryFee >= 0
      ? confirmedDeliveryFee
      : 0;
  checkout = calculateCheckoutTotal(
    getCartSubtotal(),
    destination,
    validConfirmedFee,
  );

  checkoutButton.disabled = true;
  checkoutButton.textContent = "SENDING ORDER...";
  status.textContent = "";
  const whatsappLink = document.getElementById("whatsappLink");
  const deliveryConfirmation = document.getElementById("deliveryConfirmation");
  const deliveryFeeConfirmed = document.getElementById("deliveryFeeConfirmed");
  const paystackLink = document.getElementById("paystackLink");
  const confirmedFeeField = document.getElementById("confirmedFeeField");
  whatsappLink.hidden = true;
  deliveryConfirmation.hidden = true;
  confirmedFeeField.hidden = true;
  deliveryFeeConfirmed.checked = false;
  paystackLink.hidden = true;

  whatsappLink.href =
    `https://wa.me/${WHATSAPP_NUMBER}?text=` +
    encodeURIComponent(
      formatWhatsAppOrder(
        checkout,
        customerName,
        customerPhone,
        customerEmail,
        deliveryAddress,
      ),
    );
  whatsappLink.hidden = false;
  confirmedFeeField.hidden = false;
  deliveryConfirmation.hidden = false;
  status.textContent =
    "WhatsApp is ready for delivery confirmation. The email copy is being sent separately.";
  checkoutButton.disabled = cart.length === 0;
  checkoutButton.textContent = "SEND ORDER & CONFIRM FEE";

  const emailRequest = new AbortController();
  const emailTimeout = window.setTimeout(() => emailRequest.abort(), 12000);
  fetch(ORDER_EMAIL_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      _subject: "New ASTRX order - payment pending",
      customer_name: customerName,
      customer_phone: customerPhone,
      customer_email: customerEmail,
      delivery_address: `${deliveryAddress}, ${checkout.area ? `${checkout.area}, ` : ""}${checkout.state ? `${checkout.state}, ` : ""}${checkout.country}`,
      order: formatOrder(checkout),
    }),
    signal: emailRequest.signal,
  })
    .then((response) => {
      if (!response.ok) throw new Error("The order email could not be sent.");
      status.textContent =
        "Order email sent. Use WhatsApp to confirm the exact delivery fee.";
    })
    .catch((error) => {
      status.textContent =
        error.name === "AbortError"
          ? "The email copy timed out, but WhatsApp confirmation is ready."
          : "The email copy could not be sent, but WhatsApp confirmation is ready.";
    })
    .finally(() => window.clearTimeout(emailTimeout));
}

document.getElementById("paystackLink").href = PAYSTACK_PAYMENT_PAGE;
populateDestinationOptions();
deliveryCountryElement.addEventListener("change", updateDestinationFields);
deliveryStateElement.addEventListener("change", updateDestinationFields);
abujaAreaElement.addEventListener("change", renderTotals);
internationalCountryElement.addEventListener("input", renderTotals);
displayCurrencyElement.addEventListener("change", renderTotals);
document
  .getElementById("confirmedDeliveryFee")
  .addEventListener("input", () => {
    renderTotals();
    document.getElementById("deliveryFeeConfirmed").checked = false;
    document.getElementById("paystackLink").hidden = true;
  });
document
  .getElementById("checkoutForm")
  .addEventListener("submit", submitOrder);
document
  .getElementById("deliveryFeeConfirmed")
  .addEventListener("change", (event) => {
    const confirmedFee = Number.parseInt(
      document.getElementById("confirmedDeliveryFee").value,
      10,
    );
    document.getElementById("paystackLink").hidden =
      !event.target.checked ||
      !Number.isSafeInteger(confirmedFee) ||
      confirmedFee < 0;
  });
renderCart();
