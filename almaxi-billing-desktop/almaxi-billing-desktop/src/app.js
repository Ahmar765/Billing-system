class AlmaxiBillingApp {
  constructor() {
    this.currentPage = "billing"
    this.salesmen = []
    this.itemCount = 1 // Initialize item count for billing
    this.init()
  }

  async init() {
    this.setupNavigation()
    this.setupForms()
    await this.loadSalesmen()
    this.setDefaultDate()
    this.updateTotalAmount(); // Initialize total amount display
  }

  setupNavigation() {
    const navButtons = document.querySelectorAll(".nav-btn")
    const pages = document.querySelectorAll(".page")

    navButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        const targetPage = btn.dataset.page

        // Update nav buttons
        navButtons.forEach((b) => b.classList.remove("active"))
        btn.classList.add("active")

        // Update pages
        pages.forEach((p) => p.classList.remove("active"))
        document.getElementById(targetPage).classList.add("active")

        this.currentPage = targetPage

        if (targetPage === "reports") {
          this.loadDailyReport()
        } else if (targetPage === "label-print") {
          this.loadLabelHistory()
        } else if (targetPage === "statements") {
          this.setDefaultStatementDates()
        }
      })
    })
  }

  setupForms() {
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
          this.updateTotalAmount();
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

    // Label printing form
    const labelForm = document.getElementById("labelForm");
    if (labelForm) {
        labelForm.addEventListener("submit", async (e) => {
            e.preventDefault();
            const shoeName = document.getElementById("labelShoeName").value.trim();
            const price = document.getElementById("labelPrice").value.trim();

            if (!shoeName || !price) {
                this.showMessage("Please fill in all fields", "error");
                return;
            }

            console.log("App.js - Sending print-label data:", { shoeName, price });

            // Call main process to generate and print the label
            await window.electronAPI.printLabel({ shoeName, price });
            this.showMessage("Label sent to printer!", "success");
            
            // Reload label history to show the new label
            this.loadLabelHistory();
        });
    }

    // Label preview live update
    function updateLabelPreview() {
        const labelShoeNameEl = document.getElementById("labelShoeName");
        const labelPriceEl = document.getElementById("labelPrice");
        const previewShoeNameEl = document.getElementById("previewShoeName");
        const previewPriceEl = document.getElementById("previewPrice");

        const shoeName = labelShoeNameEl ? labelShoeNameEl.value : "pumipi ladies";
        const price = labelPriceEl ? labelPriceEl.value : "1699";

        if (previewShoeNameEl) {
            previewShoeNameEl.textContent = shoeName;
        }
        if (previewPriceEl) {
            previewPriceEl.textContent = `Rs: ${price}`;
        }
    }

    ["labelShoeName", "labelPrice"].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.addEventListener("input", updateLabelPreview);
    });

    // Update preview on page load
    updateLabelPreview();

    // Urdu Keyboard functionality
    const urduKeyboard = document.getElementById('urduKeyboard');
    const toggleKeyboardBtn = document.getElementById('toggleUrduKeyboard');
    const closeKeyboardBtn = document.getElementById('closeKeyboard');
    const labelShoeNameInput = document.getElementById('labelShoeName');
    let activeInput = null;

    // Toggle keyboard visibility
    toggleKeyboardBtn.addEventListener('click', () => {
        if (urduKeyboard.style.display === 'none' || urduKeyboard.style.display === '') {
            urduKeyboard.style.display = 'block';
            activeInput = labelShoeNameInput;
            labelShoeNameInput.focus();
        } else {
            urduKeyboard.style.display = 'none';
        }
    });

    // Close keyboard
    closeKeyboardBtn.addEventListener('click', () => {
        urduKeyboard.style.display = 'none';
    });

    // Handle key clicks
    document.querySelectorAll('.key').forEach(key => {
        key.addEventListener('click', () => {
            if (!activeInput) return;

            const keyText = key.textContent;
            
            if (key.classList.contains('space-key')) {
                // Add space
                const cursorPos = activeInput.selectionStart;
                const textBefore = activeInput.value.substring(0, cursorPos);
                const textAfter = activeInput.value.substring(activeInput.selectionEnd);
                activeInput.value = textBefore + ' ' + textAfter;
                activeInput.setSelectionRange(cursorPos + 1, cursorPos + 1);
            } else if (key.classList.contains('backspace-key')) {
                // Handle backspace
                const cursorPos = activeInput.selectionStart;
                if (cursorPos > 0) {
                    const textBefore = activeInput.value.substring(0, cursorPos - 1);
                    const textAfter = activeInput.value.substring(activeInput.selectionEnd);
                    activeInput.value = textBefore + textAfter;
                    activeInput.setSelectionRange(cursorPos - 1, cursorPos - 1);
                }
            } else {
                // Add Urdu character
                const cursorPos = activeInput.selectionStart;
                const textBefore = activeInput.value.substring(0, cursorPos);
                const textAfter = activeInput.value.substring(activeInput.selectionEnd);
                activeInput.value = textBefore + keyText + textAfter;
                activeInput.setSelectionRange(cursorPos + 1, cursorPos + 1);
            }
            
            // Update preview
            updateLabelPreview();
            activeInput.focus();
        });
    });

    // Set active input when clicking on shoe name field
    labelShoeNameInput.addEventListener('focus', () => {
        activeInput = labelShoeNameInput;
    });

    // Label search functionality
    const labelSearchInput = document.getElementById('labelSearchInput');
    if (labelSearchInput) {
        labelSearchInput.addEventListener('input', (e) => {
            this.filterLabelHistory(e.target.value);
        });
        
        // Set active input when clicking on search field for Urdu keyboard
        labelSearchInput.addEventListener('focus', () => {
            activeInput = labelSearchInput;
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
    const category = document.getElementById("category").value

    if (!salesman) {
      this.showMessage("Please select a salesman", "error")
      return
    }

    const items = []
    let totalAmount = 0
    for (let i = 1; i <= this.itemCount; i++) {
      const quantityInput = document.getElementById(`quantity_${i}`)
      const amountInput = document.getElementById(`amount_${i}`)
      
      const quantity = quantityInput ? Number.parseInt(quantityInput.value) : 1
      const amount = amountInput ? Number.parseInt(amountInput.value) : 0
      
      // Only add item if amount is a valid number and greater than zero
      if (!isNaN(amount) && amount > 0) {
        const itemTotal = quantity * amount
        items.push({ 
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
        category,
        items,
        totalAmount,
      })

      // Print receipt
      await window.electronAPI.printReceipt(bill)

      // Clear form and reset items
      document.getElementById("salesman").value = ""
      document.getElementById("category").value = ""
      document.getElementById("billingItems").innerHTML = `
        <div class="item-group" id="item_group_1">
            <div class="form-group">
                <label for="amount_1">Amount (Rs.):</label>
                <input type="number" id="amount_1" min="1">
                <label for="quantity_1" style="margin-left: 10px;">Qty:</label>
                <input type="number" id="quantity_1" min="1" value="1" style="width: 60px; display: inline-block; margin-right: 10px;">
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
    } catch (error) {
      console.error("Error processing return:", error)
      this.showMessage("Error processing return", "error")
    }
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
    // Calculate net total revenue (sales minus returns)
    const totalRevenue = sales.reduce((sum, sale) => sum + sale.totalAmount, 0)
    // Calculate total number of items sold (excluding returns)
    const totalItemsSold = sales.filter(sale => sale.type !== 'return').reduce((sum, sale) => sum + sale.items.length, 0);

    // Update summary
    document.getElementById("totalRevenue").innerHTML = `
      <span class="amount-hidden" data-amount="${totalRevenue}">*****</span>
      <span class="price-toggle-icon">👁️</span>
    `
    document.getElementById("totalSales").textContent = totalItemsSold

    // Group all sales by salesman and calculate net amounts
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

    document.getElementById("salesmanBreakdown").innerHTML = 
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
          <div class="form-group">
              <label for="amount_${this.itemCount}">Amount (Rs.):</label>
              <input type="number" id="amount_${this.itemCount}" min="1">
              <label for="quantity_${this.itemCount}" style="margin-left: 10px;">Qty:</label>
              <input type="number" id="quantity_${this.itemCount}" min="1" value="1" style="width: 60px; display: inline-block; margin-right: 10px;">
              <button type="button" class="remove-item-btn" data-id="${this.itemCount}" style="margin-left: 10px;">X</button>
          </div>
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
      this.displayStatementReport(sales, fromDate, toDate)
    } catch (error) {
      console.error("Error loading statement report:", error)
      this.showMessage(`Error loading statement report: ${error.message}`, "error")
    }
  }

  displayStatementReport(sales, fromDate, toDate) {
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
    let sales = [];
    let period = "";

    try {
      if (type === "daily") {
        const date = document.getElementById("reportDate").value;
        if (!date) {
          this.showMessage("Please select a date to print the daily report", "error");
          return;
        }
        sales = await window.electronAPI.getDailySales(date);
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
    for (let i = 1; i <= this.itemCount; i++) {
      const quantityInput = document.getElementById(`quantity_${i}`);
      const amountInput = document.getElementById(`amount_${i}`);
      
      if (quantityInput && amountInput) {
        const quantity = Number(quantityInput.value) || 1;
        const amount = Number(amountInput.value) || 0;
        grandTotal += quantity * amount;
      }
    }
    document.getElementById('totalBillAmount').textContent = `Rs. ${grandTotal.toLocaleString()}`;
  }

  async loadLabelHistory() {
    try {
      const history = await window.electronAPI.getLabelHistory();
      this.labelHistory = history; // Store full history for filtering
      this.displayLabelHistory(history);
    } catch (error) {
      console.error("Error loading label history:", error);
      this.showMessage("Error loading label history", "error");
    }
  }

  displayLabelHistory(history) {
    const historyList = document.getElementById("labelHistoryList");
    
    if (history.length === 0) {
      historyList.innerHTML = '<p class="loading">No previous labels found.</p>';
      return;
    }

    historyList.innerHTML = history
      .map(label => {
        const date = new Date(label.timestamp).toLocaleDateString();
        const time = new Date(label.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
        
        return `
          <div class="history-item" data-label-id="${label.id}">
            <button class="history-item-reprint" onclick="event.stopPropagation(); app.reprintLabel('${label.shoeName}', '${label.barcode}', '${label.price}')">🖨️</button>
            <div class="history-item-name">${label.shoeName}</div>
            <div class="history-item-price">Rs. ${label.price}</div>
            <div class="history-item-date">${date} ${time}</div>
          </div>
        `;
      })
      .join('');

    // Add click event listeners to history items
    document.querySelectorAll('.history-item').forEach(item => {
      item.addEventListener('click', (e) => {
        if (e.target.classList.contains('history-item-reprint')) return;
        
        const labelId = item.dataset.labelId;
        const label = history.find(l => l.id === labelId);
        if (label) {
          this.fillLabelForm(label);
        }
      });
    });
  }

  fillLabelForm(label) {
    document.getElementById("labelShoeName").value = label.shoeName;
    document.getElementById("labelPrice").value = label.price;
    
    // Update preview
    document.getElementById("previewShoeName").textContent = label.shoeName;
    document.getElementById("previewPrice").textContent = `Rs:${label.price}`;
    
    // Update barcode preview
    const previewBarcodeEl = document.getElementById("previewBarcode");
    if (previewBarcodeEl) {
      JsBarcode(previewBarcodeEl, label.barcode, {
        format: "CODE128",
        displayValue: false,
        width: 2,
        height: 50,
        margin: 0,
        fontSize: 14,
        textMargin: 4
      });
    }
  }

  async reprintLabel(shoeName, barcode, price) {
    try {
      await window.electronAPI.printLabel({ shoeName, barcode, price });
      this.showMessage("Label reprinted successfully!", "success");
      this.loadLabelHistory(); // Refresh history to show updated timestamp
    } catch (error) {
      console.error("Error reprinting label:", error);
      this.showMessage("Error reprinting label", "error");
    }
  }

  filterLabelHistory(searchTerm) {
    if (!this.labelHistory) return;
    
    const filteredHistory = this.labelHistory.filter(label => {
      const nameMatch = label.shoeName.toLowerCase().includes(searchTerm.toLowerCase());
      const priceMatch = label.price.toString().includes(searchTerm);
      return nameMatch || priceMatch;
    });
    
    this.displayLabelHistory(filteredHistory);
  }

}

// Initialize the app when DOM is loaded
let app;
document.addEventListener("DOMContentLoaded", () => {
  app = new AlmaxiBillingApp()
})
