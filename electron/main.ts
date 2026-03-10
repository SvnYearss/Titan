import { app, BrowserWindow, ipcMain, dialog } from 'electron';
import path from 'path';
import fs from 'fs';
import { DatabaseService } from './services/database-sqljs';
import { FinanceService } from './services/finance';

let mainWindow: BrowserWindow | null = null;
let db: DatabaseService;
const financeService = new FinanceService();

console.log("!!! STARTING NEW VERSION [TIMESTAMP: " + new Date().toISOString() + "] !!!"); // DEBUG TRACER
console.log("!!! IF YOU DO NOT SEE THIS, THE APP DID NOT REBUILD !!!"); // DEBUG TRACER

function createWindow() {
    const preloadPath = path.join(__dirname, 'preload.js');
    console.log('[Main] Preload path:', preloadPath);

    mainWindow = new BrowserWindow({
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

    if (process.env.NODE_ENV === 'development' || !app.isPackaged) {
        mainWindow.loadURL(devServerUrl);
        mainWindow.webContents.openDevTools();
    } else {
        // 生产环境加载构建后的文件
        mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
    }

    mainWindow.on('closed', () => {
        mainWindow = null;
    });
}

// 初始化数据库
async function initializeDatabase() {
    const userDataPath = app.getPath('userData');
    const dbPath = path.join(userDataPath, 'titan-ledger.db');
    db = new DatabaseService(dbPath);
    await db.initialize(); // sql.js 需要异步初始化
}

// 应用启动
app.whenReady().then(async () => {
    await initializeDatabase();
    createWindow();

    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) {
            createWindow();
        }
    });
});

// 所有窗口关闭时退出
app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        db.close();
        app.quit();
    }
});

// ==========================================
// IPC 处理器 (API Endpoints)
// ==========================================

// 账户管理
ipcMain.handle('account:create', async (_, data) => {
    return db.createAccount(data);
});

ipcMain.handle('account:list', async () => {
    return db.getAccounts();
});

ipcMain.handle('account:tree', async () => {
    return db.getAccountTree();
});

ipcMain.handle('account:update', async (_, data) => {
    return db.updateAccount(data);
});

ipcMain.handle('account:delete', async (_, { id }) => {
    return db.deleteAccount(id);
});

// 交易管理
ipcMain.handle('transaction:create:simple', async (_, data) => {
    return db.createSimpleTransaction(data);
});

ipcMain.handle('transaction:create:advanced', async (_, data) => {
    return db.createAdvancedTransaction(data);
});

ipcMain.handle('transaction:list', async (_, filters) => {
    return db.getTransactions(filters);
});

ipcMain.handle('transaction:update', async (_, data) => {
    return db.updateTransaction(data);
});

ipcMain.handle('transaction:delete', async (_, { id }) => {
    const result = db.deleteTransaction(id);
    if (result.success) {
        mainWindow?.webContents.send('transactions:changed');
        mainWindow?.webContents.send('accounts:changed');
    }
    return result;
});

// 报表
ipcMain.handle('report:balance-sheet', async (_, { date }) => {
    return db.getBalanceSheet(date);
});

ipcMain.handle('report:income-statement', async (_, { startDate, endDate }) => {
    return db.getIncomeStatement(startDate, endDate);
});

ipcMain.handle('report:cash-flow', async (_, { startDate, endDate }) => {
    return db.getCashFlow(startDate, endDate);
});

ipcMain.handle('report:net-worth-trend', async (_, { startDate, endDate }) => {
    return db.getNetWorthTrend(startDate, endDate);
});

ipcMain.handle('report:income-expense-trend', async (_, { startDate, endDate }) => {
    return db.getIncomeExpenseTrend(startDate, endDate);
});

ipcMain.handle('report:asset-allocation', async () => {
    return db.getAssetAllocation();
});

ipcMain.handle('report:category-breakdown', async (_, { type, startDate, endDate }) => {
    return db.getCategoryBreakdown(type, startDate, endDate);
});

ipcMain.handle('transaction:create:batch', async (_, { transactions }) => {
    return db.createTransactionsBatch(transactions);
});

// 投资管理
ipcMain.handle('investment:create', async (_, data) => {
    return db.createInvestment(data);
});

ipcMain.handle('investment:update-price', async (_, data) => {
    return db.updateInvestmentPrice(data);
});

ipcMain.handle('investment:portfolio', async () => {
    return db.getPortfolio();
});

ipcMain.handle('investment:delete', async (_, { symbol }) => {
    return db.deleteInvestment(symbol);
});

ipcMain.handle('investment:edit', async (_, data) => {
    return db.editInvestment(data);
});

ipcMain.handle('investment:search', async (_, { query }) => {
    return financeService.search(query);
});

ipcMain.handle('investment:quote', async (_, { symbol }) => {
    return financeService.getQuote(symbol);
});

ipcMain.handle('finance:exchange-rate', async (_, from, to) => {
    return await financeService.getExchangeRate(from, to);
});

ipcMain.handle('finance:stock-detail', async (_, symbol) => {
    return await financeService.getStockDetail(symbol);
});

ipcMain.handle('finance:stock-history', async (_, symbol, range, interval) => {
    return await financeService.getStockHistory(symbol, range, interval);
});

ipcMain.handle('investment:rate', async (_, { from, to }) => {
    return financeService.getExchangeRate(from, to);
});

ipcMain.handle('investment:detail', async (_, { symbol }) => {
    return financeService.getStockDetail(symbol);
});

// 系统备份
ipcMain.handle('system:export-db', async () => {
    const { filePath } = await dialog.showSaveDialog(mainWindow!, {
        title: 'Export Database',
        defaultPath: 'titan-ledger-backup.db',
        filters: [{ name: 'SQLite Database', extensions: ['db'] }]
    });

    if (filePath) {
        db.saveToFile();
        fs.copyFileSync(db.databasePath, filePath);
        return { success: true, filePath };
    }
    return { success: false, reason: 'cancelled' };
});

ipcMain.handle('system:import-db', async () => {
    const { filePaths } = await dialog.showOpenDialog(mainWindow!, {
        title: 'Import Database',
        filters: [{ name: 'SQLite Database', extensions: ['db'] }],
        properties: ['openFile']
    });

    if (filePaths.length > 0) {
        try {
            db.close();
            fs.copyFileSync(filePaths[0], db.databasePath);
            await db.initialize();
            return { success: true };
        } catch (error) {
            return { success: false, error: (error as Error).message };
        }
    }
    return { success: false, reason: 'cancelled' };
});

ipcMain.handle('system:reset-db', async () => {
    return db.resetDatabase();
});
