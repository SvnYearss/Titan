"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
console.log('[Preload] !!! SCRIPT STARTING !!!');
console.log('[Preload] Current window location:', window.location.href);
// API Definition
const api = {
    // Account Management
    createAccount: (data) => electron_1.ipcRenderer.invoke('account:create', data),
    getAccounts: () => electron_1.ipcRenderer.invoke('account:list'),
    getAccountTree: () => electron_1.ipcRenderer.invoke('account:tree'),
    updateAccount: (data) => electron_1.ipcRenderer.invoke('account:update', data),
    deleteAccount: (id) => electron_1.ipcRenderer.invoke('account:delete', { id }),
    // Transaction Management
    createSimpleTransaction: (data) => electron_1.ipcRenderer.invoke('transaction:create:simple', data),
    createAdvancedTransaction: (data) => electron_1.ipcRenderer.invoke('transaction:create:advanced', data),
    getTransactions: (filters) => electron_1.ipcRenderer.invoke('transaction:list', filters),
    updateTransaction: (data) => electron_1.ipcRenderer.invoke('transaction:update', data),
    deleteTransaction: (id) => electron_1.ipcRenderer.invoke('transaction:delete', { id }),
    // Reports
    getBalanceSheet: (date) => electron_1.ipcRenderer.invoke('report:balance-sheet', { date }),
    getIncomeStatement: (startDate, endDate) => electron_1.ipcRenderer.invoke('report:income-statement', { startDate, endDate }),
    getCashFlow: (startDate, endDate) => electron_1.ipcRenderer.invoke('report:cash-flow', { startDate, endDate }),
    getNetWorthTrend: (startDate, endDate) => electron_1.ipcRenderer.invoke('report:net-worth-trend', { startDate, endDate }),
    getIncomeExpenseTrend: (startDate, endDate) => electron_1.ipcRenderer.invoke('report:income-expense-trend', { startDate, endDate }),
    getAssetAllocation: () => electron_1.ipcRenderer.invoke('report:asset-allocation'),
    getCategoryBreakdown: (type, startDate, endDate) => electron_1.ipcRenderer.invoke('report:category-breakdown', { type, startDate, endDate }),
    createTransactionsBatch: (transactions) => electron_1.ipcRenderer.invoke('transaction:create:batch', { transactions }),
    // Investments
    createInvestment: (data) => electron_1.ipcRenderer.invoke('investment:create', data),
    updateInvestmentPrice: (data) => electron_1.ipcRenderer.invoke('investment:update-price', data),
    getPortfolio: () => electron_1.ipcRenderer.invoke('investment:portfolio'),
    deleteInvestment: (symbol) => electron_1.ipcRenderer.invoke('investment:delete', { symbol }),
    editInvestment: (data) => electron_1.ipcRenderer.invoke('investment:edit', data),
    // Finance/Market Data
    searchStock: (query) => electron_1.ipcRenderer.invoke('investment:search', { query }),
    getStockQuote: (symbol) => electron_1.ipcRenderer.invoke('investment:quote', { symbol }),
    getExchangeRate: (from, to) => electron_1.ipcRenderer.invoke('finance:exchange-rate', from, to),
    getStockDetail: (symbol) => electron_1.ipcRenderer.invoke('finance:stock-detail', symbol),
    getStockHistory: (symbol, range, interval) => electron_1.ipcRenderer.invoke('finance:stock-history', symbol, range, interval),
    // System
    exportDatabase: () => electron_1.ipcRenderer.invoke('system:export-db'),
    importDatabase: () => electron_1.ipcRenderer.invoke('system:import-db'),
    resetDatabase: () => electron_1.ipcRenderer.invoke('system:reset-db'),
    // Listeners
    onAccountsChanged: (callback) => {
        const subscription = (_, data) => callback();
        electron_1.ipcRenderer.on('accounts:changed', subscription);
        return () => electron_1.ipcRenderer.removeListener('accounts:changed', subscription);
    },
    onTransactionsChanged: (callback) => {
        const subscription = (_, data) => callback();
        electron_1.ipcRenderer.on('transactions:changed', subscription);
        return () => electron_1.ipcRenderer.removeListener('transactions:changed', subscription);
    },
};
console.log('[Preload] Exposing API to main world...');
// Inject into renderer process
electron_1.contextBridge.exposeInMainWorld('electron', api);
console.log('[Preload] API exposed successfully!');
