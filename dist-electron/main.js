"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
const path_1 = __importDefault(require("path"));
const fs_1 = __importDefault(require("fs"));
const database_sqljs_1 = require("./services/database-sqljs");
const finance_1 = require("./services/finance");
let mainWindow = null;
let db;
const financeService = new finance_1.FinanceService();
console.log("!!! STARTING NEW VERSION [TIMESTAMP: " + new Date().toISOString() + "] !!!"); // DEBUG TRACER
console.log("!!! IF YOU DO NOT SEE THIS, THE APP DID NOT REBUILD !!!"); // DEBUG TRACER
function createWindow() {
    const preloadPath = path_1.default.join(__dirname, 'preload.js');
    console.log('[Main] Preload path:', preloadPath);
    mainWindow = new electron_1.BrowserWindow({
        width: 1400,
        height: 900,
        minWidth: 1200,
        minHeight: 700,
        webPreferences: {
            preload: preloadPath,
            contextIsolation: true,
            nodeIntegration: false,
        },
        autoHideMenuBar: true, // Keep menu bar hidden but accessible with Alt
    });
    // 开发环境加载 Vite 开发服务器
    const devServerUrl = process.env.VITE_DEV_SERVER_URL || 'http://localhost:5173';
    // Check if we are in dev mode (by checking command line args or just assuming if url is reachable)
    // Simpler: just check if env var is set OR if we can reach localhost (assumed dev environment for now)
    // Actually, since we run via npm run electron:dev, we can just default to localhost for now
    if (process.env.NODE_ENV === 'development' || !electron_1.app.isPackaged) {
        mainWindow.loadURL(devServerUrl);
        mainWindow.webContents.openDevTools();
    }
    else {
        // 生产环境加载构建后的文件
        mainWindow.loadFile(path_1.default.join(__dirname, '../dist/index.html'));
    }
    mainWindow.on('closed', () => {
        mainWindow = null;
    });
}
// 初始化数据库
async function initializeDatabase() {
    const userDataPath = electron_1.app.getPath('userData');
    const dbPath = path_1.default.join(userDataPath, 'titan-ledger.db');
    db = new database_sqljs_1.DatabaseService(dbPath);
    await db.initialize(); // sql.js 需要异步初始化
}
// 应用启动
electron_1.app.whenReady().then(async () => {
    await initializeDatabase();
    createWindow();
    electron_1.app.on('activate', () => {
        if (electron_1.BrowserWindow.getAllWindows().length === 0) {
            createWindow();
        }
    });
});
// 所有窗口关闭时退出
electron_1.app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        db.close();
        electron_1.app.quit();
    }
});
// ==========================================
// IPC 处理器 (API Endpoints)
// ==========================================
// 账户管理
electron_1.ipcMain.handle('account:create', async (_, data) => {
    return db.createAccount(data);
});
electron_1.ipcMain.handle('account:list', async () => {
    return db.getAccounts();
});
electron_1.ipcMain.handle('account:tree', async () => {
    return db.getAccountTree();
});
electron_1.ipcMain.handle('account:update', async (_, data) => {
    return db.updateAccount(data);
});
electron_1.ipcMain.handle('account:delete', async (_, { id }) => {
    return db.deleteAccount(id);
});
// 交易管理
electron_1.ipcMain.handle('transaction:create:simple', async (_, data) => {
    return db.createSimpleTransaction(data);
});
electron_1.ipcMain.handle('transaction:create:advanced', async (_, data) => {
    return db.createAdvancedTransaction(data);
});
electron_1.ipcMain.handle('transaction:list', async (_, filters) => {
    return db.getTransactions(filters);
});
electron_1.ipcMain.handle('transaction:update', async (_, data) => {
    return db.updateTransaction(data);
});
electron_1.ipcMain.handle('transaction:delete', async (_, { id }) => {
    const result = db.deleteTransaction(id);
    if (result.success) {
        mainWindow?.webContents.send('transactions:changed');
        mainWindow?.webContents.send('accounts:changed');
    }
    return result;
});
// 报表
electron_1.ipcMain.handle('report:balance-sheet', async (_, { date }) => {
    return db.getBalanceSheet(date);
});
electron_1.ipcMain.handle('report:income-statement', async (_, { startDate, endDate }) => {
    return db.getIncomeStatement(startDate, endDate);
});
electron_1.ipcMain.handle('report:cash-flow', async (_, { startDate, endDate }) => {
    return db.getCashFlow(startDate, endDate);
});
electron_1.ipcMain.handle('report:net-worth-trend', async (_, { startDate, endDate }) => {
    return db.getNetWorthTrend(startDate, endDate);
});
electron_1.ipcMain.handle('report:income-expense-trend', async (_, { startDate, endDate }) => {
    return db.getIncomeExpenseTrend(startDate, endDate);
});
electron_1.ipcMain.handle('report:asset-allocation', async () => {
    return db.getAssetAllocation();
});
electron_1.ipcMain.handle('report:category-breakdown', async (_, { type, startDate, endDate }) => {
    return db.getCategoryBreakdown(type, startDate, endDate);
});
electron_1.ipcMain.handle('transaction:create:batch', async (_, { transactions }) => {
    return db.createTransactionsBatch(transactions);
});
// 投资管理
electron_1.ipcMain.handle('investment:create', async (_, data) => {
    return db.createInvestment(data);
});
electron_1.ipcMain.handle('investment:update-price', async (_, data) => {
    return db.updateInvestmentPrice(data);
});
electron_1.ipcMain.handle('investment:portfolio', async () => {
    return db.getPortfolio();
});
electron_1.ipcMain.handle('investment:delete', async (_, { symbol }) => {
    return db.deleteInvestment(symbol);
});
electron_1.ipcMain.handle('investment:edit', async (_, data) => {
    return db.editInvestment(data);
});
electron_1.ipcMain.handle('investment:search', async (_, { query }) => {
    return financeService.search(query);
});
electron_1.ipcMain.handle('investment:quote', async (_, { symbol }) => {
    return financeService.getQuote(symbol);
});
electron_1.ipcMain.handle('finance:exchange-rate', async (_, from, to) => {
    return await financeService.getExchangeRate(from, to);
});
electron_1.ipcMain.handle('finance:stock-detail', async (_, symbol) => {
    return await financeService.getStockDetail(symbol);
});
electron_1.ipcMain.handle('finance:stock-history', async (_, symbol, range, interval) => {
    return await financeService.getStockHistory(symbol, range, interval);
});
electron_1.ipcMain.handle('investment:rate', async (_, { from, to }) => {
    return financeService.getExchangeRate(from, to);
});
electron_1.ipcMain.handle('investment:detail', async (_, { symbol }) => {
    return financeService.getStockDetail(symbol);
});
// 系统备份
electron_1.ipcMain.handle('system:export-db', async () => {
    const { filePath } = await electron_1.dialog.showSaveDialog(mainWindow, {
        title: 'Export Database',
        defaultPath: 'titan-ledger-backup.db',
        filters: [{ name: 'SQLite Database', extensions: ['db'] }]
    });
    if (filePath) {
        db.saveToFile();
        fs_1.default.copyFileSync(db.databasePath, filePath);
        return { success: true, filePath };
    }
    return { success: false, reason: 'cancelled' };
});
electron_1.ipcMain.handle('system:import-db', async () => {
    const { filePaths } = await electron_1.dialog.showOpenDialog(mainWindow, {
        title: 'Import Database',
        filters: [{ name: 'SQLite Database', extensions: ['db'] }],
        properties: ['openFile']
    });
    if (filePaths.length > 0) {
        try {
            db.close();
            fs_1.default.copyFileSync(filePaths[0], db.databasePath);
            await db.initialize();
            return { success: true };
        }
        catch (error) {
            return { success: false, error: error.message };
        }
    }
    return { success: false, reason: 'cancelled' };
});
electron_1.ipcMain.handle('system:reset-db', async () => {
    return db.resetDatabase();
});
