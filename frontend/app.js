const addProductDialog = document.querySelector("#add-product-dialog");
const addProductForm = document.querySelector("#add-product-form");
const throwOutDialog = document.querySelector("#throw-out-dialog");
const throwOutForm = document.querySelector("#throw-out-form");
const barcodeInput = document.querySelector("#barcode");
const productNameInput = document.querySelector("#product-name");
const expiryDateInput = document.querySelector("#product-expiry");
const openedShelfLifeInput = document.querySelector("#opened-shelf-life");
const lookupButton = document.querySelector("#lookup-product");
const scannerButton = document.querySelector("#scan-barcode");
const barcodeVideo = document.querySelector("#barcode-video");
const lookupStatus = document.querySelector("#product-lookup-status");
const sortOrderSelect = document.querySelector("#sort-order");
const sortProductsButton = document.querySelector("#sort-products");
const backendUrl = "http://localhost:3000";
// Declares the variable productLists, and assigns it an object.
const productLists = { 
    fridge: document.querySelector("#fridge-products"), //refers to this element <tbody id="fridge-products"></tbody> in index.html
    freezer: document.querySelector("#freezer-products"),
    pantry: document.querySelector("#pantry-products"),
}; // The words fridge, freezer, pantry are the object's property keys.
let scannerControls;
let scannerActive = false;
let editingRow = null;
const DEFAULT_OPENED_SHELF_LIFE_DAYS = 3;
const STORAGE_KEY = "madspild-state";
// creates throwOutRow variable, starts empty
let throwOutRow = null;
const WASTE_STORAGE_KEY = "madspild-log";

function saveState() {
    const state = {
        sortOrder: sortOrderSelect.value,
        fridge: getStoredProducts(productLists.fridge),
        freezer: getStoredProducts(productLists.freezer),
        pantry: getStoredProducts(productLists.pantry),
    };

    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function getStoredProducts(productList) {
    return Array.from(productList.rows).map((row) => ({
        barcode: row.dataset.barcode || "",
        productName: row.dataset.productName,
        originalExpiryDate: row.dataset.originalExpiryDate || "",
        expiryDate: row.dataset.expiryDate || "",
        openedShelfLifeDays: row.dataset.openedShelfLifeDays || "",
        opened: row.dataset.opened === "true",
        eaten: row.dataset.eaten === "true",
    }));
}

function createProductRow(productList, product) {
    const row = productList.insertRow();
    const nameCell = row.insertCell();

    row.dataset.barcode = product.barcode || "";
    row.dataset.productName = product.productName;
    row.dataset.originalExpiryDate = product.originalExpiryDate || "";
    row.dataset.expiryDate = product.expiryDate || product.originalExpiryDate || "";
    row.dataset.openedShelfLifeDays = product.openedShelfLifeDays || "";
    row.dataset.opened = String(product.opened === true);
    row.dataset.eaten = String(product.eaten === true);

    const selectCheckbox = document.createElement("input");
    selectCheckbox.type = "checkbox";
    selectCheckbox.className = "select-row";
    nameCell.prepend(selectCheckbox);

    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.className = "edit-product";
    editButton.textContent = "✎";
    editButton.setAttribute("aria-label", `Rediger ${row.dataset.productName}`);
    editButton.addEventListener("click", () => openProductEditor(row));
    nameCell.appendChild(editButton);

    const nameText = document.createElement("span");
    nameText.className = "product-name";
    nameText.textContent = row.dataset.productName;
    nameCell.appendChild(nameText);

    for (let cellIndex = 1; cellIndex < 6; cellIndex += 1) {
        row.insertCell();
    }

    row.cells[1].textContent = row.dataset.expiryDate;
    updateDaysUntilExpiry(row);

    // With the code below, is made for the user can mark their product as opened or eaten

        // ---------- OPENED FUNCTION ----------
        // Create a checkbox that the user can tick when the product has been opened.
    const openedCheckbox = document.createElement("input");
    openedCheckbox.type = "checkbox";
    openedCheckbox.checked = product.opened === true; // If the product was saved as opened, the box starts ticked.
    row.cells[2].appendChild(openedCheckbox); // Put the checkbox in the "Åbnet" cell. It has index 2 counts from 0.
    openedCheckbox.addEventListener("change", () => { // The code inside runs every time the user ticks or unticks the box.
        row.dataset.opened = String(openedCheckbox.checked); // Save true/false on the row, so the code remembers whether the product is opened.
        if (openedCheckbox.checked) {
            const shelfLifeDays = row.dataset.openedShelfLifeDays === ""
                ? DEFAULT_OPENED_SHELF_LIFE_DAYS
                : Number(row.dataset.openedShelfLifeDays);
            row.dataset.expiryDate = getDateAfterDays(shelfLifeDays);
        } else {
            row.dataset.expiryDate = row.dataset.originalExpiryDate;
        }
        row.cells[1].textContent = row.dataset.expiryDate;
        updateDaysUntilExpiry(row);
        saveState();
    });

        // ---------- EATEN FUNCTION ----------
        // Create a checkbox for "Spist" in the same way as for "Åbnet".
    const eatenCheckbox = document.createElement("input");
    eatenCheckbox.type = "checkbox";
    eatenCheckbox.checked = product.eaten === true;
    row.cells[3].appendChild(eatenCheckbox); // Put the checkbox in the "Spist" cell, which has index 3
    eatenCheckbox.addEventListener("change", () => {
        row.dataset.eaten = String(eatenCheckbox.checked);  // The code inside runs every time the user ticks or unticks the box.
        if (eatenCheckbox.checked) {
            product.eaten = true;
            row.remove();
        }
        saveState();
    });

    const throwOutButton = document.createElement("button");
    throwOutButton.type = "button";
    throwOutButton.className = "throw-out";
    throwOutButton.textContent = "🗑";
    throwOutButton.setAttribute("aria-label", "Smid ud");
    row.cells[4].appendChild(throwOutButton);
    throwOutButton.addEventListener("click", () => {
        throwOutRow = row; //
        throwOutDialog.showModal();
    });

    return row;
}

function loadState() {
    try {
        const savedState = localStorage.getItem(STORAGE_KEY);
        if (!savedState) {
            return;
        }

        const state = JSON.parse(savedState);
        if (!state || typeof state !== "object") {
            return;
        }

        Object.entries(productLists).forEach(([storage, productList]) => {
            const products = Array.isArray(state[storage]) ? state[storage] : [];
            products.forEach((product) => createProductRow(productList, product));
        });

        if (["name", "expiry-asc", "expiry-desc"].includes(state.sortOrder)) {
            sortOrderSelect.value = state.sortOrder;
            sortProductTables(state.sortOrder);
        }
    } catch (error) {
        console.error("Kunne ikke indlæse gemt madspildsdata.", error);
        localStorage.removeItem(STORAGE_KEY);
    }
}

function logFoodWaste(entry) {
    const saved = JSON.parse(localStorage.getItem(WASTE_STORAGE_KEY)) || [];
    saved.push(entry);
    localStorage.setItem(WASTE_STORAGE_KEY, JSON.stringify(saved));
}

function getDateAfterDays(days) {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() + days);

    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

function getDaysUntilExpiry(expiryDate) {
    const [year, month, day] = expiryDate.split("-").map(Number);
    const expiry = Date.UTC(year, month - 1, day);
    const now = new Date();
    const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());

    return Math.round((expiry - today) / 86400000);
}

function updateDaysUntilExpiry(row) {
    row.cells[5].textContent = row.dataset.expiryDate
        ? getDaysUntilExpiry(row.dataset.expiryDate)
        : "";
}

function sortProductTables(sortOrder) {
    Object.values(productLists).forEach((productList) => {
        const rows = Array.from(productList.rows);
        rows.sort((rowA, rowB) => {
            if (sortOrder === "name") {
                return rowA.dataset.productName.localeCompare(
                    rowB.dataset.productName,
                    "da",
                    { sensitivity: "base" }
                );
            }

            const expiryA = rowA.dataset.expiryDate || "";
            const expiryB = rowB.dataset.expiryDate || "";
            if (!expiryA || !expiryB) {
                return expiryA ? -1 : expiryB ? 1 : 0;
            }

            return sortOrder === "expiry-desc"
                ? expiryB.localeCompare(expiryA)
                : expiryA.localeCompare(expiryB);
        });

        rows.forEach((row) => productList.appendChild(row));
    });
}

function openProductEditor(row) {
    editingRow = row;
    addProductForm.reset();
    lookupStatus.textContent = "";
    stopBarcodeScanner();

    barcodeInput.value = row.dataset.barcode;
    productNameInput.value = row.dataset.productName;
    expiryDateInput.value = row.dataset.originalExpiryDate;
    openedShelfLifeInput.value = row.dataset.openedShelfLifeDays;

    const storage = Object.entries(productLists).find(([, productList]) =>
        productList === row.parentElement
    )?.[0];
    addProductForm.querySelectorAll('input[name="storage"]').forEach((input) => {
        input.checked = input.value === storage;
    });

    addProductDialog.showModal();
}

function stopBarcodeScanner() {
    scannerActive = false;
    if (scannerControls) {
        scannerControls.stop();
        scannerControls = undefined;
    }

    barcodeVideo.pause();
    barcodeVideo.srcObject = null;
    barcodeVideo.hidden = true;
    scannerButton.disabled = false;
    scannerButton.textContent = "Scan med kamera";
}

async function lookupProduct() {
    const barcode = barcodeInput.value.trim();

    if (!/^\d{8,14}$/.test(barcode)) {
        lookupStatus.textContent = "Indtast en stregkode med 8-14 cifre.";
        barcodeInput.focus();
        return;
    }

    lookupButton.disabled = true;
    lookupStatus.textContent = "Søger efter varen...";
    try {
        const response = await fetch(
            `${backendUrl}/api/products/${encodeURIComponent(barcode)}`
        );
        const data = await response.json();

        if (response.status === 404) {
            lookupStatus.textContent = "Varen blev ikke fundet. Du kan skrive navnet manuelt.";
            return;
        }

        if (!response.ok) {
            throw new Error(data.error || `Serveren svarede med status ${response.status}.`);
        }

        productNameInput.value = data.productName;
        lookupStatus.textContent = data.brands
            ? `Fundet: ${data.productName} (${data.brands})`
            : `Fundet: ${data.productName}`;
    } catch (error) {
        console.error("Kunne ikke slå varen op via backend.", error);
        lookupStatus.textContent = "Opslaget fejlede. Tjek, at backend-serveren kører, eller skriv varenavnet manuelt.";
    } finally {
        lookupButton.disabled = false;
    }
}
async function startBarcodeScanner() {
    if (!navigator.mediaDevices?.getUserMedia) {
        lookupStatus.textContent = "Browseren giver ikke adgang til kameraet. Åbn siden via localhost eller HTTPS, eller indtast stregkoden manuelt.";
        return;
    }

    if (!window.ZXingBrowser?.BrowserMultiFormatReader ||
        !window.ZXing?.DecodeHintType ||
        !window.ZXing?.BarcodeFormat) {
        lookupStatus.textContent = "Scanneren kunne ikke indlæses. Tjek internetforbindelsen, eller indtast stregkoden manuelt.";
        return;
    }

    scannerActive = true;
    scannerButton.disabled = true;
    barcodeVideo.hidden = false;
    lookupStatus.textContent = "Starter kameraet...";

    try {
        const hints = new Map();
        hints.set(window.ZXing.DecodeHintType.TRY_HARDER, true);
        hints.set(window.ZXing.DecodeHintType.POSSIBLE_FORMATS, [
            window.ZXing.BarcodeFormat.EAN_13,
            window.ZXing.BarcodeFormat.EAN_8,
            window.ZXing.BarcodeFormat.UPC_A,
            window.ZXing.BarcodeFormat.UPC_E,
        ]);

        const codeReader =
            new window.ZXingBrowser.BrowserMultiFormatReader(hints);
        const controls = await codeReader.decodeFromConstraints(
            {
                video: { facingMode: { ideal: "environment" } },
                audio: false,
            },
            barcodeVideo,
            (result, error, activeControls) => {
                if (activeControls && scannerActive) {
                    scannerControls = activeControls;
                }

                if (!result || !scannerActive) {
                    return;
                }

                barcodeInput.value = result.getText();
                stopBarcodeScanner();
                lookupProduct();
            }
        );

        if (scannerActive) {
            scannerControls = controls;
            scannerButton.disabled = false;
            scannerButton.textContent = "Stop scanning";
            lookupStatus.textContent = "Hold stregkoden foran kameraet.";
        } else {
            controls.stop();
        }
    } catch (error) {
        console.error("Kunne ikke starte kameraet.", error);
        stopBarcodeScanner();
        lookupStatus.textContent = "Kameraet kunne ikke startes. Giv browseren kameratilladelse, eller indtast stregkoden manuelt.";
    }
}

lookupButton.addEventListener("click", lookupProduct);
barcodeInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
        event.preventDefault();
        lookupProduct();
    }
});
scannerButton.addEventListener("click", () => {
    if (scannerActive) {
        stopBarcodeScanner();
        lookupStatus.textContent = "Scanning stoppet.";
        return;
    }

    startBarcodeScanner();
});

addProductDialog.addEventListener("close", () => {
    stopBarcodeScanner();
    editingRow = null;
});

addProductDialog.addEventListener("click", (event) => {
    if (event.target === addProductDialog) {
        addProductDialog.close();
    }
});

//
throwOutDialog.addEventListener("click", (event) => {
    if (event.target === throwOutDialog) {
        throwOutDialog.close();
    }
});

throwOutForm.addEventListener("submit", (event) => { // What happens when submitting the throwOutDialog
    event.preventDefault();

    if (throwOutRow) { //if makes sure that the block only runs if there is a throwOutRow.
        const formData = new FormData(throwOutForm); //Collects values entered in the throwOutForm fields.
        //Determines which storage category the thrown out product belongs to.
        const storage = Object.keys(productLists).find( //Object.keys(productLists) Creates an array with the elements of the storage lists, "Fridge" etc.//
            //find() searches the array and returns the key found in the code line below.
            (key) => productLists[key] === throwOutRow.parentElement //=> compares
            //productLists[key] gets the storage list for the current key
            //throwOutRow.parentElement refers to the storage list (fx. "Køleskab") that contains the thrown out product.
        );
        //Det som Food Waste loggen gemmer 
        logFoodWaste({
            productName: throwOutRow.dataset.productName,
            barcode: throwOutRow.dataset.barcode,
            storage: storage,
            expiryDate: throwOutRow.dataset.expiryDate,
            opened: throwOutRow.dataset.opened === "true", //checks for the exact string "true", and then converts it into a boolean, so "true" becomes true.
            reason: formData.get("reason"),
            amount: Number(formData.get("amount")), //Number(..) converts string into a numeric value.//
            //Form values are normally returned as strings, but we need it as numbers for calculations later.
            thrownOutAt: new Date().toISOString(), //Converts time and date into a string. fx. "2026-11-27T16:03:39.398Z"
        });

        throwOutRow.remove(); // the row of the thrown out product is removed from the table.
        saveState();
    }

    throwOutDialog.close();
});

throwOutDialog.addEventListener("close", () => { //what happens when throwOutDialog is closed, instead of submitted.
    throwOutForm.reset(); // the throwOutForm is reset, meaning the product is not not saved
    throwOutRow = null; // when the throwOutDialog is closed, throwOutRow get an empty value.
});

sortProductsButton.addEventListener("click", () => {
    sortProductTables(sortOrderSelect.value);
    saveState();
});

document.querySelectorAll(".exit").forEach((button) => {
    button.addEventListener("click", () => {
        button.closest("dialog").close();
    });
});

    // Add product button function, so the user can add a product to the list
document.querySelectorAll(".add-product").forEach((button) => {
    button.addEventListener("click", () => {
        addProductForm.reset();
        editingRow = null;
        lookupStatus.textContent = "";
        stopBarcodeScanner();
        addProductDialog.showModal();

        // With the code, it gonna find the tabel were the add on belongs to
        const tbody = button.closest("section").querySelector("tbody");

        // Finding the name for storages from the productLists at the top under "const productLists"(fridge, freezer eller pantry)
        const storage = Object.keys(productLists).find(
            (key) => productLists[key] === tbody
        );

        // With this code, does it mark or places the radio dot in the right storage, so the user don't have to do it manually
        const radio = addProductForm.querySelector(
            `input[name="storage"][value="${storage}"]`
        );
        if (radio) {
            radio.checked = true;
        }

        addProductDialog.showModal();
    });
});

// Runs when the user submits the "add product" form (presses "Godkend").
addProductForm.addEventListener("submit", (event) => {
    event.preventDefault(); //stops the browser from reloading the page when the form is submitted. This way our own code can create the product instead, and the page is not reset.

    const storage = new FormData(addProductForm).get("storage"); // Read which storage radio button is chosen: "fridge", "freezer" or "pantry".
    const productList = productLists[storage];  // Use that name to find the matching table (the tbody) in productLists.
    
    if (!productList) { // Safety check: if no table was found, stop here so the code does not crash.
        return;
    }

    if (editingRow) {
        const row = editingRow;
        if (row.parentElement !== productList) {
            productList.appendChild(row);
        }

        row.dataset.barcode = barcodeInput.value.trim();
        row.dataset.productName = productNameInput.value.trim();
        row.cells[0].querySelector(".product-name").textContent = row.dataset.productName;
        row.cells[0].querySelector(".edit-product").setAttribute(
            "aria-label",
            `Rediger ${row.dataset.productName}`
        );
        row.dataset.openedShelfLifeDays = new FormData(addProductForm).get("openedShelfLifeDays");
        row.dataset.originalExpiryDate = expiryDateInput.value;
        row.dataset.expiryDate = row.dataset.opened === "true"
            ? getDateAfterDays(
                row.dataset.openedShelfLifeDays === ""
                    ? DEFAULT_OPENED_SHELF_LIFE_DAYS
                    : Number(row.dataset.openedShelfLifeDays)
            )
            : row.dataset.originalExpiryDate;
        row.cells[1].textContent = row.dataset.expiryDate;
        updateDaysUntilExpiry(row);
        saveState();

        editingRow = null;
        addProductDialog.close();
        return;
    }
    const row = createProductRow(productList, {
        barcode: barcodeInput.value.trim(),
        productName: productNameInput.value.trim(),
        originalExpiryDate: expiryDateInput.value,
        expiryDate: expiryDateInput.value,
        openedShelfLifeDays: new FormData(addProductForm).get("openedShelfLifeDays"),
        opened: false,
        eaten: false,
    });

    // "Remove" select checkboxfunction
    const selectCheckbox = document.createElement("input");

    saveState();

    addProductDialog.close();
});

    // "Remove" function select item form the list 
document.querySelectorAll(".remove-product").forEach((button) => {
    button.addEventListener("click", () => {
        const productList = button.closest("section").querySelector("tbody");
        const selected = productList.querySelectorAll(".select-row:checked");

        selected.forEach((checkbox) => {
            checkbox.closest("tr").remove();
        });
        saveState();
    });
});


loadState();

// ---------- New: Log ind / Log ud ----------
const authKnap = document.getElementById('auth-knap');

if (authKnap) { //It only runs on pages that have the button
  const velkomst = document.getElementById('velkomst');
  const loginBoks = document.getElementById('login-boks');
  const loginSend = document.getElementById('login-send');
  const loginFejl = document.getElementById('login-fejl');
  let loggetInd = false;

  // Change the button depending on whether or not there is a user.
  function opdaterKnap(bruger) {
    loggetInd = !!bruger;
    authKnap.textContent = loggetInd ? 'Log ud' : 'Log ind';
    velkomst.textContent = loggetInd ? 'Hej, ' + bruger : '';
    loginBoks.hidden = true;
    authKnap.hidden = false;
  }

  //Upon opening the page: ask the server whether a session exists
  fetch('/api/me')
    .then(svar => svar.json())
    .then(data => opdaterKnap(data.bruger));

  // Clic in the button at the top
  authKnap.addEventListener('click', async () => {
    if (loggetInd) {
      await fetch('/api/logout', { method: 'POST' });
      opdaterKnap(null);
    } else {
    authKnap.hidden = true;    // hides the button above
    loginBoks.hidden = false; // displays the boxes
    }
  });

  // Click on "Log ind" 
  loginSend.addEventListener('click', async () => {
    const svar = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        brugernavn: document.getElementById('brugernavn').value,
        adgangskode: document.getElementById('adgangskode').value
      })
    });
    const data = await svar.json();
    if (svar.ok) {
      loginFejl.textContent = '';
      opdaterKnap(data.bruger);
    } else {
      loginFejl.textContent = data.fejl;
    }
  });
}
// ---------- END NEW ------
