const { contextBridge, ipcRenderer } = require("electron")

contextBridge.exposeInMainWorld("electronAPI", {
  getSalesmen: () => ipcRenderer.invoke("get-salesmen"),
  addSalesman: (salesman) => ipcRenderer.invoke("add-salesman", salesman),
  removeSalesman: (id) => ipcRenderer.invoke("remove-salesman", id),
  saveBill: (bill) => ipcRenderer.invoke("save-bill", bill),
  getDailySales: (date) => ipcRenderer.invoke("get-daily-sales", date),
  getMonthlySales: (year, month) => ipcRenderer.invoke("get-monthly-sales", { year, month }),
  getYearlySales: (year) => ipcRenderer.invoke("get-yearly-sales", { year }),
  getDateRangeSales: (dateRange) => ipcRenderer.invoke("get-date-range-sales", dateRange),
  unlockStatements: (password) => ipcRenderer.invoke("unlock-statements", password),
  lockStatements: () => ipcRenderer.invoke("lock-statements"),
  printReceipt: (bill) => ipcRenderer.invoke("print-receipt", bill),
  saveReturn: (returnInfo) => ipcRenderer.invoke("save-return", returnInfo),
  printSalesReport: (reportData) => ipcRenderer.invoke("print-sales-report", reportData),
  getLastBill: () => ipcRenderer.invoke("get-last-bill"),
})

