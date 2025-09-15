const { execSync } = require("child_process")
const fs = require("fs")
const path = require("path")

console.log("🚀 Building Almaxi Billing System for Windows...")

// Ensure data directory structure exists in the built app
const dataDir = path.join(__dirname, "../data")
const salesDir = path.join(dataDir, "sales")

if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true })
  console.log("✅ Created data directory")
}

if (!fs.existsSync(salesDir)) {
  fs.mkdirSync(salesDir, { recursive: true })
  console.log("✅ Created sales directory")
}

// Create initial salesmen.json if it doesn't exist
const salesmenFile = path.join(dataDir, "salesmen.json")
if (!fs.existsSync(salesmenFile)) {
  fs.writeFileSync(salesmenFile, JSON.stringify([], null, 2))
  console.log("✅ Created initial salesmen.json")
}

// Build the application
try {
  console.log("📦 Installing dependencies...")
  execSync("npm install", { stdio: "inherit" })

  console.log("🔨 Building Windows executable...")
  execSync("npm run build:win", { stdio: "inherit" })

  console.log("✅ Build completed successfully!")
  console.log('📁 Check the "dist" folder for the Windows installer.')
} catch (error) {
  console.error("❌ Build failed:", error.message)
  process.exit(1)
}
