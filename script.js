(() => {
    "use strict";
    const PHONE = "923332357763";
    const GOOGLE_CLIENT_ID = "533997798942-iad9hihvt28tb08tb2gudngogjfgkpi3.apps.googleusercontent.com"; // Paste your Google OAuth Web client ID here.
    const products = {
        baggy: {
            name: "Baggy Pants",
            price: 1750,
            category: "DENVAR · Relaxed denim",
            description:
                "Relaxed, wide-leg denim made for everyday comfort. Choose the light blue or dark blue wash and see every detail from front to back.",
            image: "img/dark-blue-baggy-front.jpg",
            gallery: [],
            alt: [],
            variants: [
                {
                    id: "dark",
                    name: "Dark Blue",
                    hex: "#20314d",
                    image: "img/dark-blue-baggy-front.jpg",
                    stock: 20,
                    gallery: [
                        "img/dark-blue-baggy-front.jpg",
                        "img/dark-blue-baggy-back.jpg",
                        "img/dark-blue-baggy-with-human.jpg",
                    ],
                    alt: [
                        "Front of dark blue DENVAR Baggy Pants",
                        "Back of dark blue DENVAR Baggy Pants",
                        "Model wearing dark blue DENVAR Baggy Pants",
                    ],
                },
                {
                    id: "light",
                    name: "Light Blue",
                    hex: "#a9bbd0",
                    image: "img/light-blue-baggy-jeans-front.jpg",
                    stock: 20,
                    gallery: [
                        "img/light-blue-baggy-jeans-front.jpg",
                        "img/light-blue-baggy-jeans-back-matched.png",
                        "img/light-blue-baggy-jeans-with-human.jpg",
                    ],
                    alt: [
                        "Front of light blue DENVAR Baggy Pants",
                        "Back of light blue DENVAR Baggy Pants",
                        "Model wearing light blue DENVAR Baggy Pants",
                    ],
                },
            ],
        },
    };
    const accountKey = "omek_accounts_v1";
    const cartKey = "omek_cart_v1";
    let authMode = "signin";
    let pendingCheckout = false;
    let toastTimer;
    let googleScriptPromise;
    let googleButtonRendered = false;
    let detailQuantity = 1;
    let detailVariantId = null;

    const $ = (selector) => document.querySelector(selector);
    const authOverlay = $("#authOverlay");
    const cartOverlay = $("#cartOverlay");
    const authMessage = $("#authMessage");
    const cartMessage = $("#cartMessage");

    function readJSON(key, fallback) {
        try {
            const value = localStorage.getItem(key);
            return value ? JSON.parse(value) : fallback;
        } catch (error) {
            console.error("Could not read DENVAR browser storage.", error);
            return fallback;
        }
    }

    function currentUser() {
        return readJSON("omek_current_user_v1", null);
    }

    function showToast(message) {
        const toast = $("#toast");
        toast.textContent = message;
        toast.classList.add("show");
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => toast.classList.remove("show"), 2800);
    }

    function openOverlay(overlay) {
        overlay.classList.add("open");
        document.body.classList.add("modal-open");
        const focusable = overlay.querySelector("input, button");
        if (focusable) focusable.focus();
    }

    function closeOverlay(overlay) {
        overlay.classList.remove("open");
        if (!document.querySelector(".overlay.open")) document.body.classList.remove("modal-open");
    }

    function setAuthMode(mode) {
        authMode = mode;
        const signup = mode === "signup";
        $("#authTitle").textContent = signup ? "Join the little things." : "Welcome back.";
        $("#authIntro").textContent = signup
            ? "Create your DENVAR account to keep your bag close."
            : "Sign in to your DENVAR account to continue.";
        $("#nameField").hidden = !signup;
        $("#fullName").required = signup;
        $("#password").autocomplete = signup ? "new-password" : "current-password";
        $("#authSubmit").textContent = signup ? "Create account" : "Sign in";
        $("#switchPrompt").textContent = signup ? "Already with us?" : "New to DENVAR?";
        $("#switchMode").textContent = signup ? "Sign in" : "Create an account";
        authMessage.textContent = "";
    }

    function updateAccountButton() {
        const user = currentUser();
        $("#accountButton").textContent = user ? "Hi, " + user.name.split(/\s+/)[0] : "Sign in";
    }

    function getCart() {
        const saved = readJSON(cartKey, {});
        const cart = saved && typeof saved === "object" ? { ...saved } : {};
        if (cart.baggy && !cart["baggy:dark"]) cart["baggy:dark"] = cart.baggy;
        delete cart.baggy;
        Object.keys(cart).forEach((key) => {
            if (!getCartProduct(key)) delete cart[key];
        });
        return cart;
    }

    function saveCart(cart) {
        try {
            localStorage.setItem(cartKey, JSON.stringify(cart));
            renderCart();
        } catch (error) {
            console.error("Could not save your DENVAR bag.", error);
            showToast("Your bag could not be saved in this browser.");
        }
    }

    function formatPrice(price) {
        return "PKR " + price.toLocaleString("en-PK");
    }

    function getCartProduct(key) {
        const [id, variantId] = key.split(":");
        const product = products[id];
        if (!product) return null;
        if (!product.variants) return { ...product, key, stock: product.stock };
        const variant = product.variants.find((option) => option.id === variantId);
        if (!variant) return null;
        return {
            ...product,
            key,
            name: product.name + " — " + variant.name,
            image: variant.image,
            stock: variant.stock,
            variant,
        };
    }

    function renderProductDetail(id) {
        const product = products[id];
        if (!product) return;
        detailQuantity = 1;
        const hasVariants = Boolean(product.variants);
        const selectedVariant = hasVariants ? product.variants[0] : null;
        detailVariantId = selectedVariant ? selectedVariant.id : null;
        const gallery = selectedVariant ? selectedVariant.gallery : product.gallery || [];
        const galleryAlt = selectedVariant ? selectedVariant.alt : product.alt;
        const mainImage = selectedVariant ? selectedVariant.image : gallery[0];
        const mainAlt = galleryAlt[0];
        const view = $("#productDetail");
        const thumbnails = gallery
            .map(
                (image, index) =>
                    `<button class="detail-thumb${index === 0 ? " active" : ""}" type="button" data-gallery-index="${index}" aria-label="${galleryAlt[index]}"><img src="${image}" alt=""></button>`
            )
            .join("");
        const variants = hasVariants
            ? `<div class="variant-selector"><div class="variant-label">Wash: <b id="selectedVariantName">${selectedVariant.name}</b></div><div class="variant-swatches" role="group" aria-label="Choose a denim wash">${product.variants.map((variant, index) => `<button class="variant-swatch" type="button" data-variant="${variant.id}" title="${variant.name}" aria-label="${variant.name}" aria-pressed="${index === 0}"><span style="background:${variant.hex}"></span></button>`).join("")}</div></div>`
            : "";
        const stock = selectedVariant ? selectedVariant.stock : product.stock;
        view.innerHTML = `
          <button class="detail-back" id="detailBack" type="button"><span aria-hidden="true">←</span> Back to collection</button>
          <div class="detail-grid">
            <div class="detail-gallery">
              <img class="detail-main-image" id="detailMainImage" src="${mainImage}" alt="${mainAlt}">
              ${gallery.length ? `<div class="detail-thumbnails" id="detailThumbnails" aria-label="Product photos">${thumbnails}</div>` : ""}
            </div>
            <div class="detail-copy">
              <div class="eyebrow">${product.category}</div>
              <h1>${product.name}</h1>
              
              <div class="detail-price">${formatPrice(product.price)}</div>
              <div class="detail-tax">Price in Pakistani Rupees · taxes included</div>
              <div class="detail-stock"><span class="stock-dot" aria-hidden="true"></span><span id="detailStockLabel">${stock} in stock · Ready to order</span></div>
              <p class="detail-description">${product.description}</p>
              ${variants}
              <div class="detail-points">
                <div class="detail-point"><b>In stock</b><span id="detailStockPoint">${stock} pieces available</span></div>
                <div class="detail-point"><b>Need a hand?</b><a href="https://wa.me/${PHONE}" target="_blank" rel="noopener noreferrer">Chat with DENVAR ↗</a></div>
              </div>
              <div class="quantity-picker" aria-label="Choose quantity">
                <button id="detailMinus" type="button" aria-label="Decrease quantity">−</button>
                <span id="detailQuantity" aria-live="polite">1</span>
                <button id="detailPlus" type="button" aria-label="Increase quantity">+</button>
              </div>
              <div class="detail-actions">
                <button class="button" id="detailAdd" type="button">Add to bag</button>
                <button class="button button-outline" id="detailBuy" type="button">Buy now ↗</button>
              </div>
              <p class="detail-hint">Questions before ordering? Call <a href="tel:+${PHONE}">+92 333 2357763</a> or message us on WhatsApp.</p>
            </div>
          </div>`;
        view.hidden = false;
        $("#storefront").hidden = true;
        document.title = product.name + " — DENVAR";
        $("#detailBack").addEventListener("click", showCollection);
        $("#detailMinus").addEventListener("click", () => updateDetailQuantity(id, -1));
        $("#detailPlus").addEventListener("click", () => updateDetailQuantity(id, 1));
        $("#detailAdd").addEventListener("click", () => addProductToCart(getDetailCartKey(id), detailQuantity));
        $("#detailBuy").addEventListener("click", () => buyProductNow(getDetailCartKey(id), detailQuantity));
        view.querySelectorAll("[data-variant]").forEach((button) =>
            button.addEventListener("click", () => {
                selectProductVariant(id, button.dataset.variant);
            })
        );
        $("#detailThumbnails").addEventListener("click", (event) => {
            const button = event.target.closest("[data-gallery-index]");
            if (!button) return;
            const currentVariant = product.variants.find((variant) => variant.id === detailVariantId);
            const currentGallery = currentVariant ? currentVariant.gallery : product.gallery;
            const currentAlt = currentVariant ? currentVariant.alt : product.alt;
            const index = Number(button.dataset.galleryIndex);
            $("#detailMainImage").src = currentGallery[index];
            $("#detailMainImage").alt = currentAlt[index];
            $("#detailThumbnails").querySelectorAll(".detail-thumb").forEach((thumb) => thumb.classList.remove("active"));
            button.classList.add("active");
        });
        window.scrollTo({ top: 0, behavior: "smooth" });
    }

    function getDetailCartKey(id) {
        return products[id].variants ? id + ":" + detailVariantId : id;
    }

    function selectProductVariant(id, variantId) {
        const product = products[id];
        const variant = product.variants.find((option) => option.id === variantId);
        if (!variant) return;
        detailVariantId = variant.id;
        $("#detailMainImage").src = variant.image;
        $("#detailMainImage").alt = variant.alt[0];
        $("#selectedVariantName").textContent = variant.name;
        $("#detailStockLabel").textContent = variant.stock + " in stock · Ready to order";
        $("#detailStockPoint").textContent = variant.stock + " " + variant.name + " pieces available";
        $("#detailThumbnails").innerHTML = variant.gallery
            .map(
                (image, index) =>
                    `<button class="detail-thumb${index === 0 ? " active" : ""}" type="button" data-gallery-index="${index}" aria-label="${variant.alt[index]}"><img src="${image}" alt=""></button>`
            )
            .join("");
        $("#productDetail").querySelectorAll(".variant-swatch").forEach((button) => {
            button.setAttribute("aria-pressed", String(button.dataset.variant === variant.id));
        });
    }

    function updateDetailQuantity(id, delta) {
        const cart = getCart();
        const nextQuantity = detailQuantity + delta;
        if (nextQuantity < 1) return;
        const item = getCartProduct(getDetailCartKey(id));
        if (!item) return;
        if ((cart[getDetailCartKey(id)] || 0) + nextQuantity > item.stock) {
            showToast("Only " + item.stock + " " + item.name + " in stock.");
            return;
        }
        detailQuantity = nextQuantity;
        $("#detailQuantity").textContent = String(detailQuantity);
    }

    function addProductToCart(id, quantity) {
        const cart = getCart();
        const item = getCartProduct(id);
        if (!item) {
            showToast("That product option is unavailable.");
            return false;
        }
        if ((cart[id] || 0) + quantity > item.stock) {
            showToast("Only " + item.stock + " " + item.name + " in stock.");
            return false;
        }
        cart[id] = (cart[id] || 0) + quantity;
        saveCart(cart);
        showToast(item.name + " added to your bag.");
        return true;
    }

    function buyProductNow(id, quantity) {
        if (!addProductToCart(id, quantity)) return;
        renderCart();
        openOverlay(cartOverlay);
        continueCheckout();
    }

    function showCollection() {
        if (location.hash !== "#shop") {
            history.pushState({}, "", "#shop");
        }
        routeFromHash();
        $("#shop").scrollIntoView({ behavior: "smooth" });
    }

    function routeFromHash() {
        const match = location.hash.match(/^#product\/(baggy)$/);
        if (match) {
            renderProductDetail(match[1]);
            return;
        }
        $("#productDetail").hidden = true;
        $("#storefront").hidden = false;
        document.title = "DENVAR — Wear the difference";
    }

    function renderCart() {
        const cart = getCart();
        const entries = Object.entries(cart)
            .map(([key, quantity]) => ({
                key,
                quantity,
                product: getCartProduct(key),
            }))
            .filter((entry) => entry.product && Number.isInteger(entry.quantity) && entry.quantity > 0);
        const count = entries.reduce((sum, entry) => sum + entry.quantity, 0);
        $("#bagCount").textContent = String(count);
        $("#bagCount").setAttribute("aria-label", count + " items in bag");
        const container = $("#cartItems");
        container.replaceChildren();
        if (!entries.length) {
            const empty = document.createElement("p");
            empty.className = "empty-cart";
            empty.textContent = "Your bag is waiting for something lovely. Have a look at the collection.";
            container.appendChild(empty);
        }
        let total = 0;
        entries.forEach(({ key, quantity, product }) => {
            total += product.price * quantity;
            const row = document.createElement("div");
            row.className = "cart-item";
            const image = document.createElement("img");
            image.src = product.image;
            image.alt = product.name;
            const details = document.createElement("div");
            const title = document.createElement("h3");
            title.textContent = product.name;
            const price = document.createElement("p");
            price.textContent = formatPrice(product.price);
            const controls = document.createElement("div");
            controls.className = "quantity";
            const minus = document.createElement("button");
            minus.type = "button";
            minus.textContent = "−";
            minus.setAttribute("aria-label", "Remove one " + product.name);
            minus.addEventListener("click", () => changeQuantity(key, -1));
            const number = document.createElement("span");
            number.textContent = String(quantity);
            const plus = document.createElement("button");
            plus.type = "button";
            plus.textContent = "+";
            plus.setAttribute("aria-label", "Add one " + product.name);
            plus.addEventListener("click", () => changeQuantity(key, 1));
            const remove = document.createElement("button");
            remove.type = "button";
            remove.className = "remove-item";
            remove.textContent = "Remove";
            remove.addEventListener("click", () => {
                const next = getCart();
                delete next[key];
                saveCart(next);
            });
            controls.append(minus, number, plus, remove);
            details.append(title, price, controls);
            row.append(image, details);
            container.appendChild(row);
        });
        $("#cartTotal").hidden = !entries.length;
        if (!entries.length) $("#checkoutForm").hidden = true;
        $("#checkoutButton").hidden = !entries.length || !$("#checkoutForm").hidden;
        $("#totalPrice").textContent = formatPrice(total);
    }

    function changeQuantity(id, delta) {
        const cart = getCart();
        const item = getCartProduct(id);
        if (!item) return;
        const nextQuantity = (cart[id] || 0) + delta;
        if (nextQuantity > item.stock) {
            showToast("Only " + item.stock + " " + item.name + " in stock.");
            return;
        }
        if (nextQuantity < 1) delete cart[id];
        else cart[id] = nextQuantity;
        saveCart(cart);
    }

    function showAuth(checkoutAfterLogin) {
        pendingCheckout = false;
        setAuthMode("signin");
        openOverlay(authOverlay);
        setupGoogleButton();
    }

    function continueCheckout() {
        renderCart();
        if (!Object.keys(getCart()).length) return;
        const user = currentUser();
        if (user && !$("#orderName").value) $("#orderName").value = user.name;
        $("#checkoutForm").hidden = false;
        $("#checkoutButton").hidden = true;
        $("#orderName").focus();
    }

    async function submitOrder(event) {
        event.preventDefault();
        const entries = Object.entries(getCart())
            .map(([key, quantity]) => ({ quantity, product: getCartProduct(key) }))
            .filter((e) => e.product && Number.isInteger(e.quantity) && e.quantity > 0);
        if (!entries.length) return;
        const phone = $("#orderPhone").value.replace(/[\s-]/g, "");
        if (!/^(\+92|0)?3\d{9}$/.test(phone)) {
            cartMessage.textContent = "Enter a valid Pakistani mobile number, like 0333 1234567.";
            return;
        }
        if (["localhost", "127.0.0.1"].includes(window.location.hostname)) {
            cartMessage.textContent =
                "This is a local preview, so Netlify can't receive the order yet. Deploy the site and enable the DENVAR order email notification, or contact us on WhatsApp at +92 333 2357763.";
            return;
        }
        cartMessage.textContent = "";
        const total = entries.reduce((sum, e) => sum + e.product.price * e.quantity, 0);
        const lines = entries.map(
            (e) => "• " + e.product.name + " × " + e.quantity + " — " + formatPrice(e.product.price * e.quantity)
        );
        const form = $("#checkoutForm");
        const submit = form.querySelector('button[type="submit"]');
        $("#orderSummary").value = lines.join("\n");
        $("#orderTotal").value = formatPrice(total);
        submit.disabled = true;
        try {
            const formData = new URLSearchParams();
            new FormData(form).forEach((value, key) => formData.append(key, String(value)));
            const response = await fetch("/", {
                method: "POST",
                headers: { "Content-Type": "application/x-www-form-urlencoded" },
                body: formData.toString(),
            });
            if (!response.ok) throw new Error("The order form could not be submitted.");
            saveCart({});
            form.reset();
            closeOverlay(cartOverlay);
            showToast("Order submitted. DENVAR will contact you to confirm.");
        } catch (error) {
            console.error("Could not submit the DENVAR order form.", error);
            cartMessage.textContent =
                "We couldn't submit your order. Please try again or contact us on WhatsApp at +92 333 2357763.";
        } finally {
            submit.disabled = false;
        }
    }

    async function hashPassword(password) {
        if (!window.crypto || !window.crypto.subtle) {
            throw new Error("Secure password hashing is unavailable. Please open this site on HTTPS or localhost.");
        }
        const bytes = new TextEncoder().encode(password);
        const digest = await window.crypto.subtle.digest("SHA-256", bytes);
        return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
    }

    function loadGoogleIdentityServices() {
        if (window.google && window.google.accounts && window.google.accounts.id) {
            return Promise.resolve();
        }
        if (!googleScriptPromise) {
            googleScriptPromise = new Promise((resolve, reject) => {
                const script = document.createElement("script");
                script.src = "https://accounts.google.com/gsi/client";
                script.async = true;
                script.defer = true;
                script.onload = resolve;
                script.onerror = () =>
                    reject(new Error("Google sign-in could not load. Check your internet connection and try again."));
                document.head.appendChild(script);
            });
        }
        return googleScriptPromise;
    }

    async function setupGoogleButton() {
        if (!GOOGLE_CLIENT_ID || googleButtonRendered) return;
        try {
            await loadGoogleIdentityServices();
            const button = $("#googleButton");
            window.google.accounts.id.initialize({
                client_id: GOOGLE_CLIENT_ID,
                callback: handleGoogleCredential,
            });
            window.google.accounts.id.renderButton(button, {
                type: "standard",
                theme: "outline",
                size: "large",
                text: "continue_with",
                shape: "rectangular",
                width: Math.min(400, Math.floor(button.clientWidth)),
            });
            googleButtonRendered = true;
        } catch (error) {
            authMessage.textContent = error.message || "Google sign-in could not be started.";
        }
    }

    function decodeGoogleCredential(credential) {
        const payload = credential.split(".")[1];
        if (!payload) throw new Error("Google returned an invalid sign-in response.");
        const base64 = payload.replace(/-/g, "+").replace(/_/g, "/");
        const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
        const bytes = Uint8Array.from(atob(padded), (character) => character.charCodeAt(0));
        return JSON.parse(new TextDecoder().decode(bytes));
    }

    async function handleGoogleCredential(response) {
        try {
            const profile = decodeGoogleCredential(response.credential);
            if (profile.aud !== GOOGLE_CLIENT_ID || profile.email_verified !== true || !profile.email) {
                throw new Error("Google could not verify this account for DENVAR.");
            }
            const name =
                typeof profile.name === "string" && profile.name.trim()
                    ? profile.name.trim()
                    : profile.email.split("@")[0];
            localStorage.setItem(
                "omek_current_user_v1",
                JSON.stringify({
                    name,
                    email: profile.email.toLowerCase(),
                    provider: "google",
                })
            );
            updateAccountButton();
            closeOverlay(authOverlay);
            showToast("Welcome to DENVAR, " + name.split(/\s+/)[0] + "!");
            if (pendingCheckout) {
                pendingCheckout = false;
                openOverlay(cartOverlay);
                continueCheckout();
            }
        } catch (error) {
            authMessage.textContent = error.message || "Google sign-in could not be completed.";
        }
    }

    $("#accountButton").addEventListener("click", () => {
        if (currentUser()) {
            if (!confirm("Sign out of DENVAR?")) return;
            try {
                localStorage.removeItem("omek_current_user_v1");
            } catch (error) {
                console.error("Could not sign out.", error);
                showToast("Sign out could not be completed.");
                return;
            }
            updateAccountButton();
            showToast("You’ve signed out.");
        } else showAuth(false);
    });

    document.querySelectorAll("[data-product-view]").forEach((button) =>
        button.addEventListener("click", () => {
            const id = button.dataset.productView;
            history.pushState({ product: id }, "", "#product/" + id);
            routeFromHash();
        })
    );

    window.addEventListener("popstate", routeFromHash);
    window.addEventListener("hashchange", routeFromHash);

    $("#switchMode").addEventListener("click", () => setAuthMode(authMode === "signin" ? "signup" : "signin"));
    $("#authForm").addEventListener("submit", async (event) => {
        event.preventDefault();
        authMessage.classList.remove("success");
        authMessage.textContent = "";
        const email = $("#email").value.trim().toLowerCase();
        const password = $("#password").value;
        const name = $("#fullName").value.trim();
        const submit = $("#authSubmit");
        submit.disabled = true;
        try {
            const accounts = readJSON(accountKey, {});
            if (authMode === "signup") {
                if (!name) throw new Error("Please enter your name.");
                if (accounts[email]) throw new Error("An account with this email already exists. Please sign in.");
                const passwordHash = await hashPassword(email + ":" + password);
                accounts[email] = { name, passwordHash };
                localStorage.setItem(accountKey, JSON.stringify(accounts));
                setAuthMode("signin");
                authMessage.textContent = "Account created. You can now sign in with this email and password.";
                authMessage.classList.add("success");
                $("#email").value = email;
                $("#password").value = "";
                return;
            }
            const account = accounts[email];
            if (!account || account.passwordHash !== (await hashPassword(email + ":" + password))) {
                throw new Error(
                    "That email and password don’t match a DENVAR account. Create an account first if you’re new."
                );
            }
            localStorage.setItem("omek_current_user_v1", JSON.stringify({ name: account.name, email }));
            updateAccountButton();
            closeOverlay(authOverlay);
            showToast("Welcome to DENVAR, " + account.name.split(/\s+/)[0] + "!");
            if (pendingCheckout) {
                pendingCheckout = false;
                openOverlay(cartOverlay);
                continueCheckout();
            }
        } catch (error) {
            authMessage.textContent = error.message || "We couldn’t complete that request. Please try again.";
        } finally {
            submit.disabled = false;
        }
    });

    document.querySelectorAll("[data-add]").forEach((button) => {
        button.addEventListener("click", () => {
            addProductToCart(button.dataset.add, 1);
        });
    });
    $("#openCart").addEventListener("click", () => {
        renderCart();
        openOverlay(cartOverlay);
    });
    $("#checkoutButton").addEventListener("click", continueCheckout);
    $("#checkoutForm").addEventListener("submit", submitOrder);
    document.querySelectorAll("[data-close]").forEach((button) =>
        button.addEventListener("click", () => {
            closeOverlay(button.closest(".overlay"));
        })
    );
    document.querySelectorAll(".overlay").forEach((overlay) =>
        overlay.addEventListener("click", (event) => {
            if (event.target === overlay) closeOverlay(overlay);
        })
    );
    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape") document.querySelectorAll(".overlay.open").forEach(closeOverlay);
    });
    $("#menuButton").addEventListener("click", () => {
        const isOpen = $("#navLinks").classList.toggle("open");
        $("#menuButton").setAttribute("aria-expanded", String(isOpen));
        $("#menuButton").textContent = isOpen ? "×" : "☰";
    });
    $("#navLinks")
        .querySelectorAll("a")
        .forEach((link) =>
            link.addEventListener("click", () => {
                $("#navLinks").classList.remove("open");
                $("#menuButton").setAttribute("aria-expanded", "false");
                $("#menuButton").textContent = "☰";
                if ($("#productDetail").hidden === false) {
                    history.pushState({}, "", link.getAttribute("href"));
                    routeFromHash();
                }
            })
        );
    if ("IntersectionObserver" in window) {
        const observer = new IntersectionObserver(
            (entries) =>
                entries.forEach((entry) => {
                    if (entry.isIntersecting) {
                        entry.target.classList.add("in-view");
                        observer.unobserve(entry.target);
                    }
                }),
            { threshold: 0.12 }
        );
        document.querySelectorAll(".reveal, .product-card").forEach((element) => {
            element.classList.add("reveal");
            observer.observe(element);
        });
    } else {
        document.querySelectorAll(".reveal, .product-card").forEach((element) => element.classList.add("in-view"));
    }
    $("#year").textContent = String(new Date().getFullYear());
    updateAccountButton();
    renderCart();
    routeFromHash();
})();
