const { app, BrowserWindow, ipcMain, dialog, shell } = require("electron")
const path = require("path")
const fs = require("fs").promises
const fssync = require("fs")
const PDFDocument = require('pdfkit');
const bwipjs = require('bwip-js');

let mainWindow

// Resolve data path to user data directory for persistence across updates
function getDataPath(relativePath) {
  return path.join(app.getPath("userData"), relativePath)
}

// Get local date string in YYYY-MM-DD based on system timezone
function getLocalDateString() {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, "0")
  const day = String(now.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

// Legacy: path where data was previously stored (inside resources)
function getResourcePath(relativePath) {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, relativePath)
  }
  return path.join(__dirname, "..", relativePath)
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, "preload.js"),
    },
    icon: path.join(__dirname, "../assets/icon.ico"),
    show: false,
  })

  mainWindow.loadFile("src/index.html")
  mainWindow.once("ready-to-show", () => {
    mainWindow.show()
  })

  if (process.argv.includes("--dev")) {
    mainWindow.webContents.openDevTools()
  }
}

app.whenReady().then(createWindow)

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit()
  }
})

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow()
  }
})

// Ensure data directories exist in the persistent userData location
async function ensureDirectories() {
  const dataDir = getDataPath("data")
  const salesDir = path.join(dataDir, "sales")
  const salesmenFile = path.join(dataDir, "salesmen.json")
  const settingsFile = path.join(dataDir, "settings.json")

  try {
    await fs.mkdir(dataDir, { recursive: true })
    await fs.mkdir(salesDir, { recursive: true })

    // Create salesmen.json if it doesn't exist
    try {
      await fs.access(salesmenFile)
    } catch {
      await fs.writeFile(salesmenFile, JSON.stringify([]))
    }

    // Create settings.json if it doesn't exist
    try {
      await fs.access(settingsFile)
    } catch {
      await fs.writeFile(settingsFile, JSON.stringify({}))
    }

    // Create label-history.json if it doesn't exist
    const labelHistoryFile = path.join(dataDir, "label-history.json")
    try {
      await fs.access(labelHistoryFile)
    } catch {
      await fs.writeFile(labelHistoryFile, JSON.stringify([]))
    }
  } catch (error) {
    console.error("Error creating directories:", error)
  }
}

// Copy any legacy data from resources/data to userData/data (one-time migration)
async function migrateDataIfNeeded() {
  try {
    const userDataDir = getDataPath("data")
    const userSalesDir = path.join(userDataDir, "sales")
    const salesmenFile = path.join(userDataDir, "salesmen.json")
    const migrationMarker = path.join(userDataDir, ".migration_done")

    // If migration already completed, skip
    if (fssync.existsSync(migrationMarker)) {
      return
    }

    // Detect if user already has any data (sales files or salesmen.json)
    let hasSalesFiles = false
    try {
      const userSalesFiles = await fs.readdir(userSalesDir)
      hasSalesFiles = Array.isArray(userSalesFiles) && userSalesFiles.some(name => name.endsWith('.json'))
    } catch {}

    const hasSalesmen = fssync.existsSync(salesmenFile)
    if (hasSalesFiles || hasSalesmen) {
      // Mark migration as done to avoid future checks
      try { await fs.writeFile(migrationMarker, new Date().toISOString()) } catch {}
      return
    }

    const legacyDataDir = getResourcePath("data")
    if (!fssync.existsSync(legacyDataDir)) {
      return
    }

    async function copyDirRecursive(src, dest) {
      await fs.mkdir(dest, { recursive: true })
      const entries = await fs.readdir(src, { withFileTypes: true })
      for (const entry of entries) {
        const srcPath = path.join(src, entry.name)
        const destPath = path.join(dest, entry.name)
        if (entry.isDirectory()) {
          await copyDirRecursive(srcPath, destPath)
        } else {
          try {
            // Do not overwrite existing files
            if (!fssync.existsSync(destPath)) {
              await fs.copyFile(srcPath, destPath)
            }
          } catch (err) {
            console.error("Error copying file during migration:", err)
          }
        }
      }
    }

    await copyDirRecursive(legacyDataDir, userDataDir)
    console.log("Data migration complete: copied legacy data to userData directory")
    try { await fs.writeFile(migrationMarker, new Date().toISOString()) } catch {}
  } catch (error) {
    console.error("Error during data migration:", error)
  }
}

ensureDirectories().then(migrateDataIfNeeded)

// IPC Handlers
ipcMain.handle("get-salesmen", async () => {
  try {
    const salesmenFile = path.join(getDataPath("data"), "salesmen.json")
    const data = await fs.readFile(salesmenFile, "utf8")
    return JSON.parse(data)
  } catch (error) {
    console.error("Error reading salesmen:", error)
    return []
  }
})

ipcMain.handle("add-salesman", async (event, salesman) => {
  try {
    const salesmenFile = path.join(getDataPath("data"), "salesmen.json")
    const data = await fs.readFile(salesmenFile, "utf8")
    const salesmen = JSON.parse(data)

    const newSalesman = {
      id: Date.now().toString(),
      name: salesman.name,
      
      dateAdded: new Date().toISOString(),
    }

    salesmen.push(newSalesman)
    await fs.writeFile(salesmenFile, JSON.stringify(salesmen, null, 2))
    return newSalesman
  } catch (error) {
    console.error("Error adding salesman:", error)
    throw error
  }
})

ipcMain.handle("remove-salesman", async (event, id) => {
  try {
    const salesmenFile = path.join(getDataPath("data"), "salesmen.json")
    const data = await fs.readFile(salesmenFile, "utf8")
    let salesmen = JSON.parse(data)

    const initialLength = salesmen.length;
    salesmen = salesmen.filter(salesman => salesman.id !== id);

    if (salesmen.length === initialLength) {
        throw new Error("Salesman not found.");
    }

    await fs.writeFile(salesmenFile, JSON.stringify(salesmen, null, 2))
    return true
  } catch (error) {
    console.error("Error removing salesman:", error)
    throw error
  }
})


ipcMain.handle("save-bill", async (event, bill) => {
  try {
    const today = getLocalDateString()
    const salesFile = path.join(getDataPath("data"), "sales", `${today}.json`)

    let sales = []
    try {
      const data = await fs.readFile(salesFile, "utf8")
      sales = JSON.parse(data)
    } catch {
      // File doesn't exist yet
    }

    const newBill = {
      id: Date.now().toString(),
      salesman: bill.salesman,
      category: bill.category,
      items: bill.items,
      totalAmount: bill.totalAmount,
      timestamp: new Date().toISOString(),
    }

    sales.push(newBill)
    await fs.writeFile(salesFile, JSON.stringify(sales, null, 2))
    return newBill
  } catch (error) {
    console.error("Error saving bill:", error)
    throw error
  }
})

ipcMain.handle("save-return", async (event, returnInfo) => {
  try {
    const today = getLocalDateString()
    const salesFile = path.join(getDataPath("data"), "sales", `${today}.json`)

    let sales = []
    try {
      const data = await fs.readFile(salesFile, "utf8")
      sales = JSON.parse(data)
    } catch {
      // File doesn't exist yet
    }

    const newReturn = {
      id: Date.now().toString(),
      salesman: returnInfo.salesman,
      items: [{ product: "Return", amount: -Number.parseInt(returnInfo.amount) }], // Store as a single item in items array
      totalAmount: -Number.parseInt(returnInfo.amount), // Store as negative total amount
      timestamp: new Date().toISOString(),
      type: "return", // Mark as return
    }

    sales.push(newReturn)
    await fs.writeFile(salesFile, JSON.stringify(sales, null, 2))
    return newReturn
  } catch (error) {
    console.error("Error saving return:", error)
    throw error
  }
})

ipcMain.handle("get-daily-sales", async (event, date) => {
  try {
    const salesFile = path.join(getDataPath("data"), "sales", `${date}.json`)
    const data = await fs.readFile(salesFile, "utf8")
    return JSON.parse(data)
  } catch (error) {
    return []
  }
})

ipcMain.handle("get-date-range-sales", async (event, { fromDate, toDate }) => {
  try {
    const salesDir = path.join(getDataPath("data"), "sales")
    const files = await fs.readdir(salesDir)
    
    const sales = []
    const from = new Date(fromDate)
    const to = new Date(toDate)
    
    for (const file of files) {
      if (file.endsWith(".json")) {
        const fileDate = new Date(file.split(".")[0])
        if (fileDate >= from && fileDate <= to) {
          const data = await fs.readFile(path.join(salesDir, file), "utf8")
          const fileSales = JSON.parse(data)
          // Add date to each sale record
          fileSales.forEach(sale => {
            sale.date = file.split(".")[0]
          })
          sales.push(...fileSales)
        }
      }
    }
    return sales
  } catch (error) {
    console.error("Error reading date range sales:", error)
    throw error;
  }
})

ipcMain.handle("get-last-bill", async () => {
  try {
    const salesDir = path.join(getDataPath("data"), "sales")
    const files = await fs.readdir(salesDir)

    let allBills = []
    for (const file of files) {
      if (file.endsWith(".json")) {
        const data = await fs.readFile(path.join(salesDir, file), "utf8")
        allBills.push(...JSON.parse(data))
      }
    }

    if (allBills.length === 0) {
      return null // No bills found
    }

    // Sort bills by timestamp in descending order to get the last one
    allBills.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))

    return allBills[0]
  } catch (error) {
    console.error("Error getting last bill:", error)
    return null
  }
})

ipcMain.handle("print-receipt", async (event, bill) => {
  try {
    // Generate receipt HTML
    const date = new Date(bill.timestamp)
    const day = String(date.getDate()).padStart(2, '0')
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const year = date.getFullYear()
    const dateStr = `${day}-${month}-${year}`
    const timeStr = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })

    const itemsHtml = bill.items.map(item => `
      <div style="display:flex; justify-content:space-between; width:100%; margin-top:4px;">
          <span>${item.product || "General Sale"} ${item.quantity && item.quantity > 1 ? `(${item.quantity} x Rs.${item.amount})` : ''}</span>
          <span>Rs. ${(item.total || item.amount).toLocaleString()}</span>
      </div>
    `).join("")

    const html = `
    <html>
    <body style="margin:0; padding:0; font-family:Helvetica,Arial,sans-serif;">
      <div style="width:320px; border:1px solid #ccc; padding:10px; box-sizing:border-box; display:flex; flex-direction:column; align-items:center;">
        <div style="font-size:24px; font-weight:bold;">AL-MAXI SHOES</div>
        <div style="font-size:10px;">Kachahry Bazar </div>
        <div style="font-size:18px; margin:4px 0;">Customer Bill Receipt</div>
        <div style="margin:8px 0; color:#black; font-size:14px; font-weight:bold;">⚠️ No change and return after 8 days ⚠️</div>
        <div style="margin:8px 0;">Date: ${dateStr}</div>
        <div style="margin:8px 0;">Time: ${timeStr}</div>
        <div style="margin:8px 0;">Salesman: ${bill.salesman}</div>
        <div style="margin:8px 0;">Category: ${bill.category || 'Shoes'}</div>
        <div style="width:100%; border-top:1px dashed #ccc; margin:8px 0; padding-top:8px;"></div>
        <div style="width:100%;">
          <div style="display:flex; justify-content:space-between; width:100%; font-weight:bold; padding-bottom:4px; border-bottom:1px solid #ccc;">
              <span>Item</span><span>Amount</span>
          </div>
          ${itemsHtml}
          <div style="width:100%; border-top:1px dashed #ccc; margin:8px 0; padding-top:8px;"></div>
          <div style="display:flex; justify-content:space-between; width:100%; font-size:18px; font-weight:bold;">
              <span>TOTAL:</span><span>Rs. ${bill.totalAmount.toLocaleString()}</span>
          </div>
        </div>
        <div style="margin-top:12px; font-size:12px;">Contact us : 03336696039</div>
        <div style="margin-top:16px; font-size:12px; text-align:center;">Thank you for your business!</div>
      </div>
    </body>
    </html>
    `;

    // Create a hidden BrowserWindow for printing
    let printWindow = new BrowserWindow({
      width: 350,
      height: 600,
      show: false,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
      }
    });

    console.log("Generated HTML for print window:", html);
    printWindow.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    console.log("Print window loaded URL.");
    printWindow.webContents.on('did-finish-load', () => {
      printWindow.webContents.print({ silent: false, printBackground: true }, (success, errorType) => {
        if (!success) console.error('Print failed:', errorType);
        printWindow.close();
      });
    });
    return true;
  } catch (error) {
    console.error("Error printing receipt:", error)
    throw error
  }
})

ipcMain.handle("print-sales-report", async (event, { sales, period }) => {
  try {
    // Calculate net total revenue (sales minus returns)
    const totalRevenue = sales.reduce((sum, sale) => sum + sale.totalAmount, 0);
    const totalTransactions = sales.filter(sale => sale.type !== 'return').length;

    // Group sales by salesman and calculate net amounts
    const salesBySalesman = {};
    sales.forEach(sale => {
      if (!salesBySalesman[sale.salesman]) {
        salesBySalesman[sale.salesman] = {
          netAmount: 0,
          billCount: 0
        };
      }
      salesBySalesman[sale.salesman].netAmount += sale.totalAmount;
      if (sale.type !== 'return') {
        salesBySalesman[sale.salesman].billCount++;
      }
    });

    // Create salesman summary HTML
    const salesmanSummaryHtml = Object.entries(salesBySalesman)
      .map(([salesman, data]) => `
        <div style="display: flex; justify-content: space-between; padding: 10px; border-bottom: 1px solid #eee;">
          <div style="font-weight: bold;">${salesman}</div>
          <div style="display: flex; gap: 20px;">
            <span>${data.billCount} bills</span>
            <span style="font-weight: bold;">Rs. ${data.netAmount.toLocaleString()}</span>
          </div>
        </div>
      `).join('');

    const html = `
    <html>
    <head>
        <title>${period} Sales Report</title>
        <style>
            body { font-family: Arial, sans-serif; margin: 20px; }
            .report-container { width: 100%; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #ccc; box-shadow: 0 0 10px rgba(0,0,0,0.1); }
            h1 { text-align: center; color: #333; margin-bottom: 20px; }
            .summary { display: flex; justify-content: space-around; margin-bottom: 30px; border-bottom: 2px solid #333; padding-bottom: 15px; }
            .summary-item { text-align: center; }
            .summary-item h3 { margin: 0; color: #555; font-size: 1.1em; }
            .summary-item p { font-size: 1.4em; font-weight: bold; color: #333; margin: 5px 0; }
            .salesman-breakdown { margin-top: 20px; }
            .salesman-breakdown h2 { color: #333; border-bottom: 1px solid #ccc; padding-bottom: 10px; }
            .total-row { display: flex; justify-content: space-between; padding: 15px 10px; background-color: #f0f0f0; font-weight: bold; font-size: 1.1em; border-top: 2px solid #333; margin-top: 10px; }
        </style>
    </head>
    <body>
      <div class="report-container">
        <h1>ALMAXI SHOES</h1>
        <h2 style="text-align: center; margin-bottom: 30px;">${period}</h2>
        <div class="summary">
          <div class="summary-item">
            <h3>Total Revenue</h3>
            <p>Rs. ${totalRevenue.toLocaleString()}</p>
          </div>
          <div class="summary-item">
            <h3>Total Bills</h3>
            <p>${totalTransactions}</p>
          </div>
        </div>
        <div class="salesman-breakdown">
          <h2>Salesman Breakdown</h2>
          ${salesmanSummaryHtml}
          <div class="total-row">
            <span>TOTAL:</span>
            <span>Rs. ${totalRevenue.toLocaleString()}</span>
          </div>
        </div>
      </div>
    </body>
    </html>
    `;

    let printWindow = new BrowserWindow({
      width: 600,
      height: 800,
      show: false,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
      }
    });

    printWindow.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    printWindow.webContents.on('did-finish-load', () => {
      printWindow.webContents.print({ silent: false, printBackground: true }, (success, errorType) => {
        if (!success) console.error('Print failed:', errorType);
        printWindow.close();
      });
    });
    return true;
  } catch (error) {
    console.error("Error printing sales report:", error)
    throw error
  }
})

// Label history handlers
ipcMain.handle("get-label-history", async () => {
  try {
    const labelHistoryFile = path.join(getDataPath("data"), "label-history.json")
    const data = await fs.readFile(labelHistoryFile, "utf8")
    return JSON.parse(data)
  } catch (error) {
    console.error("Error reading label history:", error)
    return []
  }
})

ipcMain.handle("save-label-to-history", async (event, labelData) => {
  try {
    const labelHistoryFile = path.join(getDataPath("data"), "label-history.json")
    let history = []
    
    try {
      const data = await fs.readFile(labelHistoryFile, "utf8")
      history = JSON.parse(data)
    } catch {
      // File doesn't exist yet or is empty
    }

    const newLabel = {
      id: Date.now().toString(),
      shoeName: labelData.shoeName,
      price: labelData.price,
      barcode: labelData.barcode,
      timestamp: new Date().toISOString()
    }

    // Add to beginning of array (most recent first)
    history.unshift(newLabel)
    
    // Keep only last 50 labels to prevent file from growing too large
    if (history.length > 50) {
      history = history.slice(0, 50)
    }

    await fs.writeFile(labelHistoryFile, JSON.stringify(history, null, 2))
    return newLabel
  } catch (error) {
    console.error("Error saving label to history:", error)
    throw error
  }
})

ipcMain.handle("print-label", async (event, { shoeName, price }) => {
  console.log("Received print-label request:", { shoeName, price });

  // Save label to history first (only if it's a new unique combination)
  try {
    const labelHistoryFile = path.join(getDataPath("data"), "label-history.json")
    let history = []
    
    try {
      const data = await fs.readFile(labelHistoryFile, "utf8")
      history = JSON.parse(data)
    } catch {
      // File doesn't exist yet or is empty
    }

    // Check if this exact combination already exists
    const existingLabel = history.find(label => 
      label.shoeName.toLowerCase() === shoeName.toLowerCase() && 
      label.price === price
    )

    if (!existingLabel) {
      // Only add if it doesn't already exist
      const newLabel = {
        id: Date.now().toString(),
        shoeName: shoeName,
        price: price,
        timestamp: new Date().toISOString()
      }

      // Add to beginning of array (most recent first)
      history.unshift(newLabel)
      
      // Keep only last 50 labels to prevent file from growing too large
      if (history.length > 50) {
        history = history.slice(0, 50)
      }

      await fs.writeFile(labelHistoryFile, JSON.stringify(history, null, 2))
    } else {
      // Update timestamp of existing label to show it was recently printed
      existingLabel.timestamp = new Date().toISOString()
      // Move to front of array
      history = history.filter(label => label.id !== existingLabel.id)
      history.unshift(existingLabel)
      await fs.writeFile(labelHistoryFile, JSON.stringify(history, null, 2))
    }
  } catch (error) {
    console.error("Error saving label to history:", error)
  }

  // Create HTML for the label (50mm x 25mm = ~189px x 94px at 96 DPI)
  // Simple label without barcode - company name, shoe name, and price
  const html = `
  <html>
  <body style="margin:0; padding:0; font-family:Helvetica,Arial,sans-serif;">
      <div style="width:189px; height:94px; border:2px solid #333; padding:8px; box-sizing:border-box; display:flex; flex-direction:column; align-items:center; justify-content:center; background-color:#f9f9f9;">
          <div style="font-size:12px; font-weight:bold; margin-bottom:4px; color:#000; text-transform:uppercase; letter-spacing:1px;">ALMAXI SHOES</div>
          <div style="font-size:18px; font-weight:bold; margin-bottom:4px; text-align:center; line-height:1.1; color:#333;">${shoeName}</div>
          <div style="font-size:16px; font-weight:bold; margin-top:2px; color:#000;">Rs:${price}</div>
      </div>
  </body>
  </html>
  `;

  // Create a hidden BrowserWindow for printing (same method as receipt)
  let printWindow = new BrowserWindow({
      width: 200,
      height: 120,
      show: false,
      webPreferences: {
          nodeIntegration: false,
          contextIsolation: true,
      }
  });

  console.log("Generated HTML for label print window:", html);
  printWindow.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
  printWindow.webContents.on('did-finish-load', () => {
      printWindow.webContents.print({ silent: false, printBackground: true }, (success, errorType) => {
          if (!success) console.error('Label print failed:', errorType);
          printWindow.close();
      });
  });
  return true;
}); 