class AlmaxiBillingApp {
  constructor() {
    this.currentPage = "billing"
    this.salesmen = []
    this.itemCount = 1 // Initialize item count for billing
    this.statementsUnlocked = false
    this.statementAccessToken = null
    this.statementUnlockPending = false
    this.init()
  }

  async init() {
    this.setupNavigation()
    this.setupForms()
    await this.loadSalesmen()
    this.setDefaultDate()
    this.setDefaultReturnDate()
    this.updateTotalAmount(); // Initialize total amount display
  }

  setupNavigation() {
    const navButtons = document.querySelectorAll(".nav-btn")

    navButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        const targetPage = btn.dataset.page
        if (targetPage === "statements" && !this.statementsUnlocked) {
          this.openStatementPasswordDialog()
          return
        }
        this.navigateToPage(targetPage)
      })
    })
  }

  getReportSalesmanOrder() {
    try {
      const order = JSON.parse(window.localStorage.getItem("almaxi-report-salesman-order") || "[]")
      return Array.isArray(order) ? order.filter(name => typeof name === "string") : []
    } catch (error) {
      return []
    }
  }

  saveReportSalesmanOrder(container) {
    const order = [...container.querySelectorAll(".report-salesman-card")]
      .map(card => decodeURIComponent(card.dataset.salesman))
    try {
      window.localStorage.setItem("almaxi-report-salesman-order", JSON.stringify(order))
    } catch (error) {
      // Reordering remains in place for the current report if storage is unavailable.
    }
  }

  setupReportSalesmanReordering(container) {
    const status = document.getElementById("salesmanOrderStatus")
    let draggedCard = null

    const announceOrder = (card) => {
      const position = [...container.querySelectorAll(".report-salesman-card")].indexOf(card) + 1
      if (status) status.textContent = `${card.querySelector("h4")?.textContent || "Salesman"} moved to position ${position}.`
    }

    container.querySelectorAll(".report-salesman-card").forEach(card => {
      const handle = card.querySelector(".salesman-drag-handle")
      handle.addEventListener("dragstart", event => {
        draggedCard = card
        card.classList.add("is-dragging")
        event.dataTransfer.effectAllowed = "move"
        event.dataTransfer.setData("text/plain", card.dataset.salesman)
      })
      handle.addEventListener("dragend", () => {
        if (draggedCard) draggedCard.classList.remove("is-dragging")
        draggedCard = null
        this.saveReportSalesmanOrder(container)
      })
    })

    container.addEventListener("dragover", event => {
      if (!draggedCard) return
      const targetCard = event.target.closest(".report-salesman-card")
      if (!targetCard || targetCard === draggedCard) return
      event.preventDefault()
      const bounds = targetCard.getBoundingClientRect()
      const insertAfter = event.clientY > bounds.top + bounds.height / 2
      container.insertBefore(draggedCard, insertAfter ? targetCard.nextSibling : targetCard)
    })

    container.addEventListener("drop", event => {
      if (!draggedCard) return
      event.preventDefault()
      this.saveReportSalesmanOrder(container)
      announceOrder(draggedCard)
    })
  }

  navigateToPage(targetPage) {
    if (targetPage === "statements" && !this.statementsUnlocked) {
      this.openStatementPasswordDialog()
      return
    }
    if (this.currentPage === "statements" && targetPage !== "statements") {
      this.lockStatements()
    }

    document.querySelectorAll(".nav-btn").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.page === targetPage)
    })
    document.querySelectorAll(".page").forEach(page => {
      page.classList.toggle("active", page.id === targetPage)
    })
    this.currentPage = targetPage

    if (targetPage === "reports") {
      this.loadDailyReport()
    } else if (targetPage === "statements") {
      this.setDefaultStatementDates()
    } else if (targetPage === "returns") {
      this.setDefaultReturnDate()
      this.loadReturnReport()
    }
  }

  openStatementPasswordDialog() {
    const dialog = document.getElementById("statementPasswordDialog")
    if (dialog.open) return
    document.getElementById("statementPasswordInput").value = ""
    document.getElementById("statementPasswordError").textContent = ""
    dialog.showModal()
    document.getElementById("statementPasswordInput").focus()
  }

  closeStatementPasswordDialog() {
    document.getElementById("statementPasswordDialog").close()
    document.getElementById("statementPasswordInput").value = ""
    document.getElementById("statementPasswordError").textContent = ""
    document.querySelector('.nav-btn[data-page="statements"]').focus()
  }

  async unlockStatementPage() {
    if (this.statementUnlockPending) return
    const input = document.getElementById("statementPasswordInput")
    const error = document.getElementById("statementPasswordError")
    const button = document.getElementById("unlockStatementsBtn")
    this.statementUnlockPending = true
    button.disabled = true
    button.textContent = "Unlocking..."
    error.textContent = ""

    try {
      const unlocked = await window.electronAPI.unlockStatements(input.value)
      if (!unlocked) {
        error.textContent = "Incorrect password. Please try again."
        input.value = ""
        input.focus()
        return
      }
      this.statementsUnlocked = true
      this.statementAccessToken = Symbol()
      this.closeStatementPasswordDialog()
      this.navigateToPage("statements")
      document.getElementById("fromDate").focus()
    } catch (failure) {
      console.error("Error unlocking statements:", failure)
      error.textContent = "Could not unlock Statements. Please try again."
    } finally {
      this.statementUnlockPending = false
      button.disabled = false
      button.textContent = "Unlock"
    }
  }

  lockStatements() {
    this.statementsUnlocked = false
    this.statementAccessToken = null
    document.getElementById("statementSalesmanBreakdown").replaceChildren()
    document.getElementById("statementTotalRevenue").textContent = "Rs. 0"
    document.getElementById("statementTotalSales").textContent = "0"
    document.getElementById("statementDateRange").textContent = "-"
    window.electronAPI.lockStatements().catch(error => console.error("Error locking statements:", error))
  }

  requireStatementAccess() {
    if (this.statementsUnlocked && this.currentPage === "statements") return true
    this.openStatementPasswordDialog()
    return false
  }

  setupForms() {
    document.getElementById("statementPasswordForm").addEventListener("submit", event => {
      event.preventDefault()
      this.unlockStatementPage()
    })
    document.getElementById("cancelStatementPassword").addEventListener("click", () => {
      if (!this.statementUnlockPending) this.closeStatementPasswordDialog()
    })
    document.getElementById("statementPasswordDialog").addEventListener("cancel", event => {
      event.preventDefault()
      if (!this.statementUnlockPending) this.closeStatementPasswordDialog()
    })

    // Billing form
    const billingForm = document.getElementById("billingForm")
    billingForm.addEventListener("submit", (e) => {
      e.preventDefault()
      this.handleBilling()
    })

    // Salesman dropdown enter key logic
    const salesmanSelect = document.getElementById("salesman")
    if (salesmanSelect) {
      salesmanSelect.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault() // Prevent form submission
          document.getElementById("amount_1").focus()
        }
      })
    }

    // Amount input enter key logic (event delegation) and total amount calculation
    const billingItemsContainer = document.getElementById("billingItems");
    if (billingItemsContainer) {
      billingItemsContainer.addEventListener("keydown", (e) => {
        if (e.target.id.startsWith("amount_") && e.key === "Enter") {
          e.preventDefault(); // Prevent form submission
          this.addBillingItem();
        }
      });
    
      billingItemsContainer.addEventListener("input", (e) => {
        if (e.target.id.startsWith("amount_") || e.target.id.startsWith("quantity_")) {
          this.calculateItemTotal(e.target);
        }
      });
    }

    // Salesman form
    const salesmanForm = document.getElementById("salesmanForm")
    salesmanForm.addEventListener("submit", (e) => {
      e.preventDefault()
      this.handleAddSalesman()
    })

    // Report type selection
    const reportTypeBtns = document.querySelectorAll(".report-type-btn")
    reportTypeBtns.forEach(btn => {
      btn.addEventListener("click", () => {
        reportTypeBtns.forEach(b => b.classList.remove("active"))
        btn.classList.add("active")
        
        const type = btn.dataset.type
        document.getElementById("dailySelector").style.display = type === "daily" ? "flex" : "none"
        document.getElementById("monthlySelector").style.display = type === "monthly" ? "flex" : "none"
        document.getElementById("yearlySelector").style.display = type === "yearly" ? "flex" : "none"
      })
    })

    // Report loading
    const loadReportBtn = document.getElementById("loadReport")
    loadReportBtn.addEventListener("click", () => {
      this.loadDailyReport()
    })

    // Statements report loading
    const loadStatementReportBtn = document.getElementById("loadStatementReport")
    if (loadStatementReportBtn) {
      loadStatementReportBtn.addEventListener("click", () => {
        this.loadStatementReport();
      })
    }

    // Print report buttons
    const printDailyReportBtn = document.getElementById("printDailyReportBtn")
    if (printDailyReportBtn) {
        printDailyReportBtn.addEventListener("click", () => {
            this.printReport("daily");
        });
    }

    const printStatementBtn = document.getElementById("printStatementBtn")
    if (printStatementBtn) {
        printStatementBtn.addEventListener("click", () => {
            this.printReport("statement");
        });
    }

    // Return form
    const returnForm = document.getElementById("returnForm")
    if (returnForm) {
        returnForm.addEventListener("submit", (e) => {
            e.preventDefault();
            this.handleReturn();
        });
    }

    this.setupVirtualKeyboard("billingKeyboard", "billingForm", "#amount_1")
    this.setupVirtualKeyboard("returnKeyboard", "returnForm", "#returnAmount")

    const loadReturnReportBtn = document.getElementById("loadReturnReport")
    loadReturnReportBtn.addEventListener("click", () => this.loadReturnReport())
    document.getElementById("returnReportDate").addEventListener("change", () => this.loadReturnReport())

    // Print Last Bill Copy button
    const printLastBillBtn = document.getElementById("printLastBillBtn")
    if (printLastBillBtn) {
        printLastBillBtn.addEventListener("click", () => {
            this.printLastBillCopy();
        });
    }
  }

  async loadSalesmen() {
    try {
      this.salesmen = await window.electronAPI.getSalesmen()
      this.updateSalesmenDropdown()
      this.updateSalesmenList()
    } catch (error) {
      console.error("Error loading salesmen:", error)
      this.showMessage("Error loading salesmen", "error")
    }
  }

  setupVirtualKeyboard(keyboardId, formId, fallbackSelector) {
    const keyboard = document.getElementById(keyboardId)
    const form = document.getElementById(formId)
    if (!keyboard || !form) return

    const letters = keyboard.querySelector(".keyboard-letters")
    const numbers = keyboard.querySelector(".keyboard-numbers")
    let activeControl = null
    let isShifted = false
    let lastNumberTarget = null
    let selectBuffer = ""
    let selectBufferTimer = null

    const makeKey = (parent, label, key, className, ariaLabel) => {
      const button = document.createElement("button")
      button.type = "button"
      button.className = className
      button.dataset.key = key
      button.textContent = label
      button.setAttribute("aria-label", ariaLabel || label)
      parent.appendChild(button)
      return button
    }

    ["qwertyuiop", "asdfghjkl"].forEach(rowText => {
      const row = document.createElement("div")
      row.className = "keyboard-letter-row"
      for (const letter of rowText) {
        makeKey(row, letter, letter, "keyboard-letter-key", letter)
      }
      letters.appendChild(row)
    })

    const bottomLetters = document.createElement("div")
    bottomLetters.className = "keyboard-letter-row"
    makeKey(bottomLetters, "⇧", "shift", "keyboard-action-key keyboard-wide-key", "Toggle uppercase")
      .setAttribute("aria-pressed", "false")
    for (const letter of "zxcvbnm") {
      makeKey(bottomLetters, letter, letter, "keyboard-letter-key", letter)
    }
    makeKey(bottomLetters, "⌫", "backspace", "keyboard-action-key keyboard-wide-key", "Backspace")
    letters.appendChild(bottomLetters)

    const controls = document.createElement("div")
    controls.className = "keyboard-letter-row keyboard-controls-row"
    makeKey(controls, "Space", "space", "keyboard-action-key keyboard-space-key", "Space")
    makeKey(controls, "Clear", "clear", "keyboard-action-key keyboard-clear-key", "Clear field")
    letters.appendChild(controls)

    if (!numbers.querySelector("button[data-key]")) {
      ["987", "654", "321"].forEach(rowText => {
        const row = document.createElement("div")
        row.className = "keyboard-number-row"
        for (const digit of rowText) {
          makeKey(row, digit, digit, "keyboard-number-key", digit)
        }
        numbers.appendChild(row)
      })
      const zeroRow = document.createElement("div")
      zeroRow.className = "keyboard-number-row"
      zeroRow.appendChild(document.createElement("span"))
      makeKey(zeroRow, "0", "0", "keyboard-number-key", "0")
      zeroRow.appendChild(document.createElement("span"))
      numbers.appendChild(zeroRow)
    }

    form.addEventListener("focusin", event => {
      if (event.target.matches('input[type="text"], input[type="number"], select')) {
        if (activeControl !== event.target) {
          lastNumberTarget = null
          selectBuffer = ""
        }
        activeControl = event.target
      }
    })

    keyboard.addEventListener("click", event => {
      const keyButton = event.target.closest("button[data-key]")
      if (!keyButton) return
      const key = keyButton.dataset.key

      if (key === "shift") {
        isShifted = !isShifted
        keyboard.querySelectorAll(".keyboard-letter-key").forEach(button => {
          button.textContent = isShifted ? button.dataset.key.toUpperCase() : button.dataset.key
        })
        keyButton.setAttribute("aria-pressed", String(isShifted))
        return
      }

      if (key === "enter") {
        let target = activeControl
        if (!target?.isConnected || !form.contains(target)) {
          target = form.querySelector(fallbackSelector)
        }
        if (!target) return

        const enterEvent = new KeyboardEvent("keydown", {
          key: "Enter",
          bubbles: true,
          cancelable: true
        })
        target.dispatchEvent(enterEvent)
        if (!enterEvent.defaultPrevented) form.requestSubmit()
        return
      }

      let target = activeControl
      if (!target?.isConnected || !form.contains(target)) {
        target = form.querySelector(fallbackSelector)
      }
      if (!target) return

      if (target.tagName === "SELECT") {
        if (key.length === 1 && /[a-z]/i.test(key)) {
          selectBuffer += key.toLowerCase()
          const option = [...target.options].find(item => item.textContent.trim().toLowerCase().startsWith(selectBuffer))
            || [...target.options].find(item => item.textContent.trim().toLowerCase().startsWith(key.toLowerCase()))
          if (option) {
            target.value = option.value
            target.dispatchEvent(new Event("change", { bubbles: true }))
          }
          clearTimeout(selectBufferTimer)
          selectBufferTimer = setTimeout(() => { selectBuffer = "" }, 900)
        }
        target.focus()
        return
      }

      const isNumeric = target.type === "number"
      if (isNumeric && key.length === 1 && !/\d/.test(key)) return
      if (!isNumeric && key === "space") {
        target.setRangeText(" ", target.selectionStart, target.selectionEnd, "end")
      } else if (key === "backspace") {
        if (isNumeric) {
          target.value = target.value.slice(0, -1)
        } else {
          let start = target.selectionStart
          const end = target.selectionEnd
          if (start === end && start > 0) start--
          target.setRangeText("", start, end, "end")
        }
      } else if (key === "clear") {
        target.value = ""
      } else if (key.length === 1) {
        const character = isShifted ? key.toUpperCase() : key
        if (isNumeric) {
          const isFirstNumberKey = lastNumberTarget !== target
          target.value = isFirstNumberKey && target.id.startsWith("quantity_") && target.value === "1"
            ? character
            : target.value === "0" ? character : `${target.value}${character}`
          lastNumberTarget = target
        } else {
          target.setRangeText(character, target.selectionStart, target.selectionEnd, "end")
        }
      }

      target.dispatchEvent(new Event("input", { bubbles: true }))
      target.focus()
    })
  }

  updateSalesmenDropdown() {
    const select = document.getElementById("salesman")
    const returnSelect = document.getElementById("returnSalesman")

    select.innerHTML = '<option value="">Select Salesman</option>'
    if (returnSelect) {
      returnSelect.innerHTML = '<option value="">Select Salesman</option>'
    }

    this.salesmen.forEach((salesman) => {
      const option = document.createElement("option")
      option.value = salesman.name
      option.textContent = salesman.name
      select.appendChild(option)

      if (returnSelect) {
        const returnOption = document.createElement("option")
        returnOption.value = salesman.name
        returnOption.textContent = salesman.name
        returnSelect.appendChild(returnOption)
      }
    })
  }

  updateSalesmenList() {
    const list = document.getElementById("salesmenList")

    if (this.salesmen.length === 0) {
      list.innerHTML = '<p class="loading">No salesmen added yet.</p>'
      return
    }

    list.innerHTML = this.salesmen
      .map(
        (salesman) => `
            <div class="salesman-item">
                <div class="salesman-info">
                    <h4>${salesman.name}</h4>
                    <p>📞 ${salesman.phone || 'N/A'}</p>
                    <p>📅 Added: ${new Date(salesman.dateAdded).toLocaleDateString()}</p>
                </div>
                <button class="btn btn-danger btn-sm remove-salesman-btn" data-id="${salesman.id}">✖️ Remove</button>
            </div>
        `,
      )
      .join("")

    // Add event listeners to remove buttons
    document.querySelectorAll(".remove-salesman-btn").forEach(button => {
      button.addEventListener("click", (e) => {
        const salesmanId = e.target.dataset.id;
        this.handleRemoveSalesman(salesmanId);
      });
    });
  }

  async handleAddSalesman() {
    const salesmanName = document.getElementById("salesmanName").value.trim()

    if (!salesmanName) {
      this.showMessage("Please enter salesman name", "error")
      return
    }

    try {
      await window.electronAPI.addSalesman({ name: salesmanName })
      this.showMessage("Salesman added successfully!", "success")
      document.getElementById("salesmanName").value = ""
      this.loadSalesmen()
    } catch (error) {
      console.error("Error adding salesman:", error)
      this.showMessage("Error adding salesman", "error")
    }
  }

  async handleRemoveSalesman(id) {
    if (confirm("Are you sure you want to remove this salesman?")) {
      try {
        await window.electronAPI.removeSalesman(id);
        this.showMessage("Salesman removed successfully!", "success");
        this.loadSalesmen(); // Reload salesmen list after removal
      } catch (error) {
        console.error("Error removing salesman:", error);
        this.showMessage("Error removing salesman", "error");
      }
    }
  }

  async handleBilling() {
    const salesman = document.getElementById("salesman").value

    if (!salesman) {
      this.showMessage("Please select a salesman", "error")
      return
    }

    const items = []
    let totalAmount = 0
    for (let i = 1; i <= this.itemCount; i++) {
      const itemInput = document.getElementById(`item_${i}`)
      const quantityInput = document.getElementById(`quantity_${i}`)
      const amountInput = document.getElementById(`amount_${i}`)
      
      const product = itemInput ? itemInput.value.trim() : ""
      const quantity = quantityInput ? Number(quantityInput.value) : 1
      const amount = amountInput ? Number(amountInput.value) : 0
      
      // Only add item if amount is a valid number and greater than zero
      if (Number.isFinite(amount) && amount > 0) {
        if (!Number.isSafeInteger(quantity) || quantity < 1) {
          this.showMessage("Please enter a whole number of pairs (at least 1) for each item", "error")
          if (quantityInput) quantityInput.focus()
          return
        }
        const itemTotal = quantity * amount
        items.push({ 
          product,
          quantity: quantity,
          amount: amount,
          total: itemTotal
        })
        totalAmount += itemTotal
      }
      // If amount is empty or invalid, skip (do not add to items or total)
    }

    if (items.length === 0) {
      this.showMessage("Please add at least one valid item to the bill", "error")
      return
    }

    try {
      const bill = await window.electronAPI.saveBill({
        salesman,
        items,
        totalAmount,
      })

      // Print receipt
      await window.electronAPI.printReceipt(bill)

      // Clear form and reset items
      document.getElementById("salesman").value = ""
      document.getElementById("billingItems").innerHTML = `
        <div class="item-group" id="item_group_1">
            <div class="billing-item-fields">
                <div class="form-group billing-price-field">
                    <label for="amount_1">Price (Rs.):</label>
                    <input type="number" id="amount_1" min="1">
                </div>
                <div class="form-group billing-pairs-field">
                    <label for="quantity_1">Pairs:</label>
                    <input type="number" id="quantity_1" min="1" step="1" value="1">
                </div>
                <div class="form-group billing-item-field">
                    <label for="item_1">Item:</label>
                    <input type="text" id="item_1" placeholder="e.g. Men’s sneakers">
                </div>
            </div>
        </div>
      `
      this.itemCount = 1

      // Focus on the first amount input after successful billing
      document.getElementById('amount_1').focus();

      this.showMessage(
        `Bill for Rs. ${totalAmount.toLocaleString()} created and printed successfully!`,
        "success",
      )
      this.updateTotalAmount(); // Reset total after successful billing
    } catch (error) {
      console.error("Error saving bill:", error)
      this.showMessage("Error creating bill", "error")
    }
  }

  async handleReturn() {
    const salesman = document.getElementById("returnSalesman").value
    const amount = document.getElementById("returnAmount").value

    if (!salesman) {
      this.showMessage("Please select a salesman", "error")
      return
    }

    if (!amount || Number.parseInt(amount) <= 0) {
      this.showMessage("Please enter a valid return amount", "error")
      return
    }

    try {
      const returnBill = await window.electronAPI.saveReturn({
        salesman,
        amount: Number.parseInt(amount),
      })

      // Clear form
      document.getElementById("returnSalesman").value = ""
      document.getElementById("returnAmount").value = ""

      this.showMessage(
        `Return of Rs. ${Number.parseInt(amount).toLocaleString()} processed successfully for ${salesman}!`,
        "success",
      )
      await this.loadReturnReport()
    } catch (error) {
      console.error("Error processing return:", error)
      this.showMessage("Error processing return", "error")
    }
  }

  setDefaultReturnDate() {
    const input = document.getElementById("returnReportDate")
    if (input.value) return

    const today = new Date()
    const month = String(today.getMonth() + 1).padStart(2, "0")
    const day = String(today.getDate()).padStart(2, "0")
    input.value = `${today.getFullYear()}-${month}-${day}`
  }

  async loadReturnReport() {
    const date = document.getElementById("returnReportDate").value
    const breakdown = document.getElementById("returnSalesmanBreakdown")
    const status = document.getElementById("returnReportStatus")
    const request = Symbol()
    this.returnReportRequest = request

    breakdown.replaceChildren()
    document.getElementById("returnTotalAmount").textContent = "Rs. 0"
    if (!date) {
      breakdown.setAttribute("aria-busy", "false")
      status.textContent = "Please select a date to view returns."
      return
    }

    breakdown.setAttribute("aria-busy", "true")
    status.textContent = "Loading returns..."

    try {
      const sales = await window.electronAPI.getDailySales(date)
      if (this.returnReportRequest !== request) return
      this.displayReturnReport(sales, date)
    } catch (error) {
      if (this.returnReportRequest !== request) return
      console.error("Error loading returns:", error)
      breakdown.setAttribute("aria-busy", "false")
      status.textContent = "Could not load returns. Click Show Returns to try again."
    }
  }

  displayReturnReport(sales, date) {
    const returns = sales.filter(sale => sale.type === "return")
    const groupedReturns = new Map()
    let totalAmount = 0

    returns.forEach(returnBill => {
      const amount = Math.abs(Number(returnBill.totalAmount))
      if (!groupedReturns.has(returnBill.salesman)) {
        groupedReturns.set(returnBill.salesman, { returns: [], total: 0 })
      }
      const group = groupedReturns.get(returnBill.salesman)
      group.returns.push(returnBill)
      group.total += amount
      totalAmount += amount
    })

    const breakdown = document.getElementById("returnSalesmanBreakdown")
    breakdown.replaceChildren()
    breakdown.setAttribute("aria-busy", "false")
    document.getElementById("returnTotalAmount").textContent = `Rs. ${totalAmount.toLocaleString()}`
    document.getElementById("returnReportStatus").textContent =
      `${returns.length} return${returns.length === 1 ? "" : "s"} for ${new Date(date + "T00:00:00").toLocaleDateString()}`

    const createTextElement = (tag, className, text) => {
      const element = document.createElement(tag)
      element.className = className
      element.textContent = text
      return element
    }

    if (returns.length === 0) {
      breakdown.appendChild(createTextElement("p", "loading", "No returns for the selected date."))
      return
    }

    groupedReturns.forEach((group, salesman) => {
      const section = document.createElement("details")
      section.className = "salesman-section return-salesman-section"
      const header = document.createElement("summary")
      header.className = "salesman-header"
      const summary = document.createElement("div")
      summary.className = "salesman-summary"
      summary.appendChild(createTextElement("h4", "", salesman))
      summary.appendChild(createTextElement("div", "salesman-stats",
        `${group.returns.length} return${group.returns.length === 1 ? "" : "s"}`))

      const total = document.createElement("div")
      total.className = "return-salesman-total"
      total.appendChild(createTextElement("span", "", "Total Returns"))
      total.appendChild(createTextElement("strong", "", `Rs. ${group.total.toLocaleString()}`))
      const icon = createTextElement("span", "expand-icon", "▼")
      icon.setAttribute("aria-hidden", "true")
      header.appendChild(summary)
      header.appendChild(total)
      header.appendChild(icon)
      section.appendChild(header)

      const details = document.createElement("div")
      details.className = "salesman-details"
      group.returns.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp)).forEach(returnBill => {
        const row = document.createElement("div")
        row.className = "salesman-sale-item return-bill"
        const info = document.createElement("div")
        info.className = "sale-info"
        info.appendChild(createTextElement("strong", "", `Return ID: ${returnBill.id}`))
        const timestamp = new Date(returnBill.timestamp)
        info.appendChild(createTextElement("span", "sale-time",
          `${timestamp.toLocaleDateString()} ${timestamp.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false })}`))
        row.appendChild(info)
        row.appendChild(createTextElement("div", "sale-total-amount",
          `Return: Rs. ${Math.abs(Number(returnBill.totalAmount)).toLocaleString()}`))
        details.appendChild(row)
      })
      section.appendChild(details)
      breakdown.appendChild(section)
    })
  }

  setDefaultDate() {
    const today = new Date()
    document.getElementById("reportDate").value = today.toISOString().split("T")[0]
  }

  async loadDailyReport() {
    const date = document.getElementById("reportDate").value
    if (!date) {
      this.showMessage("Please select a date", "error")
      return
    }

    try {
      const sales = await window.electronAPI.getDailySales(date)
      this.displayReport(sales, date)
    } catch (error) {
      console.error("Error loading report:", error)
      this.showMessage("Error loading report", "error")
    }
  }


  displayReport(sales, period) {
    const actualSales = sales.filter(sale => sale.type !== "return")

    // Calculate revenue and item count for sales only
    const totalRevenue = sales.reduce((sum, sale) => sum + Number(sale.totalAmount || 0), 0)
    const totalItemsSold = actualSales.reduce((sum, sale) => sum + sale.items.length, 0);

    // Update summary
    document.getElementById("totalRevenue").innerHTML = `
      <span class="amount-hidden" data-amount="${totalRevenue}">*****</span>
      <span class="price-toggle-icon">👁️</span>
    `
    document.getElementById("totalSales").textContent = totalItemsSold

    // Group sales by salesman and calculate their amounts
    const salesBySalesman = {}
    sales.forEach(sale => {
      if (!salesBySalesman[sale.salesman]) {
        salesBySalesman[sale.salesman] = {
          sales: [],
          netAmount: 0,
          billCount: 0
        }
      }
      salesBySalesman[sale.salesman].sales.push(sale)
      salesBySalesman[sale.salesman].netAmount += Number(sale.totalAmount || 0)
      if (sale.type !== "return") {
        salesBySalesman[sale.salesman].billCount++
      }
    })

    // Create expandable sections for each salesman
    const savedOrder = this.getReportSalesmanOrder()
    const savedPosition = new Map(savedOrder.map((name, index) => [name, index]))
    const breakdownHtml = Object.entries(salesBySalesman)
      .sort(([nameA], [nameB]) => (savedPosition.get(nameA) ?? Number.MAX_SAFE_INTEGER) - (savedPosition.get(nameB) ?? Number.MAX_SAFE_INTEGER))
      .map(([salesman, salesmanData]) => {
        // Create the sales-only bill list for this salesman
        const salesDetails = salesmanData.sales
          .map(sale => {
            const time = new Date(sale.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })
            const date = new Date(sale.timestamp).toLocaleDateString()
            // Iterate through items in each sale
            const itemDetails = sale.items.map(item => `
              <div class="sale-item-detail">
                <span>${item.product || (sale.type === 'return' ? 'Return' : 'General Sale')}</span>
                <span>Rs. ${Math.abs(Number(item.amount)).toLocaleString()}</span>
              </div>
            `).join('')

            const billClass = sale.type === 'return' ? 'return-bill' : 'sale-bill';

            return `
              <div class="salesman-sale-item ${billClass}">
                <div class="sale-info">
                  <strong>${sale.type === 'return' ? 'Return ID' : 'Bill ID'}: ${sale.id}</strong>
                  <span class="sale-time">📅 ${date} 🕒 ${time}</span>
                </div>
                <div class="sale-items-container">
                  ${itemDetails}
                </div>
                <div class="sale-total-amount">
                    ${sale.type === 'return' ? 'Return' : 'Total'}: Rs. ${Math.abs(Number(sale.totalAmount)).toLocaleString()}
                </div>
                ${sale.type === 'return' ? '' : `<div class="sale-actions"><button type="button" class="btn btn-info print-sale-bill-btn" data-bill-index="${sales.indexOf(sale)}">Print Bill</button></div>`}
            </div>
            `
          })
          .join('')

        return `
          <div class="salesman-section report-salesman-card" data-salesman="${encodeURIComponent(salesman)}">
            <div class="salesman-header" onclick="this.parentElement.classList.toggle('expanded')">
              <div class="salesman-summary">
                <h4>${salesman}</h4>
                <div class="salesman-stats">
                  <span>${salesmanData.billCount} bills</span>
                  <span class="amount-hidden" data-amount="${salesmanData.netAmount}">*****</span>
                  <span class="price-toggle-icon">👁️</span>
                </div>
              </div>
              <div class="salesman-card-actions">
                <button type="button" class="salesman-drag-handle" draggable="true" aria-label="Drag ${salesman} to reorder" title="Drag to reorder">⠿</button>
                <span class="expand-icon" aria-hidden="true">▼</span>
              </div>
            </div>
            <div class="salesman-details">
              ${salesDetails}
            </div>
                </div>
            `
      })
      .join('')

    const breakdownContainer = document.getElementById("salesmanBreakdown")
    breakdownContainer.innerHTML = 
      breakdownHtml || '<p class="loading">No sales data for this period.</p>'
    this.setupReportSalesmanReordering(breakdownContainer)

    breakdownContainer.querySelectorAll('.print-sale-bill-btn').forEach(button => {
      const bill = sales[Number(button.dataset.billIndex)]
      button.addEventListener('click', (event) => {
        event.stopPropagation()
        this.printReportBill(bill, button)
      })
    })

      // Add event listeners for the toggle icons (this needs to be after innerHTML update)
    document.querySelectorAll('.price-toggle-icon').forEach(icon => {
        icon.addEventListener('click', function() {
            const amountSpan = this.previousElementSibling;
            if (amountSpan.classList.contains('amount-hidden')) {
                amountSpan.textContent = `Rs. ${Number(amountSpan.dataset.amount).toLocaleString()}`;
                amountSpan.classList.remove('amount-hidden');
            } else {
                amountSpan.textContent = '*****';
                amountSpan.classList.add('amount-hidden');
            }
        });
    });
  }

  async printReportBill(bill, button) {
    if (button.disabled) return

    button.disabled = true
    button.textContent = "Printing..."

    try {
      await window.electronAPI.printReceipt(bill)
      this.showMessage(`Bill ${bill.id} sent to printer!`, "success")
    } catch (error) {
      console.error("Error printing report bill:", error)
      this.showMessage(`Error printing bill ${bill.id}`, "error")
    } finally {
      button.disabled = false
      button.textContent = "Print Bill"
    }
  }

  calculateSalesmanBreakdown(sales) {
    const breakdown = {}

    // Filter out return sales before calculating breakdown
    const nonReturnSales = sales.filter(sale => sale.type !== 'return');

    nonReturnSales.forEach((sale) => {
      if (!breakdown[sale.salesman]) {
        breakdown[sale.salesman] = { count: 0, total: 0 }
      }
      breakdown[sale.salesman].count++
      breakdown[sale.salesman].total += sale.amount
    })

    return breakdown
  }

  showMessage(message, type) {
    // Find the active page
    const activePage = document.querySelector(".page.active")

    // Remove existing messages
    const existingMessages = activePage.querySelectorAll(".success-message, .error-message")
    existingMessages.forEach((msg) => msg.remove())

    // Create new message
    const messageDiv = document.createElement("div")
    messageDiv.className = type === "success" ? "success-message" : "error-message"
    messageDiv.textContent = message

    // Insert at the top of the page
    activePage.insertBefore(messageDiv, activePage.firstChild)

    // Auto-remove after 5 seconds
    setTimeout(() => {
      messageDiv.remove()
    }, 5000)
  }

  addBillingItem() {
    this.itemCount++
    const billingItemsContainer = document.getElementById("billingItems")
    const newItemHtml = `
      <div class="item-group" id="item_group_${this.itemCount}">
          <div class="billing-item-fields">
              <div class="form-group billing-price-field">
                  <label for="amount_${this.itemCount}">Price (Rs.):</label>
                  <input type="number" id="amount_${this.itemCount}" min="1">
              </div>
              <div class="form-group billing-pairs-field">
                  <label for="quantity_${this.itemCount}">Pairs:</label>
                  <input type="number" id="quantity_${this.itemCount}" min="1" step="1" value="1">
              </div>
              <div class="form-group billing-item-field">
                  <label for="item_${this.itemCount}">Item:</label>
                  <input type="text" id="item_${this.itemCount}" placeholder="e.g. Men’s sneakers">
              </div>
          </div>
          <button type="button" class="remove-item-btn" data-id="${this.itemCount}" aria-label="Remove item">×</button>
      </div>
    `
    billingItemsContainer.insertAdjacentHTML("beforeend", newItemHtml)

    this.updateTotalAmount(); // Update total after adding new item

    // Add event listener for the new remove button
    document.querySelector(`button[data-id="${this.itemCount}"]`).addEventListener("click", (e) => {
        const itemId = e.target.dataset.id;
        document.getElementById(`item_group_${itemId}`).remove();
        this.updateTotalAmount(); // Update total after removing an item
        // After removing, focus on the last remaining amount input, if any
        const remainingItems = billingItemsContainer.querySelectorAll('input[id^="amount_"]');
        if (remainingItems.length > 0) {
            remainingItems[remainingItems.length - 1].focus();
        } else {
            // If no items left, reset itemCount and maybe focus on salesman or initial input
            this.itemCount = 0; // Reset itemCount if no items are left
            document.getElementById('salesman').focus(); // Or wherever you want to focus initially
        }
    });

    // Focus the newly added amount input
    document.getElementById(`amount_${this.itemCount}`).focus()
  }

  setDefaultStatementDates() {
    const today = new Date()
    const firstDayOfMonth = new Date(today.getFullYear(), today.getMonth(), 1)
    
    document.getElementById("fromDate").value = firstDayOfMonth.toISOString().split('T')[0]
    document.getElementById("toDate").value = today.toISOString().split('T')[0]
  }

  async loadStatementReport() {
    if (!this.requireStatementAccess()) return
    const accessToken = this.statementAccessToken
    const fromDate = document.getElementById("fromDate").value
    const toDate = document.getElementById("toDate").value
    
    if (!fromDate || !toDate) {
      this.showMessage("Please select both from and to dates", "error")
      return
    }

    if (new Date(fromDate) > new Date(toDate)) {
      this.showMessage("From date cannot be later than to date", "error")
      return
    }

    try {
      const sales = await window.electronAPI.getDateRangeSales({ fromDate, toDate })
      if (this.statementAccessToken !== accessToken) return
      this.displayStatementReport(sales, fromDate, toDate)
    } catch (error) {
      if (this.statementAccessToken !== accessToken) return
      console.error("Error loading statement report:", error)
      this.showMessage(`Error loading statement report: ${error.message}`, "error")
    }
  }

  displayStatementReport(sales, fromDate, toDate) {
    if (!this.statementsUnlocked || this.currentPage !== "statements") return
    const totalRevenue = sales.reduce((sum, sale) => sum + sale.totalAmount, 0)
    const totalSales = sales.length

    document.getElementById("statementTotalRevenue").innerHTML = `
      <span class="amount-hidden" data-amount="${totalRevenue}">*****</span>
      <span class="price-toggle-icon">👁️</span>
    `
    document.getElementById("statementTotalSales").textContent = totalSales
    document.getElementById("statementDateRange").textContent = `${new Date(fromDate).toLocaleDateString()} - ${new Date(toDate).toLocaleDateString()}`

    // Generate salesman breakdown
    const salesBySalesman = {}
    sales.forEach(sale => {
      if (!salesBySalesman[sale.salesman]) {
        salesBySalesman[sale.salesman] = {
          sales: [],
          netAmount: 0,
          billCount: 0
        }
      }
      salesBySalesman[sale.salesman].sales.push(sale)
      salesBySalesman[sale.salesman].netAmount += sale.totalAmount
      if (sale.type !== 'return') {
        salesBySalesman[sale.salesman].billCount++
      }
    })

    // Create expandable sections for each salesman
    const breakdownHtml = Object.entries(salesBySalesman)
      .map(([salesman, salesmanData]) => {
        // Create detailed sales list for this salesman (including returns)
        const salesDetails = salesmanData.sales
          .map(sale => {
            const time = new Date(sale.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })
            const date = new Date(sale.timestamp).toLocaleDateString()
            // Iterate through items in each sale
            const itemDetails = sale.items.map(item => `
              <div class="sale-item-detail">
                <span>${item.product || (sale.type === 'return' ? 'Return' : 'General Sale')}</span>
                <span>Rs. ${item.amount.toLocaleString()}</span>
              </div>
            `).join('')

            const billClass = sale.type === 'return' ? 'return-bill' : 'sale-bill';

            return `
              <div class="salesman-sale-item ${billClass}">
                <div class="sale-info">
                  <strong>Bill ID: ${sale.id}</strong>
                  <span class="sale-time">📅 ${date} 🕒 ${time}</span>
                </div>
                <div class="sale-items-container">
                  ${itemDetails}
                </div>
                <div class="sale-total-amount">
                    Total: Rs. ${sale.totalAmount.toLocaleString()}
                </div>
            </div>
            `
          })
          .join('')

        return `
          <div class="salesman-section">
            <div class="salesman-header" onclick="this.parentElement.classList.toggle('expanded')">
              <div class="salesman-summary">
                <h4>${salesman}</h4>
                <div class="salesman-stats">
                  <span>${salesmanData.billCount} bills</span>
                  <span class="amount-hidden" data-amount="${salesmanData.netAmount}">*****</span>
                  <span class="price-toggle-icon">👁️</span>
                </div>
              </div>
              <div class="expand-icon">▼</div>
            </div>
            <div class="salesman-details">
              ${salesDetails}
            </div>
          </div>
        `
      })
      .join('')

    document.getElementById("statementSalesmanBreakdown").innerHTML = 
      breakdownHtml || '<p class="loading">No sales data for this period.</p>'

    // Add event listeners for the toggle icons (this needs to be after innerHTML update)
    document.querySelectorAll('.price-toggle-icon').forEach(icon => {
        icon.addEventListener('click', function() {
            const amountSpan = this.previousElementSibling;
            if (amountSpan.classList.contains('amount-hidden')) {
                amountSpan.textContent = `Rs. ${Number(amountSpan.dataset.amount).toLocaleString()}`;
                amountSpan.classList.remove('amount-hidden');
            } else {
                amountSpan.textContent = '*****';
                amountSpan.classList.add('amount-hidden');
            }
        });
    });

  }

  async printReport(type) {
    if (type === "statement" && !this.requireStatementAccess()) return
    const accessToken = this.statementAccessToken
    let sales = [];
    let period = "";

    try {
      if (type === "daily") {
        const date = document.getElementById("reportDate").value;
        if (!date) {
          this.showMessage("Please select a date to print the daily report", "error");
          return;
        }
        sales = (await window.electronAPI.getDailySales(date)).filter(sale => sale.type !== "return");
        period = `Daily Report for ${new Date(date).toLocaleDateString()}`;
      } else if (type === "statement") {
        const fromDate = document.getElementById("fromDate").value;
        const toDate = document.getElementById("toDate").value;
        if (!fromDate || !toDate) {
          this.showMessage("Please select both from and to dates to print the statement", "error");
          return;
        }
        sales = await window.electronAPI.getDateRangeSales({ fromDate, toDate });
        period = `Statement Report from ${new Date(fromDate).toLocaleDateString()} to ${new Date(toDate).toLocaleDateString()}`;
      }

      if (type === "statement" && this.statementAccessToken !== accessToken) return
      if (sales.length === 0) {
        this.showMessage("No sales data to print for the selected period.", "info");
        return;
      }

      await window.electronAPI.printSalesReport({ sales, period, type });
      this.showMessage(`Report for ${period} sent to printer!`, "success");
    } catch (error) {
      console.error(`Error printing ${type} report:`, error);
      this.showMessage(`Error printing ${type} report`, "error");
    }
  }

  async printLastBillCopy() {
    try {
      const lastBill = await window.electronAPI.getLastBill();
      if (lastBill) {
        await window.electronAPI.printReceipt(lastBill);
        this.showMessage("Last bill copy sent to printer!", "success");
      } else {
        this.showMessage("No previous bill found to print.", "info");
      }
    } catch (error) {
      console.error("Error printing last bill copy:", error);
      this.showMessage("Error printing last bill copy", "error");
    }
  }

  calculateItemTotal(changedInput) {
    // If the changed input is a quantity field and is empty, set it to 1
    if (changedInput.id.startsWith('quantity_') && !changedInput.value) {
      changedInput.value = '1';
    }
    // Update the total amount
    this.updateTotalAmount();
  }

  updateTotalAmount() {
    let grandTotal = 0;
    let totalPairs = 0;
    for (let i = 1; i <= this.itemCount; i++) {
      const quantityInput = document.getElementById(`quantity_${i}`);
      const amountInput = document.getElementById(`amount_${i}`);
      
      if (quantityInput && amountInput) {
        const quantity = Number(quantityInput.value);
        const amount = Number(amountInput.value);
        if (Number.isSafeInteger(quantity) && quantity > 0 && Number.isFinite(amount) && amount > 0) {
          grandTotal += quantity * amount;
          totalPairs += quantity;
        }
      }
    }
    document.getElementById('totalBillAmount').textContent = `Rs. ${grandTotal.toLocaleString()}`;
    document.getElementById('totalBillPairs').textContent = totalPairs.toLocaleString();
  }

}

// Initialize the app when DOM is loaded
let app;
document.addEventListener("DOMContentLoaded", () => {
  app = new AlmaxiBillingApp()
})
