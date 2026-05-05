<div align="center">

# Titan Ledger
### The Modern Personal Finance & Investment Management System

![React](https://img.shields.io/badge/React-18-blue?logo=react&logoColor=white)
![Electron](https://img.shields.io/badge/Electron-Desktop-purple?logo=electron&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.0+-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-Build-646CFF?logo=vite&logoColor=white)
![Tailwind](https://img.shields.io/badge/Tailwind_CSS-Styling-06B6D4?logo=tailwindcss&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-Database-003B57?logo=sqlite&logoColor=white)
![Status](https://img.shields.io/badge/Status-Active-success)

[Download Installer](https://github.com/SvnYearss/Titan/releases) • [Report Bug](https://github.com/SvnYearss/Titan/issues) • [Request Feature](https://github.com/SvnYearss/Titan/issues)

</div>

---

## 📖 About Titan Ledger

**Titan Ledger** is a high-performance, cross-platform desktop application designed for comprehensive personal financial management and investment tracking.

Unlike cloud-based finance apps that store your sensitive data on external servers, Titan Ledger operates completely locally. It leverages an embedded SQLite database to ensure your financial privacy while offering powerful features such as real-time investment tracking, detailed reporting, and an intuitive ledger system.

![Titian UI](image.png)

## 📑 Table of Contents
- [Key Features](#-key-features)
- [Project Structure](#-project-structure)
- [Installation](#-installation)
  - [For Users (Installer)](#method-1-download-installer-recommended)
  - [For Developers (Source)](#method-2-build-from-source)
- [Tech Stack](#-tech-stack)
- [License](#-license)

---

## ✨ Key Features

### 💰 Comprehensive Financial Tracking
* **Smart Ledger:** An intuitive interface to record, categorize, and manage your daily transactions.
* **Asset & Liability Management:** Keep track of your net worth across multiple accounts and asset types.
* **Customizable Dashboard:** Get a bird's-eye view of your financial health at a glance.

### 📈 Advanced Investment Portfolio
* **Real-time Market Data:** Integrated with Yahoo Finance API to provide live updates for stocks and investments.
* **Portfolio Analytics:** Track your investment performance, asset allocation, and historical data.

### 📊 Powerful Reporting
* **Interactive Charts:** Utilizes Recharts and D3 to generate beautiful, insightful visualizations of your cash flow and net worth.
* **Detailed Breakdowns:** Analyze your spending habits and income streams over customizable time periods.

### 🔒 Privacy First & Performance Focused
* **Offline-First Storage:** All financial data is securely stored locally on your machine using SQLite (via sql.js).
* **Cross-Platform:** Built with Electron, offering a seamless desktop experience on Windows, macOS, and Linux.
* **Lightning Fast:** Instant interactions and zero-latency data querying.

---

## 📂 Project Structure

```text
titan2.0/
├── electron/               # Electron main process
├── src/                    # React + Vite Application
│   ├── components/         # Reusable UI Components
│   ├── pages/              # Main utility views (Dashboard, Ledger, Investments, Reports, Settings)
│   ├── stores/             # Global State Management (Zustand)
│   ├── App.tsx             # Root React component
│   └── index.css           # Global Tailwind styles
├── vite.config.ts          # Vite build configuration
└── package.json            # Project dependencies and scripts
```

---

## 🚀 Installation

### Method 1: Download Installer (Recommended)
The easiest way to get started is to download the pre-built installer.

1.  Go to the [Releases](https://github.com/SvnYearss/Titan/releases) page.  
2.  Download the latest installer for your OS (e.g., `.exe` for Windows, `.dmg` for macOS, `.AppImage` for Linux).
3.  Run the installer to set up Titan Ledger on your machine.

### Method 2: Build from Source
If you want to modify the code or run it in a development environment, you can build it yourself.

1.  **Clone the repository:**
    ```bash
    git clone https://github.com/SvnYearss/Titan.git
    cd Titan
    ```

2.  **Install Dependencies:**
    ```bash
    npm install
    ```

3.  **Run Development Mode:**
    This will start both the Vite development server and the Electron application context.
    ```bash
    npm run electron:dev
    ```

4.  **Building for Production:**
    To create standalone executables:
    ```bash
    npm run build
    ```
    The output files will be generated in the `release/` directory.

---

## 🛠 Tech Stack

**Frontend:**
*   React v18
*   TypeScript
*   Vite
*   Tailwind CSS
*   Zustand (State Management)
*   Recharts & D3 (Data Visualization)

**Backend / Core:**
*   Electron
*   sql.js (SQLite WebAssembly Database)
*   yahoo-finance2 (Investment Data Analytics)

---

## 📄 License
Distributed under the MIT License.
