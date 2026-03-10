import { contextBridge, ipcRenderer } from 'electron';

console.log('[Preload] !!! SCRIPT STARTING !!!');
console.log('[Preload] Current window location:', window.location.href);

// API Definition
const api = {
    // Account Management
    createAccount: (data: any) => ipcRenderer.invoke('account:create', data),
    getAccounts: () => ipcRenderer.invoke('account:list'),
    getAccountTree: () => ipcRenderer.invoke('account:tree'),
    updateAccount: (data: any) => ipcRenderer.invoke('account:update', data),
    deleteAccount: (id: string) => ipcRenderer.invoke('account:delete', { id }),

    // Transaction Management
    createSimpleTransaction: (data: any) => ipcRenderer.invoke('transaction:create:simple', data),
    createAdvancedTransaction: (data: any) => ipcRenderer.invoke('transaction:create:advanced', data),
    getTransactions: (filters: any) => ipcRenderer.invoke('transaction:list', filters),
    updateTransaction: (data: any) => ipcRenderer.invoke('transaction:update', data),
    deleteTransaction: (id: string) => ipcRenderer.invoke('transaction:delete', { id }),

    // Reports
    getBalanceSheet: (date: string) => ipcRenderer.invoke('report:balance-sheet', { date }),
    getIncomeStatement: (startDate: string, endDate: string) =>
        ipcRenderer.invoke('report:income-statement', { startDate, endDate }),
    getCashFlow: (startDate: string, endDate: string) =>
        ipcRenderer.invoke('report:cash-flow', { startDate, endDate }),
    getNetWorthTrend: (startDate: string, endDate: string) =>
        ipcRenderer.invoke('report:net-worth-trend', { startDate, endDate }),
    getIncomeExpenseTrend: (startDate: string, endDate: string) =>
        ipcRenderer.invoke('report:income-expense-trend', { startDate, endDate }),
    getAssetAllocation: () => ipcRenderer.invoke('report:asset-allocation'),
    getCategoryBreakdown: (type: 'income' | 'expense', startDate: string, endDate: string) => ipcRenderer.invoke('report:category-breakdown', { type, startDate, endDate }),
    createTransactionsBatch: (transactions: any[]) => ipcRenderer.invoke('transaction:create:batch', { transactions }),

    // Investments
    createInvestment: (data: any) => ipcRenderer.invoke('investment:create', data),
    updateInvestmentPrice: (data: any) => ipcRenderer.invoke('investment:update-price', data),
    getPortfolio: () => ipcRenderer.invoke('investment:portfolio'),
    deleteInvestment: (symbol: string) => ipcRenderer.invoke('investment:delete', { symbol }),
    editInvestment: (data: any) => ipcRenderer.invoke('investment:edit', data),

    // Finance/Market Data
    searchStock: (query: string) => ipcRenderer.invoke('investment:search', { query }),
    getStockQuote: (symbol: string) => ipcRenderer.invoke('investment:quote', { symbol }),
    getExchangeRate: (from: string, to: string) => ipcRenderer.invoke('finance:exchange-rate', from, to),
    getStockDetail: (symbol: string) => ipcRenderer.invoke('finance:stock-detail', symbol),
    getStockHistory: (symbol: string, range: string, interval: string) => ipcRenderer.invoke('finance:stock-history', symbol, range, interval),

    // System
    exportDatabase: () => ipcRenderer.invoke('system:export-db'),
    importDatabase: () => ipcRenderer.invoke('system:import-db'),
    resetDatabase: () => ipcRenderer.invoke('system:reset-db'),

    // Listeners
    onAccountsChanged: (callback: () => void) => {
        const subscription = (_: any, data: any) => callback();
        ipcRenderer.on('accounts:changed', subscription);
        return () => ipcRenderer.removeListener('accounts:changed', subscription);
    },
    onTransactionsChanged: (callback: () => void) => {
        const subscription = (_: any, data: any) => callback();
        ipcRenderer.on('transactions:changed', subscription);
        return () => ipcRenderer.removeListener('transactions:changed', subscription);
    },
};

console.log('[Preload] Exposing API to main world...');

// Inject into renderer process
contextBridge.exposeInMainWorld('electron', api);

console.log('[Preload] API exposed successfully!');

// TypeScript type declaration
export type ElectronAPI = typeof api;

