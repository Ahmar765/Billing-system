const bill = await window.electronAPI.saveBill({
  salesman,
  category, // Pass the single category
  items, // Pass all items
  totalAmount, // Pass total amount
})

// Print receipt
await window.electronAPI.printReceipt(bill)

// Clear form and reset items 